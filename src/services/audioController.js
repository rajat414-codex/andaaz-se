/**
 * Broadcast-Warm 3-Tier Natural Voice & Real-Time Lip-Sync Controller (`src/services/audioController.js`).
 *
 * Priority Chain:
 *  - Tier 1 — Real Human / Studio `.mp3` Clips (IndexedDB user recording → custom URL →
 *             `public/audio/<dishId>/scene-<index>.mp3` → S3/CloudFront base URL)
 *  - Tier 2 — Cloud Neural TTS Backend Proxy (AWS Polly Neural `Kajal`, Sarvam AI, or ElevenLabs;
 *             no secret keys in frontend! Blobs cached in IndexedDB for free instant replays)
 *  - Tier 3 — Upgraded Browser `speechSynthesis` (last-resort offline fallback only, fed through
 *             `normalizeSpokenScript()` with warm pacing & 220–300ms breathing pauses)
 *
 * Broadcast-Warm Web Audio Mastering Chain (Tier 1 & Tier 2):
 *   85Hz high-pass → 220Hz warmth low-shelf (+1.8dB) → 2.8kHz presence (+2.0dB) →
 *   DynamicsCompressor → GainNode (40ms fade-in / 60ms fade-out) → AnalyserNode (fftSize 256).
 */
import { normalizeSpokenScript } from '../utils/spokenScript';
import { getVoiceClip, saveVoiceClip } from '../utils/voiceStorage';

const delay = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
const cloudBlobUrlCache = new Map();

const MEASUREMENT_TOKEN_RE =
  /(\d|ml|litre|liter|gram|grams|kg|चम्मच|बड़े|छोटे|चुटकी|कटोरी|कप|गिलास|बोतल|chamach|katori|cup|glass|bottle|pinch|tsp|tbsp)/i;

export function scoreIndianWomanVoice(v) {
  const lang = (v.lang || '').toLowerCase();
  const name = (v.name || '').toLowerCase();
  const isMale = /\b(madhur|hemant|prabhat|rishi|david|mark|george|daniel|ravi|male)\b/.test(name);

  if (lang.startsWith('hi')) {
    if (/swara/.test(name)) return 145;
    if (/google हिन्दी|google hindi/.test(name)) return 135;
    if (/ananya|kajal|heera|kalpana|lekha|aditi|natural|neural|female/.test(name) && !isMale) return 120;
    if (isMale) return 48;
    return 106;
  }

  if (lang === 'en-in' || lang.startsWith('en-in')) {
    if (/neerja/.test(name)) return 114;
    if (/heera|veena|natural|neural|female/.test(name) && !isMale) return 96;
    if (isMale) return 40;
    return 72;
  }

  if (/female|zira|samantha|aria|jenny|hazel|susan|sonia|libby|google/.test(name) && !isMale) return 26;
  if (isMale) return 2;
  return 8;
}

export function pickBestIndianWomanVoice(voices, preferredURI) {
  if (!voices || !voices.length) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  const sorted = [...voices].sort((a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a));
  return sorted[0] || null;
}

