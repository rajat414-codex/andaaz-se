/**
 * Bulletproof 3-Tier Natural Voice & Real-Time Lip-Sync Controller (`src/services/audioController.js`).
 *
 * Reliability Guarantees (Chrome / Edge on Windows):
 *  1. Zero Web Audio Silence Traps — `createMediaElementSource()` is ONLY attached AFTER
 *     an actual MP3/blob reaches `readyState >= 2` cleanly without CORS/404 errors.
 *     Missing files bypass `<audio>` immediately and never stall waiting on a 404.
 *  2. Synchronous User-Gesture Path — When no registered clip or configured S3/Cloud URL
 *     exists, `speechSynthesis.speak()` fires SYNCHRONOUSLY inside the click/cue call stack
 *     so browser autoplay policy never silently blocks voice playback.
 *  3. GC-Safe Utterance Pinning — Active `SpeechSynthesisUtterance` is always pinned on
 *     `window.__activeAndaazUtterance` so Chromium GC never kills `onstart/onboundary/onend`.
 *  4. Clean Cancel/Resume/Keep-Alive — Only cancels when explicitly switching scenes,
 *     stopping, or replacing speech (100ms reset buffer); calls `resume()` before every
 *     `speak()`; runs a safe 10s `setInterval` calling `resume()` only while
 *     `speaking && !paused`.
 *  5. Live Voice Diagnostics — Exposes `engine` (`Real MP3` | `Cloud Neural` | `Browser TTS`),
 *     `voiceName`, `status` (`Ready` | `Speaking` | `Paused` | `Blocked` | `Error`), `error`,
 *     and a direct `testVoice()` Hindi greeting.
 */
import { normalizeSpokenScript } from '../utils/spokenScript';
import { getVoiceClip, listSavedVoiceMeta, saveVoiceClip } from '../utils/voiceStorage';

const delay = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
const cloudBlobUrlCache = new Map();
const registeredClipCache = new Map(); // sceneKey -> { url, label, tier }
const probedMissingUrls = new Set();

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
  const hiVoices = voices
    .filter((v) => (v.lang || '').toLowerCase().startsWith('hi'))
    .sort((a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a));
  if (hiVoices[0]) return hiVoices[0];

  const enInVoices = voices
    .filter((v) => (v.lang || '').toLowerCase().startsWith('en-in'))
    .sort((a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a));
  if (enInVoices[0]) return enInVoices[0];

  const sorted = [...voices].sort((a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a));
  return sorted[0] || voices[0] || null;
}

