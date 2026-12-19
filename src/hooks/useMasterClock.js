import { useCallback, useEffect, useRef, useState } from 'react';
import { audioController } from '../services/audioController';
import { probeAudioUrlExists, resolveAudioAssetUrl } from '../services/awsConfig';

/**
 * Single Source of Truth Master Clock (`src/hooks/useMasterClock.js`).
 *
 * - Runs ONE delta-clamped requestAnimationFrame loop (max 50ms dt).
 * - Syncs directly to `audioController.js` (real MP3 AnalyserNode RMS OR speechSynthesis
 *   onboundary + syllable cadence + elapsed interpolation).
 * - Exposes zero-rerender mutable refs (`visemeRef`, `amplitudeRef`, `emphasizeRef`,
 *   `clockMsRef`, `progressRef`) for 60fps HostStage motion + throttled React state
 *   for UI progress bars, timers, and the live Sync Monitor telemetry panel.
 */
export function useMasterClock() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [playbackSpeed, setPlaybackSpeedState] = useState(1);
  const [progress, setProgress] = useState(0);
  const [clockMs, setClockMs] = useState(0);
  const [amplitude, setAmplitude] = useState(0);
  const [activeVoiceName, setActiveVoiceName] = useState('Detecting Hindi Voice...');
  const [voiceTierLabel, setVoiceTierLabel] = useState('Browser Fallback');
  const [availableVoices, setAvailableVoices] = useState([]);

  // High-frequency refs read at 60fps by HostStage & utensil action cues (zero re-render thrash!)
  const visemeRef = useRef('rest');
  const emphasizeRef = useRef(false);
  const amplitudeRef = useRef(0);
  const clockMsRef = useRef(0);
  const progressRef = useRef(0);
  const isPlayingRef = useRef(false);
  const speedRef = useRef(1);
  const durationRef = useRef(8000);
  const lastUiSyncRef = useRef(0);
  const lastRequestRef = useRef(null);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  // Subscribe to loaded browser voices
  useEffect(() => {
    const unsub = audioController.subscribeVoices((list) => {
      setAvailableVoices(list);
      if (list[0]) setActiveVoiceName(`${list[0].name} (${list[0].lang})`);
    });
    return () => {
      unsub();
      audioController.stop();
    };
  }, []);

  // ONE master delta-clamped requestAnimationFrame loop driving clockMs + throttled UI telemetry
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now) => {
      const dt = Math.min(50, Math.max(4, now - lastNow));
      lastNow = now;

      if (isPlayingRef.current) {
        const tel = audioController.getLiveTelemetry();
        if (tel.usingAudioEl && tel.audioCurrentTimeMs > 0) {
          clockMsRef.current = tel.audioCurrentTimeMs;
        } else {
          clockMsRef.current = Math.min(
            durationRef.current,
            clockMsRef.current + dt * speedRef.current
          );
        }
      }

      if (now - lastUiSyncRef.current >= 60) {
        lastUiSyncRef.current = now;
        setClockMs(Math.round(clockMsRef.current));
        setAmplitude(amplitudeRef.current);
        setProgress(progressRef.current);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const resetLiveRefs = useCallback((resetClock = true) => {
    visemeRef.current = 'rest';
    emphasizeRef.current = false;
    amplitudeRef.current = 0;
    if (resetClock) {
      clockMsRef.current = 0;
      progressRef.current = 0;
    }
  }, []);

  const stop = useCallback(() => {
    audioController.stop();
    resetLiveRefs(true);
    setIsPlaying(false);
    setProgress(0);
    setClockMs(0);
    setAmplitude(0);
  }, [resetLiveRefs]);

  const unlockSpeechAndAudio = useCallback(() => {
    audioController.unlock();
    setAudioBlocked(false);
  }, []);

  const loadAndPlayScene = useCallback(
    async (req, withSeekBuffer = false) => {
      lastRequestRef.current = req;
      durationRef.current = Math.max(2000, req.fallbackDurationMs || 8000);
      resetLiveRefs(true);
      setAudioBlocked(false);
      setProgress(0);
      setClockMs(0);

      if (withSeekBuffer) {
        await audioController.prepareSeekReset();
      }

      let resolvedUrl = req.customAudioUrl || '';
      if (!resolvedUrl && req.awsConfig?.s3AudioBaseUrl?.trim() && req.audioAssetKey) {
        const candidate = resolveAudioAssetUrl(req.audioAssetKey, req.awsConfig.s3AudioBaseUrl);
        const exists = await probeAudioUrlExists(candidate);
        if (exists) resolvedUrl = candidate;
      }

      await audioController.playScene({
        sceneKey: req.sceneKey,
        dishId: req.dishId || '',
        sceneIndex: req.sceneIndex ?? 0,
        sceneKind: req.sceneKind || 'step',
        audioUrl: resolvedUrl,
        textDevanagari: req.textDevanagari,
        textHinglish: req.textHinglish,
        fallbackDurationMs: durationRef.current,
        preferredVoiceURI: req.awsConfig?.preferredBrowserVoiceURI,
        voiceStyle: req.awsConfig?.voiceStyle || 'warm_creator',
        speechRate: req.awsConfig?.speechRate,
        strictHumanOnly:
          req.awsConfig?.voiceMode === 'human_s3_only' &&
          Boolean(resolvedUrl === '' && req.awsConfig?.s3AudioBaseUrl?.trim()),
        cloudTtsProxyUrl: req.awsConfig?.cloudTtsProxyUrl || '',
        cloudTtsProvider: req.awsConfig?.cloudTtsProvider || 'polly_kajal',
        sarvamApiKey:
          req.awsConfig?.voiceMode === 'sarvam_bulbul' ? req.awsConfig?.sarvamApiKey : '',
        sarvamSpeaker: req.awsConfig?.sarvamSpeaker || 'anushka',
        onStart: () => {
          setIsPlaying(true);
        },
        onProgress: (r) => {
          progressRef.current = r;
        },
        onAmplitude: (a) => {
          amplitudeRef.current = a;
        },
        onViseme: (v) => {
          visemeRef.current = v;
        },
        onEmphasis: (emp) => {
          emphasizeRef.current = emp;
        },
        onVoiceTier: (tier) => setVoiceTierLabel(tier),
        onVoiceLabel: (label) => setActiveVoiceName(label),
        onBlocked: (blocked) => {
          setAudioBlocked(blocked);
          if (blocked) {
            resetLiveRefs(false);
            setIsPlaying(false);
            setAmplitude(0);
          }
        },
        onEnd: () => {
          resetLiveRefs(false);
          progressRef.current = 1;
          setProgress(1);
          setIsPlaying(false);
          setAmplitude(0);
          req.onSceneFinished?.();
        },
      });
    },
    [resetLiveRefs]
  );

  const pause = useCallback(() => {
    audioController.pause();
    resetLiveRefs(false);
    setIsPlaying(false);
    setAmplitude(0);
  }, [resetLiveRefs]);

  const resume = useCallback(() => {
    const resumed = audioController.resume({
      onProgress: (r) => {
        progressRef.current = r;
      },
      onAmplitude: (a) => {
        amplitudeRef.current = a;
      },
      onViseme: (v) => {
        visemeRef.current = v;
      },
      onEmphasis: (emp) => {
        emphasizeRef.current = emp;
      },
      onEnd: () => {
        resetLiveRefs(false);
        progressRef.current = 1;
        setProgress(1);
        setIsPlaying(false);
        setAmplitude(0);
        lastRequestRef.current?.onSceneFinished?.();
      },
    });
    if (resumed) {
      setIsPlaying(true);
    } else if (lastRequestRef.current) {
      void loadAndPlayScene(lastRequestRef.current, false);
    }
  }, [loadAndPlayScene, resetLiveRefs]);

  const replay = useCallback(() => {
    if (lastRequestRef.current) {
      audioController.unlock();
      void loadAndPlayScene(lastRequestRef.current, true);
    }
  }, [loadAndPlayScene]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioController.setMuted(next);
      if (next) {
        resetLiveRefs(false);
        setAmplitude(0);
      } else if (lastRequestRef.current && isPlayingRef.current) {
        void loadAndPlayScene(lastRequestRef.current, true);
      }
      return next;
    });
  }, [loadAndPlayScene, resetLiveRefs]);

  const toggleSfxMute = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      audioController.setSfxMuted(next);
      return next;
    });
  }, []);

  const setPlaybackSpeed = useCallback((speed) => {
    const clean = Math.max(0.5, Math.min(2, Number(speed) || 1));
    setPlaybackSpeedState(clean);
    audioController.setPlaybackSpeed(clean);
  }, []);

  const playKitchenChime = useCallback((kind = 'step_done') => {
    audioController.playKitchenChime(kind);
  }, []);

  return {
    isPlaying,
    isMuted,
    sfxMuted,
    audioBlocked,
    playbackSpeed,
    progress,
    clockMs,
    amplitude,
    visemeRef,
    emphasizeRef,
    amplitudeRef,
    clockMsRef,
    progressRef,
    activeVoiceName,
    voiceTierLabel,
    availableVoices,
    unlockSpeechAndAudio,
    loadAndPlayScene,
    pause,
    resume,
    replay,
    toggleMute,
    toggleSfxMute,
    setPlaybackSpeed,
    playKitchenChime,
    stop,
  };
}