function splitIntoNaturalClauses(text) {
  const raw = String(text || '').trim();
  if (!raw) return [];

  // Split at sentence enders first so we preserve natural 230ms breath after sentences
  const sentenceParts = raw
    .split(/(?<=[।!?\.—])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses = [];
  for (const part of sentenceParts) {
    if (part.length <= 92) {
      clauses.push({ text: part, pauseMs: 220 });
    } else {
      const subParts = part
        .split(/(?<=[,;:])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      subParts.forEach((sub, idx) => {
        clauses.push({
          text: sub,
          pauseMs: idx === subParts.length - 1 ? 220 : 155,
        });
      });
    }
  }
  return clauses.length ? clauses : [{ text: raw, pauseMs: 180 }];
}

/**
 * Extracts a realistic syllable viseme sequence from a spoken Hindi/Hinglish word.
 */
function wordToVisemeSequence(word) {
  const clean = String(word || '')
    .toLowerCase()
    .replace(/[.,।!?'"():;\-–—]/g, '');
  if (!clean) return ['rest'];

  const seq = [];
  const chars = [...clean];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1] || '';

    // Bilabial consonants press lips gently together (m, p, b, bh)
    if (/[mpbमपबभ]/.test(ch)) {
      seq.push('closed_mbp');
      continue;
    }

    // Rounded vowels (o, u, oo, au)
    if (/[ouऊउओऔूुोौ]/.test(ch)) {
      seq.push('round_oo');
      continue;
    }

    // Wide vowels (ee, e, i, ai)
    if (/[ieईइएऐीिेै]/.test(ch)) {
      seq.push('wide_ee');
      continue;
    }

    // Open vowels (aa, a)
    if (/[aआअा]/.test(ch)) {
      seq.push(next === 'a' || ch === 'आ' || ch === 'ा' ? 'open_ah' : 'slight');
      continue;
    }

    if (i === 0 || i % 3 === 0) {
      seq.push('slight');
    }
  }

  // Deduplicate adjacent identical visemes so mouth flows cleanly
  const compact = [];
  for (const v of seq) {
    if (compact[compact.length - 1] !== v) compact.push(v);
  }
  return compact.length ? compact.slice(0, 6) : ['slight', 'open_ah'];
}

function extractWordAt(text, charIndex) {
  if (!text) return '';
  const start = Math.max(0, Math.min(text.length - 1, charIndex || 0));
  let left = start;
  while (left > 0 && !/\s/.test(text[left - 1])) left--;
  let right = start;
  while (right < text.length && !/\s/.test(text[right])) right++;
  return text.slice(left, right);
}

class AndaazAudioController {
  constructor() {
    this.sessionId = 0;
    this.audioEl = null;
    this.audioCtx = null;
    this.analyser = null;
    this.gainNode = null;
    this.rafId = null;
    this.keepAliveId = null;
    this.cachedVoices = [];
    this.unlocked = false;
    this.muted = false;
    this.sfxMuted = false;
    this.usingAudioEl = false;
    this.usingSpeech = false;
    this.playbackSpeed = 1;
    this.elapsedBeforePauseMs = 0;
    this.clauseProgressFloor = 0;
    this.timelineStart = 0;
    this.timelineDuration = 8000;
    this.listeners = new Set();

    // Real-time lip-sync state for both MP3 frequency analysis & speechSynthesis word cues
    this.currentViseme = 'rest';
    this.currentAmplitude = 0;
    this.currentEmphasize = false;
    this.visemeHoldUntil = 0;
    this.activeWordSeq = ['rest'];
    this.activeWordStart = 0;
    this.activeWordDurMs = 280;
    this.speechPauseGap = false;
    this.inSpeechSilence = false;
    this.clauseWords = [];
    this.clauseWordIdx = 1;
    this.sawBoundary = false;
    this.lastKeepAliveMs = 0;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const load = () => {
        const list = window.speechSynthesis.getVoices();
        if (list.length > 0) {
          this.cachedVoices = [...list].sort(
            (a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a)
          );
          this.listeners.forEach((cb) => cb(this.cachedVoices));
        }
      };
      load();
      window.speechSynthesis.addEventListener?.('voiceschanged', load);
    }
  }

  subscribeVoices(cb) {
    this.listeners.add(cb);
    if (this.cachedVoices.length > 0) cb(this.cachedVoices);
    return () => this.listeners.delete(cb);
  }

  async ensureVoicesLoaded() {
    if (this.cachedVoices.length > 0) return this.cachedVoices;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];

    const now = window.speechSynthesis.getVoices();
    if (now.length > 0) {
      this.cachedVoices = [...now].sort(
        (a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a)
      );
      return this.cachedVoices;
    }

    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        const list = window.speechSynthesis.getVoices();
        this.cachedVoices = [...list].sort(
          (a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a)
        );
        resolve(this.cachedVoices);
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', finish, { once: true });
      window.setTimeout(finish, 800);
    });
  }

  ensureAudioContext() {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  /**
   * Unlocks Web Audio & speechSynthesis cleanly without queueing a silent dummy utterance
   * (dummy space utterances + immediate cancel() can wedge Chrome/Edge synthesis queues).
   */
  unlock() {
    if (typeof window === 'undefined') return;
    this.ensureAudioContext();
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // Ignore unlock quirks
      }
    }
    this.unlocked = true;
  }

  setSfxMuted(muted) {
    this.sfxMuted = Boolean(muted);
  }

  /**
   * Ultra-subtle, warm ceramic/bell UI chime for step completions & Check My Pan verdicts.
   */
  playKitchenChime(kind = 'step_done') {
    if (this.muted || this.sfxMuted || typeof window === 'undefined') return;
    try {
      const ctx = this.ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const playTone = (freq, startOffset, duration, peakGain) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      if (kind === 'verdict_ready') {
        playTone(659.25, 0, 0.24, 0.045); // E5
        playTone(880, 0.08, 0.36, 0.05); // A5
      } else if (kind === 'verdict_wait') {
        playTone(440, 0, 0.2, 0.036); // gentle A4 tap
      } else if (kind === 'dish_ready') {
        playTone(523.25, 0, 0.28, 0.045); // C5
        playTone(659.25, 0.1, 0.3, 0.045); // E5
        playTone(783.99, 0.21, 0.48, 0.05); // G5
      } else {
        playTone(587.33, 0, 0.18, 0.03); // warm soft D5 step chime
        playTone(783.99, 0.07, 0.28, 0.028); // G5
      }
    } catch {
      // Never break UX on chime failure
    }
  }

  clearTimers() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.keepAliveId !== null) {
      window.clearInterval(this.keepAliveId);
      this.keepAliveId = null;
    }
  }

  resetLipSync() {
    this.currentViseme = 'rest';
    this.currentAmplitude = 0;
    this.currentEmphasize = false;
    this.activeWordSeq = ['rest'];
    this.speechPauseGap = false;
    this.inSpeechSilence = false;
    this.clauseWords = [];
    this.clauseWordIdx = 1;
    this.sawBoundary = false;
    this.lastKeepAliveMs = 0;
  }

  /**
   * Cancels active playback cleanly with a 60ms queue-reset buffer for glitch-free scrubbing.
   */
  async prepareSeekReset() {
    this.stop();
    await delay(60);
  }

  getLiveTelemetry() {
    return {
      usingAudioEl: this.usingAudioEl,
      usingSpeech: this.usingSpeech,
      audioCurrentTimeMs:
        this.usingAudioEl && this.audioEl ? Math.round(this.audioEl.currentTime * 1000) : 0,
      amplitude: this.currentAmplitude,
      viseme: this.currentViseme,
      emphasize: this.currentEmphasize,
      playbackSpeed: this.playbackSpeed || 1,
    };
  }

  stop() {
    this.sessionId += 1;
    this.clearTimers();
    this.resetLipSync();
    this.elapsedBeforePauseMs = 0;
    this.clauseProgressFloor = 0;
    this.timelineStart = 0;
    if (this.gainNode && this.audioCtx) {
      try {
        const now = this.audioCtx.currentTime;
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(this.gainNode.gain.value || 1, now);
        this.gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.055);
      } catch {
        // Ignore fade-out quirks
      }
      this.gainNode = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      try {
        this.audioEl.currentTime = 0;
      } catch {
        // Ignore reset error
      }
      this.audioEl.src = '';
      this.audioEl = null;
    }
    this.analyser = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.usingAudioEl = false;
    this.usingSpeech = false;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.audioEl) this.audioEl.muted = muted;
    if (muted) {
      this.resetLipSync();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }

  setPlaybackSpeed(speed) {
    const clean = Math.max(0.5, Math.min(2, Number(speed) || 1));
    this.playbackSpeed = clean;
    if (this.audioEl) {
      this.audioEl.playbackRate = clean;
    }
  }

  /**
   * Maps Web Audio speech spectrum (300Hz–3kHz) into smooth, realistic viseme states.
   */
  sampleAnalyserLipSync(nowMs) {
    if (!this.analyser || this.muted) {
      this.currentAmplitude = 0;
      this.currentViseme = 'rest';
      return { amplitude: 0, viseme: 'rest' };
    }

    const freqLen = this.analyser.frequencyBinCount; // 128 bins for fftSize=256
    const bins = new Uint8Array(freqLen);
    this.analyser.getByteFrequencyData(bins);

    const sampleRate = this.audioCtx?.sampleRate || 48000;
    const binHz = sampleRate / (freqLen * 2);

    let lowSum = 0;
    let lowCount = 0;
    let midSum = 0;
    let midCount = 0;
    let highSum = 0;
    let highCount = 0;

    for (let i = 1; i < freqLen; i++) {
      const hz = i * binHz;
      const val = bins[i] / 255;
      if (hz >= 220 && hz < 680) {
        lowSum += val;
        lowCount++;
      } else if (hz >= 680 && hz < 1850) {
        midSum += val;
        midCount++;
      } else if (hz >= 1850 && hz <= 3400) {
        highSum += val;
        highCount++;
      }
    }

    const low = lowCount ? lowSum / lowCount : 0;
    const mid = midCount ? midSum / midCount : 0;
    const high = highCount ? highSum / highCount : 0;

    // Weighted RMS amplitude focused cleanly on human voice range (300Hz–3kHz)
    const rawRms = Math.min(1, (low * 0.34 + mid * 0.44 + high * 0.22) * 1.9);
    // Low-pass smoothing (alpha = 0.2) prevents jittery lip flapping
    const rms = this.currentAmplitude + (rawRms - this.currentAmplitude) * 0.2;
    const total = Math.max(0.001, low + mid + high);
    const highRatio = high / total;
    const lowMidRatio = (low + mid * 0.65) / total;

    let nextViseme = this.currentViseme;
    if (rms < 0.065) {
      nextViseme = 'rest';
    } else if (nowMs >= this.visemeHoldUntil) {
      if (rms < 0.14) {
        nextViseme = this.currentViseme === 'open_ah' ? 'closed_mbp' : 'slight';
      } else if (highRatio > 0.34) {
        nextViseme = 'wide_ee';
      } else if (lowMidRatio > 0.68 && rms < 0.42) {
        nextViseme = 'round_oo';
      } else if (rms > 0.34 || mid > 0.28) {
        nextViseme = 'open_ah';
      } else {
        nextViseme = 'slight';
      }
      this.visemeHoldUntil = nowMs + 52;
    }

    this.currentAmplitude = rms;
    this.currentViseme = nextViseme;
    this.currentEmphasize = rms > 0.46;
    return { amplitude: rms, viseme: nextViseme };
  }

  startWavePulse(activeSession, fallbackDurationMs, callbacks, preserveElapsed = false) {
    this.clearTimers();
    if (!preserveElapsed) {
      this.elapsedBeforePauseMs = 0;
      this.clauseProgressFloor = 0;
    }
    this.timelineStart = performance.now();
    this.timelineDuration = Math.max(2500, fallbackDurationMs || 8000);

    const emitFrame = (amp, viseme, emphasize) => {
      callbacks.onAmplitude?.(amp);
      callbacks.onViseme?.(viseme);
      callbacks.onEmphasis?.(emphasize);
    };

    const tick = () => {
      if (this.sessionId !== activeSession) return;
      const nowMs = performance.now();

      // Mode A: Real human MP3 / Sarvam WAV via Web Audio AnalyserNode
      if (this.usingAudioEl && this.audioEl) {
        const el = this.audioEl;
        if (el.duration && Number.isFinite(el.duration)) {
          callbacks.onProgress?.(Math.min(1, el.currentTime / el.duration));
        }
        if (!el.paused && !el.ended) {
          if (this.analyser && !this.muted) {
            const { amplitude, viseme } = this.sampleAnalyserLipSync(nowMs);
            emitFrame(amplitude, viseme, this.currentEmphasize);
          } else {
            emitFrame(0, 'rest', false);
          }
          this.rafId = window.requestAnimationFrame(tick);
        } else {
          emitFrame(0, 'rest', false);
        }
        return;
      }

      // Mode B: speechSynthesis fallback driven by word boundary + single-rAF cadence (zero setInterval!)
      if (this.usingSpeech && !this.muted) {
        // Chrome-only ~15s cutoff keep-alive (skip on Edge so Swara Online is never chopped mid-word!)
        const isEdge = typeof navigator !== 'undefined' && /Edg\//.test(navigator.userAgent);
        if (
          !isEdge &&
          typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          window.speechSynthesis.speaking &&
          nowMs - this.lastKeepAliveMs >= 11500
        ) {
          this.lastKeepAliveMs = nowMs;
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          } else {
            window.speechSynthesis.pause();
            window.speechSynthesis.resume();
          }
        }

        if (this.speechPauseGap || this.inSpeechSilence) {
          this.currentViseme = 'rest';
          this.currentAmplitude = 0;
          emitFrame(0, 'rest', false);
        } else {
          const wordElapsed = Math.max(0, nowMs - this.activeWordStart);
          // Fallback word advance when remote voices omit onboundary events
          if (!this.sawBoundary && wordElapsed >= this.activeWordDurMs) {
            if (this.clauseWordIdx < this.clauseWords.length) {
              const nextWord = this.clauseWords[this.clauseWordIdx++];
              this.activeWordSeq = wordToVisemeSequence(nextWord);
              this.activeWordStart = nowMs;
              this.activeWordDurMs = Math.max(210, Math.min(460, nextWord.length * 65));
              this.currentEmphasize = MEASUREMENT_TOKEN_RE.test(nextWord);
            } else {
              this.speechPauseGap = true;
            }
          }

          const clampedElapsed = Math.max(0, nowMs - this.activeWordStart);
          const ratio = Math.min(0.999, clampedElapsed / Math.max(120, this.activeWordDurMs));
          const seq = this.activeWordSeq;
          const v = seq[Math.min(seq.length - 1, Math.floor(ratio * seq.length))] || 'slight';
          const ampMap = {
            rest: 0,
            closed_mbp: 0.14,
            slight: 0.42,
            round_oo: 0.58,
            wide_ee: 0.68,
            open_ah: 0.88,
          };
          const pulse = 0.86 + 0.14 * Math.sin(nowMs * 0.022);
          const targetAmp = Math.min(1, (ampMap[v] || 0.35) * pulse);
          const smoothAmp = this.currentAmplitude + (targetAmp - this.currentAmplitude) * 0.2;
          this.currentViseme = v;
          this.currentAmplitude = smoothAmp;
          emitFrame(smoothAmp, v, this.currentEmphasize);
        }
        // Smooth progress tracking synced with real clause progress floor & pause/speed state
        const totalElapsedMs =
          this.elapsedBeforePauseMs + (nowMs - this.timelineStart) * (this.playbackSpeed || 1);
        const estRatio = Math.min(0.97, totalElapsedMs / Math.max(1000, this.timelineDuration));
        callbacks.onProgress?.(Math.max(this.clauseProgressFloor || 0, estRatio));
        this.rafId = window.requestAnimationFrame(tick);
        return;
      }

      // Mode C: Silent timeline fallback (muted)
      const elapsed =
        this.elapsedBeforePauseMs + (nowMs - this.timelineStart) * (this.playbackSpeed || 1);
      const ratio = Math.min(1, elapsed / this.timelineDuration);
      callbacks.onProgress?.(ratio);
      emitFrame(0, 'rest', false);
      if (ratio >= 1) {
        callbacks.onEnd?.();
        return;
      }
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  /**
   * Routes Tier 1 / Tier 2 audio through the Broadcast-Warm Web Audio mastering chain:
   * 85Hz high-pass → 220Hz warmth shelf (+1.8dB) → 2.8kHz presence (+2.0dB) →
   * DynamicsCompressor → GainNode (40ms fade-in / 60ms fade-out) → AnalyserNode (fftSize 256).
   */
  async playAudioElement(url, activeSession, callbacks, label, tier = 'Real Recording') {
    if (this.sessionId !== activeSession) return false;

    const tryPlay = async (withCors) => {
      const audio = new Audio();
      if (withCors && !url.startsWith('blob:') && !url.startsWith('data:')) {
        audio.crossOrigin = 'anonymous';
      }
      audio.src = url;
      audio.muted = this.muted;
      audio.playbackRate = this.playbackSpeed || 1;
      audio.preload = 'auto';
      this.audioEl = audio;
      this.usingAudioEl = true;
      this.usingSpeech = false;
      this.analyser = null;
      this.gainNode = null;

      if (withCors) {
        const ctx = this.ensureAudioContext();
        if (ctx) {
          try {
            const src = ctx.createMediaElementSource(audio);

            // 1. High-pass filter (~85Hz) clears low rumble / muddiness
            const highPass = ctx.createBiquadFilter();
            highPass.type = 'highpass';
            highPass.frequency.value = 85;
            highPass.Q.value = 0.7;

            // 2. Subtle warmth low-shelf (~220Hz, +1.8dB) for full friendly creator tone
            const warmth = ctx.createBiquadFilter();
            warmth.type = 'lowshelf';
            warmth.frequency.value = 220;
            warmth.gain.value = 1.8;

            // 3. Soft vocal presence lift (~2.8kHz, +2.0dB)
            const presence = ctx.createBiquadFilter();
            presence.type = 'peaking';
            presence.frequency.value = 2800;
            presence.Q.value = 1.0;
            presence.gain.value = 2.0;

            // 4. Gentle DynamicsCompressor for even volume across steps
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -18;
            comp.knee.value = 18;
            comp.ratio.value = 3.5;
            comp.attack.value = 0.008;
            comp.release.value = 0.14;

            // 5. GainNode for click-free 40ms fade-in & 60ms fade-out
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.0001, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.04);
            this.gainNode = gain;

            // 6. AnalyserNode for tight 60fps speech-band lip-sync
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.45;

            src.connect(highPass);
            highPass.connect(warmth);
            warmth.connect(presence);
            presence.connect(comp);
            comp.connect(gain);
            gain.connect(analyser);
            analyser.connect(ctx.destination);
            this.analyser = analyser;
          } catch {
            this.analyser = null;
            this.gainNode = null;
          }
        }
      }

      audio.onended = () => {
        if (this.sessionId !== activeSession) return;
        this.clearTimers();
        this.resetLipSync();
        callbacks.onProgress?.(1);
        callbacks.onAmplitude?.(0);
        callbacks.onViseme?.('rest');
        callbacks.onEmphasis?.(false);
        callbacks.onEnd?.();
      };

      await audio.play();
      if (this.sessionId !== activeSession) return false;
      callbacks.onVoiceTier?.(tier);
      callbacks.onVoiceLabel?.(label);
      callbacks.onBlocked?.(false);
      callbacks.onStart?.();
      this.startWavePulse(activeSession, 8000, callbacks);
      return true;
    };

    try {
      return await tryPlay(true);
    } catch {
      try {
        if (this.sessionId !== activeSession) return false;
        return await tryPlay(false);
      } catch {
        this.usingAudioEl = false;
        this.analyser = null;
        this.gainNode = null;
        callbacks.onBlocked?.(true);
        return false;
      }
    }
  }

  async playScene({
    sceneKey = '',
    dishId = '',
    sceneIndex = 0,
    sceneKind = 'step',
    audioUrl = '',
    textDevanagari = '',
    textHinglish = '',
    fallbackDurationMs = 8000,
    preferredVoiceURI,
    voiceStyle = 'warm_creator',
    speechRate,
    strictHumanOnly = false,
    cloudTtsProxyUrl = '',
    cloudTtsProvider = 'polly_kajal',
    sarvamApiKey = '',
    sarvamSpeaker = 'anushka',
    onStart,
    onProgress,
    onAmplitude,
    onViseme,
    onEmphasis,
    onVoiceLabel,
    onVoiceTier,
    onBlocked,
    onEnd,
  }) {
    this.stop();
    const activeSession = this.sessionId;
    const callbacks = {
      onStart,
      onProgress,
      onAmplitude,
      onViseme,
      onEmphasis,
      onVoiceLabel,
      onVoiceTier,
      onBlocked,
      onEnd,
    };

    const spokenHi = normalizeSpokenScript(textDevanagari, {
      isHindi: true,
      voiceStyle,
      sceneKind,
    });
    const spokenEn = normalizeSpokenScript(textHinglish || textDevanagari, {
      isHindi: false,
      voiceStyle,
      sceneKind,
    });

    // TIER 1A: User-recorded/uploaded clip persisted locally in IndexedDB
    if (sceneKey) {
      const saved = await getVoiceClip(sceneKey);
      if (this.sessionId !== activeSession) return;
      if (saved?.blob && saved.source === 'user_recording') {
        const blobUrl = URL.createObjectURL(saved.blob);
        const played = await this.playAudioElement(
          blobUrl,
          activeSession,
          callbacks,
          'My Recorded Voice · Warm EQ',
          'Real Recording'
        );
        if (played) return;
      }
    }

    // TIER 1B: Explicit custom URL (S3 / CloudFront / static public/audio/<dishId>/scene-<index>.mp3)
    const candidateUrls = [];
    if (audioUrl) candidateUrls.push(audioUrl);
    if (dishId && Number.isFinite(sceneIndex)) {
      candidateUrls.push(`/audio/${dishId}/scene-${sceneIndex}.mp3`);
    }
    for (const candidate of candidateUrls) {
      try {
        if (candidate.startsWith('blob:') || candidate.startsWith('data:')) {
          const ok = await this.playAudioElement(
            candidate,
            activeSession,
            callbacks,
            'Human Studio Recording · Warm EQ',
            'Real Recording'
          );
          if (ok) return;
          continue;
        }
        const head = await fetch(candidate, { method: 'HEAD' });
        const ct = head.headers.get('content-type') || '';
        if (head.ok && (ct.startsWith('audio/') || ct.includes('octet-stream'))) {
          const ok = await this.playAudioElement(
            candidate,
            activeSession,
            callbacks,
            'Studio MP3 · Warm EQ',
            'Real Recording'
          );
          if (ok) return;
        }
      } catch {
        // Proceed to next Tier 1 candidate / Tier 2
      }
    }

    // TIER 2A: Cached Cloud Neural TTS blob (memory or IndexedDB — zero repeat latency/cost!)
    const cloudCacheKey = `cloud:${cloudTtsProvider}:${voiceStyle}:${sceneKey || spokenHi.text.slice(0, 64)}`;
    if (cloudBlobUrlCache.has(cloudCacheKey)) {
      const ok = await this.playAudioElement(
        cloudBlobUrlCache.get(cloudCacheKey),
        activeSession,
        callbacks,
        `Cloud Neural (${cloudTtsProvider}) · Cached`,
        'Cloud Neural'
      );
      if (ok) return;
    } else if (cloudTtsProxyUrl && cloudTtsProxyUrl.trim()) {
      const cached = await getVoiceClip(cloudCacheKey);
      if (cached?.blob) {
        const u = URL.createObjectURL(cached.blob);
        cloudBlobUrlCache.set(cloudCacheKey, u);
        const ok = await this.playAudioElement(
          u,
          activeSession,
          callbacks,
          `Cloud Neural (${cloudTtsProvider}) · Cached`,
          'Cloud Neural'
        );
        if (ok) return;
      }
      // Call backend proxy (AWS Polly Kajal / Sarvam / ElevenLabs — ZERO secrets in frontend!)
      try {
        const res = await fetch(cloudTtsProxyUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: cloudTtsProvider,
            text: spokenHi.text,
            language: 'hi-IN',
            voiceStyle,
            rate: spokenHi.rate,
          }),
        });
        if (res.ok && this.sessionId === activeSession) {
          const ct = res.headers.get('content-type') || '';
          let audioBlob = null;
          if (ct.startsWith('audio/')) {
            audioBlob = await res.blob();
          } else {
            const json = await res.json();
            const b64 = json?.audioBase64 || json?.audios?.[0];
            if (b64) {
              const bin = atob(b64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              audioBlob = new Blob([bytes], { type: json?.mimeType || 'audio/mpeg' });
            }
          }
          if (audioBlob) {
            await saveVoiceClip(cloudCacheKey, audioBlob, { source: 'cloud_neural' });
            const url = URL.createObjectURL(audioBlob);
            cloudBlobUrlCache.set(cloudCacheKey, url);
            const ok = await this.playAudioElement(
              url,
              activeSession,
              callbacks,
              `Cloud Neural (${cloudTtsProvider}) · Warm EQ`,
              'Cloud Neural'
            );
            if (ok) return;
          }
        }
      } catch {
        // Fall through smoothly to Tier 3 offline browser fallback
      }
    }

    // TIER 2B: Optional legacy Sarvam direct key (if user manually pasted one)
    if (sarvamApiKey && sarvamApiKey.trim()) {
      try {
        const res = await fetch('https://api.sarvam.ai/text-to-speech', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-subscription-key': sarvamApiKey.trim(),
          },
          body: JSON.stringify({
            inputs: [spokenHi.text],
            target_language_code: 'hi-IN',
            speaker: sarvamSpeaker,
            pitch: 0.03,
            pace: speechRate || spokenHi.rate,
            loudness: 1.12,
            speech_sample_rate: 22050,
            enable_preprocessing: true,
            model: 'bulbul:v2',
          }),
        });
        if (res.ok && this.sessionId === activeSession) {
          const data = await res.json();
          if (data?.audios?.[0]) {
            const ok = await this.playAudioElement(
              `data:audio/wav;base64,${data.audios[0]}`,
              activeSession,
              callbacks,
              `Sarvam AI · ${sarvamSpeaker}`,
              'Cloud Neural'
            );
            if (ok) return;
          }
        }
      } catch {
        // Fall through cleanly to Tier 3
      }
    }

    if (strictHumanOnly) {
      this.usingAudioEl = false;
      this.usingSpeech = false;
      onVoiceTier?.('Real Recording');
      onVoiceLabel?.('Human Track Ready (Drop MP3 / S3)');
      onBlocked?.(false);
      onStart?.();
      this.startWavePulse(activeSession, fallbackDurationMs, callbacks);
      return;
    }

    // TIER 3: Upgraded Offline Browser `speechSynthesis` (last-resort fallback using spoken normalizer!)
    const wasBusy =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending);
    if (wasBusy) {
      await delay(45);
      if (this.sessionId !== activeSession) return;
    }

    const voices = await this.ensureVoicesLoaded();
    if (this.sessionId !== activeSession) return;

    const chosen = pickBestIndianWomanVoice(voices, preferredVoiceURI);
    const localBackup =
      voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('hi')) ||
      voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('en-in')) ||
      voices.find((v) => v.voiceURI !== chosen?.voiceURI && v.lang.toLowerCase().startsWith('en')) ||
      null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && chosen) {
      const isHindi = chosen.lang.toLowerCase().startsWith('hi');
      const normalized = isHindi ? spokenHi : spokenEn;
      const clauses = normalized.clauses.length ? normalized.clauses : splitIntoNaturalClauses(normalized.text);
      const totalChars = Math.max(1, normalized.text.length);
      const targetRate = normalized.rate;
      const targetPitch = normalized.pitch;

      this.usingAudioEl = false;
      this.usingSpeech = true;
      this.speechPauseGap = false;
      this.inSpeechSilence = false;
      onVoiceTier?.('Browser Fallback');
      onVoiceLabel?.(`${chosen.name} (${chosen.lang})`);
      onBlocked?.(false);
      onStart?.();
      this.startWavePulse(activeSession, fallbackDurationMs, callbacks);

      if (this.muted) {
        this.usingSpeech = false;
        return;
      }

      this.lastKeepAliveMs = performance.now();

      let completedChars = 0;
      for (let i = 0; i < clauses.length; i++) {
        if (this.sessionId !== activeSession || this.muted) break;
        const { text: clause, pauseMs } = clauses[i];
        this.clauseProgressFloor = Math.min(0.96, completedChars / totalChars);
        onProgress?.(this.clauseProgressFloor);

        // Seed syllable cadence right on the shared rAF clock (zero setInterval timers)
        const words = clause.split(/\s+/).filter(Boolean);
        this.clauseWords = words;
        this.clauseWordIdx = 1;
        this.sawBoundary = false;

        const primeWord = (word, approxMs = 310) => {
          this.speechPauseGap = false;
          this.activeWordSeq = wordToVisemeSequence(word);
          this.activeWordStart = performance.now();
          this.activeWordDurMs = approxMs;
          this.currentEmphasize = MEASUREMENT_TOKEN_RE.test(word);
        };

        const speakWithVoice = (voiceObj, utterText) =>
          new Promise((resolve) => {
            if (this.sessionId !== activeSession) {
              resolve({ ok: true, error: null });
              return;
            }
            const useHi = voiceObj.lang.toLowerCase().startsWith('hi');
            const utter = new SpeechSynthesisUtterance(utterText);
            utter.voice = voiceObj;
            utter.lang = useHi ? 'hi-IN' : voiceObj.lang || 'en-IN';
            utter.rate = Math.max(0.76, Math.min(1.45, targetRate * (this.playbackSpeed || 1)));
            utter.pitch = targetPitch;
            utter.volume = 1.0;

            if (words[0]) primeWord(words[0], 300);

            utter.onboundary = (ev) => {
              if (this.sessionId !== activeSession) return;
              this.sawBoundary = true;
              const word = extractWordAt(utterText, ev.charIndex || 0);
              const approxMs = Math.max(190, Math.min(540, word.length * 68));
              primeWord(word, approxMs);
            };

            utter.onpause = () => {
              this.inSpeechSilence = true;
              this.currentViseme = 'rest';
              this.currentAmplitude = 0;
            };
            utter.onresume = () => {
              this.inSpeechSilence = false;
            };

            let settled = false;
            const finish = (ok, errName = null) => {
              if (settled) return;
              settled = true;
              window.clearTimeout(guard);
              this.speechPauseGap = true;
              this.currentEmphasize = false;
              resolve({ ok, error: errName });
            };

            utter.onend = () => finish(true, null);
            utter.onerror = (ev) => {
              const code = ev?.error || 'unknown';
              if (code === 'not-allowed' || code === 'audio-busy') {
                finish(false, code);
              } else if (code === 'network' || code === 'synthesis-failed' || code === 'voice-unavailable') {
                finish(false, code);
              } else {
                finish(true, null);
              }
            };
            const guard = window.setTimeout(
              () => finish(true, null),
              Math.max(4500, utterText.length * 145 + 3200)
            );

            try {
              if (window.speechSynthesis.paused) window.speechSynthesis.resume();
              window.speechSynthesis.speak(utter);
            } catch {
              finish(false, 'exception');
            }
          });

        let result = await speakWithVoice(chosen, clause);

        // Seamless retry on local backup voice (e.g. if remote Swara/Google हिन्दी hits network glitch)
        if (
          !result.ok &&
          result.error !== 'not-allowed' &&
          localBackup &&
          this.sessionId === activeSession
        ) {
          const backupText = localBackup.lang.toLowerCase().startsWith('hi')
            ? clause
            : sanitizeForTts(textHinglish || clause);
          onVoiceLabel?.(`${localBackup.name} (${localBackup.lang})`);
          result = await speakWithVoice(localBackup, i === 0 ? backupText : clause);
          if (!localBackup.lang.toLowerCase().startsWith('hi') && i === 0 && result.ok) {
            // Backup already spoke the whole Hinglish line
            completedChars = totalChars;
            break;
          }
        }

        if (!result.ok && result.error === 'not-allowed') {
          this.clearTimers();
          this.usingSpeech = false;
          this.resetLipSync();
          onAmplitude?.(0);
          onViseme?.('rest');
          onEmphasis?.(false);
          onBlocked?.(true);
          return;
        }

        completedChars += clause.length;

        // Natural 150–230ms breathing pause with closed rest smile between clauses
        if (i < clauses.length - 1 && this.sessionId === activeSession && !this.muted) {
          this.speechPauseGap = true;
          this.currentViseme = 'rest';
          onViseme?.('rest');
          onAmplitude?.(0);
          onEmphasis?.(false);
          await delay(pauseMs);
        }
      }

      if (this.sessionId !== activeSession) return;
      if (this.muted) {
        this.usingSpeech = false;
        this.resetLipSync();
        return;
      }
      this.clearTimers();
      this.resetLipSync();
      onProgress?.(1);
      onAmplitude?.(0);
      onViseme?.('rest');
      onEmphasis?.(false);
      onEnd?.();
      return;
    }

    onVoiceLabel?.('Attach Human MP3 or Open in Edge/Chrome');
    onBlocked?.(true);
    this.usingAudioEl = false;
    this.usingSpeech = false;
    this.resetLipSync();
    onStart?.();
    this.startWavePulse(activeSession, fallbackDurationMs, callbacks);
  }

  pause() {
    if (this.timelineStart > 0) {
      this.elapsedBeforePauseMs +=
        (performance.now() - this.timelineStart) * (this.playbackSpeed || 1);
      this.timelineStart = 0;
    }
    this.clearTimers();
    this.inSpeechSilence = true;
    this.currentViseme = 'rest';
    this.currentAmplitude = 0;
    this.currentEmphasize = false;
    if (this.usingAudioEl && this.audioEl) {
      if (this.gainNode && this.audioCtx) {
        try {
          const now = this.audioCtx.currentTime;
          this.gainNode.gain.cancelScheduledValues(now);
          this.gainNode.gain.setValueAtTime(this.gainNode.gain.value || 1, now);
          this.gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.055);
        } catch {
          // Ignore fade error
        }
      }
      this.audioEl.pause();
    }
    if (this.usingSpeech && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
    }
  }

  resume(callbacks) {
    const activeSession = this.sessionId;
    this.inSpeechSilence = false;
    if (this.usingAudioEl && this.audioEl) {
      if (this.gainNode && this.audioCtx) {
        try {
          const now = this.audioCtx.currentTime;
          this.gainNode.gain.cancelScheduledValues(now);
          this.gainNode.gain.setValueAtTime(0.0001, now);
          this.gainNode.gain.linearRampToValueAtTime(1.0, now + 0.04);
        } catch {
          // Ignore fade error
        }
      }
      void this.audioEl.play();
      this.startWavePulse(activeSession, this.timelineDuration, callbacks, true);
      return true;
    }
    if (this.usingSpeech && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        this.startWavePulse(activeSession, this.timelineDuration, callbacks, true);
        return true;
      }
    }
    if (!this.usingAudioEl && !this.usingSpeech && this.elapsedBeforePauseMs > 0) {
      this.startWavePulse(activeSession, this.timelineDuration, callbacks, true);
      return true;
    }
    return false;
  }
}

export const audioController = new AndaazAudioController();