function splitIntoNaturalClauses(text) {
  const raw = String(text || '').trim();
  if (!raw) return [];
  const sentenceParts = raw
    .split(/(?<=[।!?\.—])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses = [];
  for (const part of sentenceParts) {
    if (part.length <= 92) {
      clauses.push({ text: part, pauseMs: 180 });
    } else {
      const subParts = part
        .split(/(?<=[,;:])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      subParts.forEach((sub, idx) => {
        clauses.push({
          text: sub,
          pauseMs: idx === subParts.length - 1 ? 180 : 130,
        });
      });
    }
  }
  return clauses.length ? clauses : [{ text: raw, pauseMs: 160 }];
}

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
    if (/[mpbमपबभ]/.test(ch)) seq.push('closed_mbp');
    else if (/[ouऊउओऔूुोौ]/.test(ch)) seq.push('round_oo');
    else if (/[ieईइएऐीिेै]/.test(ch)) seq.push('wide_ee');
    else if (/[aआअा]/.test(ch)) seq.push(next === 'a' || ch === 'आ' || ch === 'ा' ? 'open_ah' : 'slight');
    else if (i === 0 || i % 3 === 0) seq.push('slight');
  }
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

function getSafeSpokenFallback(text, isHindi, voiceStyle, sceneKind) {
  return normalizeSpokenScript(text, { isHindi, voiceStyle, sceneKind });
}

class AndaazAudioController {
  constructor() {
    this.sessionId = 0;
    this.audioEl = null;
    this.audioCtx = null;
    this.analyser = null;
    this.gainNode = null;
    this.activeUtterance = null;
    this.rafId = null;
    this.keepAliveId = null;
    this.speakDelayId = null;
    this.cachedVoices = [];
    this.unlocked = false;
    this.muted = false;
    this.sfxMuted = false;
    this.usingAudioEl = false;
    this.usingSpeech = false;
    this.isActiveSession = false;
    this.playbackSpeed = 1;
    this.elapsedBeforePauseMs = 0;
    this.clauseProgressFloor = 0;
    this.timelineStart = 0;
    this.timelineDuration = 8000;
    this.voiceListeners = new Set();
    this.diagListeners = new Set();

    // Diagnostics state
    this.diagnostics = {
      engine: 'Browser TTS', // 'Real MP3' | 'Cloud Neural' | 'Browser TTS'
      status: 'Ready', // 'Ready' | 'Speaking' | 'Paused' | 'Blocked' | 'Error'
      error: '',
      voiceName: 'Detecting Hindi Voice...',
      tierLabel: 'Browser Fallback',
    };

    // Lip-sync state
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

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const load = () => {
        const list = window.speechSynthesis.getVoices();
        if (list.length > 0) {
          this.cachedVoices = [...list].sort(
            (a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a)
          );
          const best = pickBestIndianWomanVoice(this.cachedVoices);
          if (best && this.diagnostics.status === 'Ready') {
            this.updateDiagnostics({
              voiceName: `${best.name} (${best.lang})`,
            });
          }
          this.voiceListeners.forEach((cb) => cb(this.cachedVoices));
        }
      };
      load();
      window.speechSynthesis.addEventListener?.('voiceschanged', load);
      // Safety fallback check after 500ms in case voiceschanged never fires
      window.setTimeout(load, 500);
    }

    // Hydrate any user-recorded IndexedDB clips into memory synchronously after init
    void this.hydrateSavedClips();
  }

  async hydrateSavedClips() {
    if (typeof window === 'undefined') return;
    try {
      const meta = await listSavedVoiceMeta();
      for (const [key, info] of Object.entries(meta || {})) {
        if (info?.source === 'user_recording' && !registeredClipCache.has(key)) {
          const saved = await getVoiceClip(key);
          if (saved?.blob) {
            registeredClipCache.set(key, {
              url: URL.createObjectURL(saved.blob),
              label: 'My Recorded Voice · Warm EQ',
              tier: 'Real Recording',
            });
          }
        }
      }
    } catch {
      // IndexedDB optional
    }
  }

  registerClip(sceneKey, url, label = 'My Recorded Voice · Warm EQ', tier = 'Real Recording') {
    if (!sceneKey) return;
    if (!url) {
      registeredClipCache.delete(sceneKey);
      return;
    }
    registeredClipCache.set(sceneKey, { url, label, tier });
  }

  subscribeVoices(cb) {
    this.voiceListeners.add(cb);
    if (this.cachedVoices.length > 0) cb(this.cachedVoices);
    return () => this.voiceListeners.delete(cb);
  }

  subscribeDiagnostics(cb) {
    this.diagListeners.add(cb);
    cb({ ...this.diagnostics });
    return () => this.diagListeners.delete(cb);
  }

  updateDiagnostics(patch) {
    this.diagnostics = { ...this.diagnostics, ...patch };
    const snap = { ...this.diagnostics };
    this.diagListeners.forEach((cb) => cb(snap));
  }

  getDiagnostics() {
    return { ...this.diagnostics };
  }

  getVoicesSync() {
    if (this.cachedVoices.length > 0) return this.cachedVoices;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const now = window.speechSynthesis.getVoices();
      if (now.length > 0) {
        this.cachedVoices = [...now].sort(
          (a, b) => scoreIndianWomanVoice(b) - scoreIndianWomanVoice(a)
        );
      }
    }
    return this.cachedVoices;
  }

  async ensureVoicesLoaded() {
    const sync = this.getVoicesSync();
    if (sync.length > 0) return sync;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];

    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(this.getVoicesSync());
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', finish, { once: true });
      window.setTimeout(finish, 500);
    });
  }

  ensureAudioContext() {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    this.ensureAudioContext();
    if ('speechSynthesis' in window) {
      try {
        this.getVoicesSync();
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
        playTone(659.25, 0, 0.24, 0.045);
        playTone(880, 0.08, 0.36, 0.05);
      } else if (kind === 'verdict_wait') {
        playTone(440, 0, 0.2, 0.036);
      } else if (kind === 'dish_ready') {
        playTone(523.25, 0, 0.28, 0.045);
        playTone(659.25, 0.1, 0.3, 0.045);
        playTone(783.99, 0.21, 0.48, 0.05);
      } else {
        playTone(587.33, 0, 0.18, 0.03);
        playTone(783.99, 0.07, 0.28, 0.028);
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
    if (this.speakDelayId !== null) {
      window.clearTimeout(this.speakDelayId);
      this.speakDelayId = null;
    }
  }

  startSpeechKeepAlive() {
    if (this.keepAliveId !== null) window.clearInterval(this.keepAliveId);
    // Safe Chrome/Edge 10s keep-alive: ONLY calls resume() while speaking && !paused
    this.keepAliveId = window.setInterval(() => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // Ignore keep-alive quirk
        }
      }
    }, 10000);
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
  }

  async prepareSeekReset() {
    this.stop(true);
    await delay(100);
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

  hasActivePlayback() {
    return Boolean(
      this.isActiveSession ||
        this.usingAudioEl ||
        this.usingSpeech ||
        (typeof window !== 'undefined' &&
          'speechSynthesis' in window &&
          (window.speechSynthesis.speaking || window.speechSynthesis.pending))
    );
  }

  /**
   * Stops playback cleanly. Set `forceCancel = false` inside StrictMode mount cleanups
   * so idle mounts NEVER issue destructive `speechSynthesis.cancel()` calls.
   */
  stop(forceCancel = true) {
    const hadActive = this.hasActivePlayback();
    this.sessionId += 1;
    this.isActiveSession = false;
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
        this.gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.045);
      } catch {
        // Ignore fade-out quirk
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

    if (forceCancel && hadActive && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel quirk
      }
    }

    this.activeUtterance = null;
    if (typeof window !== 'undefined') {
      window.__activeAndaazUtterance = null;
    }
    this.usingAudioEl = false;
    this.usingSpeech = false;

    if (this.diagnostics.status === 'Speaking' || this.diagnostics.status === 'Paused') {
      this.updateDiagnostics({ status: 'Ready' });
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.audioEl) this.audioEl.muted = muted;
    if (muted) {
      this.resetLipSync();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
      this.updateDiagnostics({ status: 'Paused' });
    }
  }

  setPlaybackSpeed(speed) {
    const clean = Math.max(0.5, Math.min(2, Number(speed) || 1));
    this.playbackSpeed = clean;
    if (this.audioEl) {
      this.audioEl.playbackRate = clean;
    }
  }

  sampleAnalyserLipSync(nowMs) {
    if (!this.analyser || this.muted) {
      this.currentAmplitude = 0;
      this.currentViseme = 'rest';
      return { amplitude: 0, viseme: 'rest' };
    }

    const freqLen = this.analyser.frequencyBinCount;
    const bins = new Uint8Array(freqLen);
    this.analyser.getByteFrequencyData(bins);

    const sampleRate = this.audioCtx?.sampleRate || 48000;
    const binHz = sampleRate / (freqLen * 2);

    let lowSum = 0, lowCount = 0;
    let midSum = 0, midCount = 0;
    let highSum = 0, highCount = 0;

    for (let i = 1; i < freqLen; i++) {
      const hz = i * binHz;
      const val = bins[i] / 255;
      if (hz >= 220 && hz < 680) { lowSum += val; lowCount++; }
      else if (hz >= 680 && hz < 1850) { midSum += val; midCount++; }
      else if (hz >= 1850 && hz <= 3400) { highSum += val; highCount++; }
    }

    const low = lowCount ? lowSum / lowCount : 0;
    const mid = midCount ? midSum / midCount : 0;
    const high = highCount ? highSum / highCount : 0;
    const rawRms = Math.min(1, (low * 0.34 + mid * 0.44 + high * 0.22) * 1.9);
    const rms = this.currentAmplitude + (rawRms - this.currentAmplitude) * 0.22;
    const total = Math.max(0.001, low + mid + high);
    const highRatio = high / total;
    const lowMidRatio = (low + mid * 0.65) / total;

    let nextViseme = this.currentViseme;
    if (rms < 0.065) {
      nextViseme = 'rest';
    } else if (nowMs >= this.visemeHoldUntil) {
      if (rms < 0.14) nextViseme = this.currentViseme === 'open_ah' ? 'closed_mbp' : 'slight';
      else if (highRatio > 0.34) nextViseme = 'wide_ee';
      else if (lowMidRatio > 0.68 && rms < 0.42) nextViseme = 'round_oo';
      else if (rms > 0.34 || mid > 0.28) nextViseme = 'open_ah';
      else nextViseme = 'slight';
      this.visemeHoldUntil = nowMs + 55;
    }

    this.currentAmplitude = rms;
    this.currentViseme = nextViseme;
    this.currentEmphasize = rms > 0.46;
    return { amplitude: rms, viseme: nextViseme };
  }

  startWavePulse(activeSession, fallbackDurationMs, callbacks, preserveElapsed = false) {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    if (!preserveElapsed) {
      this.elapsedBeforePauseMs = 0;
      this.clauseProgressFloor = 0;
    }
    this.timelineStart = performance.now();
    this.timelineDuration = Math.max(1800, fallbackDurationMs || 5000);

    const emitFrame = (amp, viseme, emphasize) => {
      callbacks.onAmplitude?.(amp);
      callbacks.onViseme?.(viseme);
      callbacks.onEmphasis?.(emphasize);
    };

    const tick = () => {
      if (this.sessionId !== activeSession) return;
      const nowMs = performance.now();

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
            // Audio element playing directly without Web Audio analyser (no CORS): gentle live pulse
            const wave = 0.42 + 0.24 * Math.sin(nowMs * 0.014) + 0.14 * Math.cos(nowMs * 0.029);
            const v = wave > 0.56 ? 'open_ah' : wave > 0.4 ? 'slight' : 'closed_mbp';
            this.currentAmplitude = wave;
            this.currentViseme = v;
            emitFrame(wave, v, wave > 0.65);
          }
          this.rafId = window.requestAnimationFrame(tick);
        } else {
          emitFrame(0, 'rest', false);
        }
        return;
      }

      if (this.usingSpeech && !this.muted) {
        if (this.speechPauseGap || this.inSpeechSilence) {
          this.currentViseme = 'rest';
          this.currentAmplitude = 0;
          emitFrame(0, 'rest', false);
        } else {
          const wordElapsed = Math.max(0, nowMs - this.activeWordStart);
          if (!this.sawBoundary && wordElapsed >= this.activeWordDurMs) {
            if (this.clauseWordIdx < this.clauseWords.length) {
              const nextWord = this.clauseWords[this.clauseWordIdx++];
              this.activeWordSeq = wordToVisemeSequence(nextWord);
              this.activeWordStart = nowMs;
              this.activeWordDurMs = Math.max(190, Math.min(440, nextWord.length * 64));
              this.currentEmphasize = MEASUREMENT_TOKEN_RE.test(nextWord);
            } else {
              this.speechPauseGap = true;
            }
          }

          const clampedElapsed = Math.max(0, nowMs - this.activeWordStart);
          const ratio = Math.min(0.999, clampedElapsed / Math.max(110, this.activeWordDurMs));
          const seq = this.activeWordSeq;
          const v = seq[Math.min(seq.length - 1, Math.floor(ratio * seq.length))] || 'slight';
          const ampMap = {
            rest: 0,
            closed_mbp: 0.16,
            slight: 0.44,
            round_oo: 0.6,
            wide_ee: 0.7,
            open_ah: 0.88,
          };
          const pulse = 0.86 + 0.14 * Math.sin(nowMs * 0.022);
          const targetAmp = Math.min(1, (ampMap[v] || 0.36) * pulse);
          const smoothAmp = this.currentAmplitude + (targetAmp - this.currentAmplitude) * 0.22;
          this.currentViseme = v;
          this.currentAmplitude = smoothAmp;
          emitFrame(smoothAmp, v, this.currentEmphasize);
        }
        const totalElapsedMs =
          this.elapsedBeforePauseMs + (nowMs - this.timelineStart) * (this.playbackSpeed || 1);
        const estRatio = Math.min(0.97, totalElapsedMs / Math.max(1000, this.timelineDuration));
        callbacks.onProgress?.(Math.max(this.clauseProgressFloor || 0, estRatio));
        this.rafId = window.requestAnimationFrame(tick);
        return;
      }

      // Silent muted timeline fallback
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
   * Loads & plays a real MP3/blob safely.
   * STRICT RULE: NEVER calls `createMediaElementSource()` until `readyState >= 2` is confirmed!
   */
  async playAudioElement(url, activeSession, callbacks, label, tier = 'Real Recording') {
    if (this.sessionId !== activeSession || !url || probedMissingUrls.has(url)) return false;

    const audio = new Audio();
    const isLocalBlob = url.startsWith('blob:') || url.startsWith('data:');
    if (!isLocalBlob) {
      audio.crossOrigin = 'anonymous';
    }
    audio.preload = 'auto';
    audio.muted = this.muted;
    audio.playbackRate = this.playbackSpeed || 1;
    audio.src = url;

    // Wait cleanly for readyState >= 2 (loadeddata / canplay) before attaching Web Audio!
    const loaded = await new Promise((resolve) => {
      if (audio.readyState >= 2) {
        resolve(true);
        return;
      }
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        audio.removeEventListener('loadeddata', onOk);
        audio.removeEventListener('canplay', onOk);
        audio.removeEventListener('error', onErr);
        resolve(ok);
      };
      const onOk = () => done(audio.readyState >= 2);
      const onErr = () => done(false);
      const timer = window.setTimeout(() => done(audio.readyState >= 2), 2500);
      audio.addEventListener('loadeddata', onOk, { once: true });
      audio.addEventListener('canplay', onOk, { once: true });
      audio.addEventListener('error', onErr, { once: true });
      try {
        audio.load();
      } catch {
        done(false);
      }
    });

    if (this.sessionId !== activeSession) return false;
    if (!loaded || audio.readyState < 2) {
      probedMissingUrls.add(url);
      audio.src = '';
      return false;
    }

    this.audioEl = audio;
    this.usingAudioEl = true;
    this.usingSpeech = false;
    this.isActiveSession = true;
    this.analyser = null;
    this.gainNode = null;

    // Safe to attach Web Audio mastering chain ONLY after readyState >= 2 confirmed!
    const ctx = this.ensureAudioContext();
    if (ctx && (isLocalBlob || audio.crossOrigin === 'anonymous')) {
      try {
        const src = ctx.createMediaElementSource(audio);
        const highPass = ctx.createBiquadFilter();
        highPass.type = 'highpass';
        highPass.frequency.value = 85;
        highPass.Q.value = 0.7;

        const warmth = ctx.createBiquadFilter();
        warmth.type = 'lowshelf';
        warmth.frequency.value = 220;
        warmth.gain.value = 1.8;

        const presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.value = 2800;
        presence.Q.value = 1.0;
        presence.gain.value = 2.0;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.knee.value = 18;
        comp.ratio.value = 3.5;
        comp.attack.value = 0.008;
        comp.release.value = 0.14;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.04);
        this.gainNode = gain;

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

    audio.onended = () => {
      if (this.sessionId !== activeSession) return;
      this.clearTimers();
      this.resetLipSync();
      this.isActiveSession = false;
      this.updateDiagnostics({ status: 'Ready' });
      callbacks.onProgress?.(1);
      callbacks.onAmplitude?.(0);
      callbacks.onViseme?.('rest');
      callbacks.onEmphasis?.(false);
      callbacks.onEnd?.();
    };

    try {
      await audio.play();
      if (this.sessionId !== activeSession) return false;
      const engine = tier === 'Cloud Neural' ? 'Cloud Neural' : 'Real MP3';
      this.updateDiagnostics({ engine, status: 'Speaking', error: '', voiceName: label, tierLabel: tier });
      callbacks.onVoiceTier?.(tier);
      callbacks.onVoiceLabel?.(label);
      callbacks.onBlocked?.(false);
      callbacks.onStart?.();
      this.startWavePulse(activeSession, Math.max(2000, (audio.duration || 5) * 1000), callbacks);
      return true;
    } catch (err) {
      this.usingAudioEl = false;
      this.analyser = null;
      this.gainNode = null;
      this.updateDiagnostics({ status: 'Blocked', error: err?.name || 'play-blocked' });
      return false;
    }
  }

  /**
   * Core synchronous-friendly speechSynthesis runner (Tier 3).
   * Fires `speak()` synchronously inside click gestures when nothing is already playing,
   * OR after a clean 100ms reset timeout when replacing active speech!
   */
  runBrowserSpeech({
    activeSession,
    spokenHi,
    spokenEn,
    textHinglish,
    fallbackDurationMs,
    preferredVoiceURI,
    voiceStyle,
    sceneKind,
    callbacks,
    waitBeforeSpeakMs = 0,
  }) {
    const startWithVoices = (voices) => {
      if (this.sessionId !== activeSession) return;

      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        this.updateDiagnostics({
          engine: 'Browser TTS',
          status: 'Error',
          error: 'speechSynthesis not supported',
          voiceName: 'Unavailable',
          tierLabel: 'Browser Fallback',
        });
        callbacks.onBlocked?.(true);
        return;
      }

      const chosen = pickBestIndianWomanVoice(voices, preferredVoiceURI);
      const localBackup =
        voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('hi')) ||
        voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('en-in')) ||
        voices.find((v) => v.voiceURI !== chosen?.voiceURI) ||
        null;

      const voiceLabel = chosen ? `${chosen.name} (${chosen.lang})` : 'System Default Voice';
      const isHindi = chosen ? chosen.lang.toLowerCase().startsWith('hi') : true;
      const normalized = isHindi ? spokenHi : spokenEn;
      const clauses =
        normalized.clauses && normalized.clauses.length
          ? normalized.clauses
          : splitIntoNaturalClauses(normalized.text);
      const totalChars = Math.max(1, normalized.text.length);

      this.usingAudioEl = false;
      this.usingSpeech = true;
      this.isActiveSession = true;
      this.speechPauseGap = false;
      this.inSpeechSilence = false;

      this.updateDiagnostics({
        engine: 'Browser TTS',
        status: this.muted ? 'Paused' : 'Speaking',
        error: '',
        voiceName: voiceLabel,
        tierLabel: 'Browser Fallback',
      });

      callbacks.onVoiceTier?.('Browser Fallback');
      callbacks.onVoiceLabel?.(voiceLabel);
      callbacks.onBlocked?.(false);
      callbacks.onStart?.();
      this.startWavePulse(activeSession, fallbackDurationMs, callbacks);

      if (this.muted) {
        this.usingSpeech = false;
        return;
      }

      if (!clauses.length) {
        this.clearTimers();
        this.resetLipSync();
        this.isActiveSession = false;
        this.updateDiagnostics({ status: 'Ready' });
        callbacks.onProgress?.(1);
        callbacks.onEnd?.();
        return;
      }

      this.startSpeechKeepAlive();

      const speakClauseAt = (idx, completedChars) => {
        if (this.sessionId !== activeSession || this.muted) return;
        if (idx >= clauses.length) {
          this.clearTimers();
          this.resetLipSync();
          this.isActiveSession = false;
          this.activeUtterance = null;
          window.__activeAndaazUtterance = null;
          this.updateDiagnostics({ status: 'Ready', error: '' });
          callbacks.onProgress?.(1);
          callbacks.onAmplitude?.(0);
          callbacks.onViseme?.('rest');
          callbacks.onEmphasis?.(false);
          callbacks.onEnd?.();
          return;
        }

        const { text: clause, pauseMs } = clauses[idx];
        this.clauseProgressFloor = Math.min(0.96, completedChars / totalChars);
        callbacks.onProgress?.(this.clauseProgressFloor);

        const words = clause.split(/\s+/).filter(Boolean);
        this.clauseWords = words;
        this.clauseWordIdx = 1;
        this.sawBoundary = false;

        const primeWord = (word, approxMs = 280) => {
          this.speechPauseGap = false;
          this.activeWordSeq = wordToVisemeSequence(word);
          this.activeWordStart = performance.now();
          this.activeWordDurMs = approxMs;
          this.currentEmphasize = MEASUREMENT_TOKEN_RE.test(word);
        };

        const fireUtterance = (voiceObj, utterText, allowBackupRetry) => {
          const utter = new SpeechSynthesisUtterance(utterText);
          if (voiceObj) utter.voice = voiceObj;
          utter.lang = voiceObj
            ? voiceObj.lang.toLowerCase().startsWith('hi')
              ? 'hi-IN'
              : voiceObj.lang || 'en-IN'
            : 'hi-IN';
          utter.rate = Math.max(0.78, Math.min(1.45, normalized.rate * (this.playbackSpeed || 1)));
          utter.pitch = normalized.pitch;
          utter.volume = 1.0;

          // GC-SAFETY: Pin utterance globally so Chromium never kills callbacks mid-sentence!
          this.activeUtterance = utter;
          window.__activeAndaazUtterance = utter;

          if (words[0]) primeWord(words[0], 290);

          utter.onstart = () => {
            if (this.sessionId !== activeSession) return;
            this.inSpeechSilence = false;
            this.updateDiagnostics({ status: 'Speaking', error: '' });
          };

          utter.onboundary = (ev) => {
            if (this.sessionId !== activeSession) return;
            this.sawBoundary = true;
            const word = extractWordAt(utterText, ev.charIndex || 0);
            primeWord(word, Math.max(180, Math.min(520, word.length * 64)));
          };

          utter.onpause = () => {
            this.inSpeechSilence = true;
            this.currentViseme = 'rest';
            this.currentAmplitude = 0;
            this.updateDiagnostics({ status: 'Paused' });
          };

          utter.onresume = () => {
            this.inSpeechSilence = false;
            this.updateDiagnostics({ status: 'Speaking' });
          };

          let settled = false;
          const finishClause = (errCode = '') => {
            if (settled) return;
            settled = true;
            window.clearTimeout(guard);
            if (this.sessionId !== activeSession) return;

            if (errCode === 'not-allowed') {
              this.clearTimers();
              this.usingSpeech = false;
              this.isActiveSession = false;
              this.resetLipSync();
              this.updateDiagnostics({ status: 'Blocked', error: errCode });
              callbacks.onAmplitude?.(0);
              callbacks.onViseme?.('rest');
              callbacks.onEmphasis?.(false);
              callbacks.onBlocked?.(true);
              return;
            }

            if (
              allowBackupRetry &&
              errCode &&
              errCode !== 'interrupted' &&
              errCode !== 'canceled' &&
              localBackup &&
              localBackup.voiceURI !== voiceObj?.voiceURI
            ) {
              const backupHi = localBackup.lang.toLowerCase().startsWith('hi');
              const backupText = backupHi
                ? clause
                : getSafeSpokenFallback(textHinglish || clause, false, voiceStyle, sceneKind).text;
              const bLabel = `${localBackup.name} (${localBackup.lang})`;
              this.updateDiagnostics({ voiceName: bLabel, error: `retry:${errCode}` });
              callbacks.onVoiceLabel?.(bLabel);
              fireUtterance(localBackup, backupText, false);
              return;
            }

            const nextCompleted = completedChars + clause.length;
            if (idx < clauses.length - 1 && !this.muted) {
              this.speechPauseGap = true;
              this.currentViseme = 'rest';
              callbacks.onViseme?.('rest');
              callbacks.onAmplitude?.(0);
              callbacks.onEmphasis?.(false);
              this.speakDelayId = window.setTimeout(() => {
                speakClauseAt(idx + 1, nextCompleted);
              }, pauseMs);
            } else {
              speakClauseAt(idx + 1, nextCompleted);
            }
          };

          utter.onend = () => finishClause('');
          utter.onerror = (ev) => {
            const code = ev?.error || 'unknown';
            if (code === 'interrupted' || code === 'canceled') return;
            if (code !== 'not-allowed') {
              this.updateDiagnostics({ status: 'Error', error: code });
            }
            finishClause(code);
          };

          const guard = window.setTimeout(
            () => finishClause(''),
            Math.max(4000, utterText.length * 145 + 2600)
          );

          try {
            window.speechSynthesis.resume();
            window.speechSynthesis.speak(utter);
          } catch (err) {
            this.updateDiagnostics({ status: 'Error', error: err?.message || 'speak-exception' });
            finishClause('not-allowed');
          }
        };

        fireUtterance(chosen, clause, true);
      };

      speakClauseAt(0, 0);
    };

    const launch = () => {
      const syncVoices = this.getVoicesSync();
      if (syncVoices.length > 0) {
        startWithVoices(syncVoices);
      } else {
        void this.ensureVoicesLoaded().then(startWithVoices);
      }
    };

    if (waitBeforeSpeakMs > 0) {
      this.speakDelayId = window.setTimeout(launch, waitBeforeSpeakMs);
    } else {
      launch();
    }
  }

  /**
   * Direct synchronous Hindi greeting test for the `Test Voice` button in Audio & AWS.
   */
  testVoice(preferredVoiceURI, voiceStyle = 'warm_creator') {
    this.unlock();
    const hadActive = this.hasActivePlayback();
    this.stop(true);
    const activeSession = this.sessionId;
    const greeting = 'नमस्ते! अंदाज़ से में आपका स्वागत है। आवाज़ बिल्कुल सही चल रही है।';
    const spokenHi = getSafeSpokenFallback(greeting, true, voiceStyle, 'welcome');
    const spokenEn = getSafeSpokenFallback(
      'Namaste! Welcome to AndaaZ Se. Voice playback is working cleanly.',
      false,
      voiceStyle,
      'welcome'
    );

    this.runBrowserSpeech({
      activeSession,
      spokenHi,
      spokenEn,
      textHinglish: 'Namaste! Welcome to AndaaZ Se. Voice playback is working cleanly.',
      fallbackDurationMs: 4500,
      preferredVoiceURI,
      voiceStyle,
      sceneKind: 'welcome',
      callbacks: {},
      waitBeforeSpeakMs: hadActive ? 100 : 0,
    });
  }

  /**
   * Plays a scene or CueSegment cleanly.
   * Synchronous gesture path when no registered local/custom/cloud audio exists!
   */
  playScene({
    sceneKey = '',
    audioUrl = '',
    textDevanagari = '',
    textHinglish = '',
    sceneKind = 'step',
    fallbackDurationMs = 5000,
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
    const hadActive = this.hasActivePlayback();
    this.stop(true);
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

    const spokenHi = getSafeSpokenFallback(textDevanagari, true, voiceStyle, sceneKind);
    const spokenEn = getSafeSpokenFallback(
      textHinglish || textDevanagari,
      false,
      voiceStyle,
      sceneKind
    );

    // 1. Check in-memory registered Tier 1 recording (instant, zero 404 HEAD!)
    const registered = registeredClipCache.get(sceneKey);
    const directUrl = audioUrl || registered?.url || '';
    if (directUrl && !probedMissingUrls.has(directUrl)) {
      void this.playAudioElement(
        directUrl,
        activeSession,
        callbacks,
        registered?.label || 'Studio MP3 · Warm EQ',
        registered?.tier || 'Real Recording'
      ).then((ok) => {
        if (!ok && this.sessionId === activeSession) {
          this.runBrowserSpeech({
            activeSession,
            spokenHi,
            spokenEn,
            textHinglish,
            fallbackDurationMs,
            preferredVoiceURI,
            voiceStyle,
            sceneKind,
            callbacks,
            waitBeforeSpeakMs: 60,
          });
        }
      });
      return;
    }

    // 2. Check configured Tier 2 Cloud Neural proxy (ONLY when user actually configured a URL!)
    const cloudCacheKey = `cloud:${cloudTtsProvider}:${voiceStyle}:${sceneKey || spokenHi.text.slice(0, 64)}`;
    if (cloudBlobUrlCache.has(cloudCacheKey)) {
      void this.playAudioElement(
        cloudBlobUrlCache.get(cloudCacheKey),
        activeSession,
        callbacks,
        `Cloud Neural (${cloudTtsProvider}) · Cached`,
        'Cloud Neural'
      ).then((ok) => {
        if (!ok && this.sessionId === activeSession) {
          this.runBrowserSpeech({
            activeSession,
            spokenHi,
            spokenEn,
            textHinglish,
            fallbackDurationMs,
            preferredVoiceURI,
            voiceStyle,
            sceneKind,
            callbacks,
            waitBeforeSpeakMs: 60,
          });
        }
      });
      return;
    }

    if ((cloudTtsProxyUrl && cloudTtsProxyUrl.trim()) || (sarvamApiKey && sarvamApiKey.trim())) {
      void this.tryCloudThenFallback({
        activeSession,
        cloudCacheKey,
        cloudTtsProxyUrl,
        cloudTtsProvider,
        sarvamApiKey,
        sarvamSpeaker,
        spokenHi,
        spokenEn,
        textHinglish,
        fallbackDurationMs,
        preferredVoiceURI,
        voiceStyle,
        speechRate,
        sceneKind,
        callbacks,
      });
      return;
    }

    if (strictHumanOnly) {
      this.usingAudioEl = false;
      this.usingSpeech = false;
      this.updateDiagnostics({
        engine: 'Real MP3',
        status: 'Ready',
        voiceName: 'Human Track Ready (Drop MP3 / S3)',
        tierLabel: 'Real Recording',
      });
      onVoiceTier?.('Real Recording');
      onVoiceLabel?.('Human Track Ready (Drop MP3 / S3)');
      onBlocked?.(false);
      onStart?.();
      this.startWavePulse(activeSession, fallbackDurationMs, callbacks);
      return;
    }

    // 3. Default immediate path: Tier 3 Browser TTS (SYNCHRONOUS on fresh click gesture!)
    this.runBrowserSpeech({
      activeSession,
      spokenHi,
      spokenEn,
      textHinglish,
      fallbackDurationMs,
      preferredVoiceURI,
      voiceStyle,
      sceneKind,
      callbacks,
      waitBeforeSpeakMs: hadActive ? 100 : 0,
    });
  }

  async tryCloudThenFallback({
    activeSession,
    cloudCacheKey,
    cloudTtsProxyUrl,
    cloudTtsProvider,
    sarvamApiKey,
    sarvamSpeaker,
    spokenHi,
    spokenEn,
    textHinglish,
    fallbackDurationMs,
    preferredVoiceURI,
    voiceStyle,
    speechRate,
    sceneKind,
    callbacks,
  }) {
    if (cloudTtsProxyUrl && cloudTtsProxyUrl.trim()) {
      try {
        const cached = await getVoiceClip(cloudCacheKey);
        if (cached?.blob && this.sessionId === activeSession) {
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
        // Fall through cleanly to Tier 3
      }
    }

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
        // Fall through cleanly
      }
    }

    if (this.sessionId === activeSession) {
      this.runBrowserSpeech({
        activeSession,
        spokenHi,
        spokenEn,
        textHinglish,
        fallbackDurationMs,
        preferredVoiceURI,
        voiceStyle,
        sceneKind,
        callbacks,
        waitBeforeSpeakMs: 60,
      });
    }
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
      this.audioEl.pause();
    }
    if (this.usingSpeech && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore
      }
    }
    this.updateDiagnostics({ status: 'Paused' });
  }

  resume(callbacks) {
    const activeSession = this.sessionId;
    this.inSpeechSilence = false;
    if (this.usingAudioEl && this.audioEl) {
      void this.audioEl.play().catch(() => {});
      this.updateDiagnostics({ status: 'Speaking' });
      this.startWavePulse(activeSession, this.timelineDuration, callbacks, true);
      return true;
    }
    if (this.usingSpeech && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // Ignore
        }
        this.startSpeechKeepAlive();
        this.updateDiagnostics({ status: 'Speaking' });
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
