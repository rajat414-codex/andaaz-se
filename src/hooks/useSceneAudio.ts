import { useCallback, useEffect, useRef, useState } from 'react';
import { audioController } from '../services/audioController';
import { probeAudioUrlExists, resolveAudioAssetUrl } from '../services/awsConfig';
import { AwsConfigState, VisemeType } from '../types/cooking';

export interface SceneAudioRequest {
  sceneKey: string;
  audioAssetKey: string;
  textDevanagari: string;
  textHinglish: string;
  customAudioUrl?: string;
  fallbackDurationMs: number;
  awsConfig: AwsConfigState;
  onSceneFinished?: () => void;
}

export interface SceneAudioHookState {
  isPlaying: boolean;
  isMuted: boolean;
  sfxMuted: boolean;
  audioBlocked: boolean;
  progress: number;
  amplitude: number;
  visemeRef: React.MutableRefObject<VisemeType>;
  emphasizeRef: React.MutableRefObject<boolean>;
  amplitudeRef: React.MutableRefObject<number>;
  activeVoiceName: string;
  availableVoices: SpeechSynthesisVoice[];
  unlockSpeechAndAudio: () => void;
  loadAndPlayScene: (req: SceneAudioRequest) => Promise<void>;
  pause: () => void;
  resume: () => void;
  replay: () => void;
  toggleMute: () => void;
  toggleSfxMute: () => void;
  setPlaybackSpeed: (speed: number) => void;
  playKitchenChime: (kind?: 'step_done' | 'verdict_ready' | 'verdict_wait' | 'dish_ready') => void;
  stop: () => void;
}

/**
 * React hook wrapping `audioController.js` with 60fps zero-rerender lip-sync refs
 * and guaranteed cleanup on unmount/step switch.
 */
export function useSceneAudio(): SceneAudioHookState {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [progress, setProgress] = useState(0);
  const [amplitude, setAmplitude] = useState(0);
  const [activeVoiceName, setActiveVoiceName] = useState('Detecting Hindi Voice...');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  const visemeRef = useRef<VisemeType>('rest');
  const emphasizeRef = useRef<boolean>(false);
  const amplitudeRef = useRef<number>(0);
  const lastAmpUpdateRef = useRef<number>(0);
  const lastRequestRef = useRef<SceneAudioRequest | null>(null);

  useEffect(() => {
    const unsub = audioController.subscribeVoices((list: SpeechSynthesisVoice[]) => {
      setAvailableVoices(list);
      if (list[0]) setActiveVoiceName(`${list[0].name} (${list[0].lang})`);
    });
    return () => {
      unsub();
      audioController.stop();
    };
  }, []);

  const resetLiveRefs = useCallback(() => {
    visemeRef.current = 'rest';
    emphasizeRef.current = false;
    amplitudeRef.current = 0;
  }, []);

  const stop = useCallback(() => {
    audioController.stop();
    resetLiveRefs();
    setIsPlaying(false);
    setProgress(0);
    setAmplitude(0);
  }, [resetLiveRefs]);

  const unlockSpeechAndAudio = useCallback(() => {
    audioController.unlock();
    setAudioBlocked(false);
  }, []);

  const handleAmplitudeFrame = useCallback((a: number) => {
    amplitudeRef.current = a;
    // Throttle React state updates for waveform bars while keeping amplitudeRef at full 60fps
    const now = performance.now();
    if (now - lastAmpUpdateRef.current >= 55 || a === 0) {
      lastAmpUpdateRef.current = now;
      setAmplitude(a);
    }
  }, []);

  const loadAndPlayScene = useCallback(async (req: SceneAudioRequest) => {
    lastRequestRef.current = req;
    resetLiveRefs();
    setAudioBlocked(false);

    let resolvedUrl = req.customAudioUrl || '';
    if (!resolvedUrl && req.awsConfig.s3AudioBaseUrl.trim() && req.audioAssetKey) {
      const candidate = resolveAudioAssetUrl(req.audioAssetKey, req.awsConfig.s3AudioBaseUrl);
      const exists = await probeAudioUrlExists(candidate);
      if (exists) resolvedUrl = candidate;
    }

    await audioController.playScene({
      audioUrl: resolvedUrl,
      textDevanagari: req.textDevanagari,
      textHinglish: req.textHinglish,
      fallbackDurationMs: req.fallbackDurationMs,
      preferredVoiceURI: req.awsConfig.preferredBrowserVoiceURI,
      speechRate: req.awsConfig.speechRate || 0.94,
      strictHumanOnly:
        req.awsConfig.voiceMode === 'human_s3_only' &&
        Boolean(resolvedUrl === '' && req.awsConfig.s3AudioBaseUrl.trim()),
      sarvamApiKey:
        req.awsConfig.voiceMode === 'sarvam_bulbul' ? req.awsConfig.sarvamApiKey : '',
      sarvamSpeaker: req.awsConfig.sarvamSpeaker || 'anushka',
      onStart: () => setIsPlaying(true),
      onProgress: (r: number) => setProgress(r),
      onAmplitude: handleAmplitudeFrame,
      onViseme: (v: VisemeType) => {
        visemeRef.current = v;
      },
      onEmphasis: (emp: boolean) => {
        emphasizeRef.current = emp;
      },
      onVoiceLabel: (label: string) => setActiveVoiceName(label),
      onBlocked: (blocked: boolean) => {
        setAudioBlocked(blocked);
        if (blocked) {
          resetLiveRefs();
          setIsPlaying(false);
          setAmplitude(0);
        }
      },
      onEnd: () => {
        resetLiveRefs();
        setIsPlaying(false);
        setAmplitude(0);
        setProgress(1);
        req.onSceneFinished?.();
      },
    });
  }, [handleAmplitudeFrame, resetLiveRefs]);

  const pause = useCallback(() => {
    audioController.pause();
    resetLiveRefs();
    setIsPlaying(false);
    setAmplitude(0);
  }, [resetLiveRefs]);

  const resume = useCallback(() => {
    const resumed = audioController.resume({
      onProgress: (r: number) => setProgress(r),
      onAmplitude: handleAmplitudeFrame,
      onViseme: (v: VisemeType) => {
        visemeRef.current = v;
      },
      onEmphasis: (emp: boolean) => {
        emphasizeRef.current = emp;
      },
      onEnd: () => {
        resetLiveRefs();
        setIsPlaying(false);
        setAmplitude(0);
        setProgress(1);
        lastRequestRef.current?.onSceneFinished?.();
      },
    });
    if (resumed) {
      setIsPlaying(true);
    } else if (lastRequestRef.current) {
      void loadAndPlayScene(lastRequestRef.current);
    }
  }, [handleAmplitudeFrame, loadAndPlayScene, resetLiveRefs]);

  const replay = useCallback(() => {
    if (lastRequestRef.current) {
      audioController.unlock();
      void loadAndPlayScene(lastRequestRef.current);
    }
  }, [loadAndPlayScene]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      audioController.setMuted(next);
      if (next) {
        resetLiveRefs();
        setAmplitude(0);
      } else if (lastRequestRef.current) {
        void loadAndPlayScene(lastRequestRef.current);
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

  const setPlaybackSpeed = useCallback((speed: number) => {
    audioController.setPlaybackSpeed(speed);
  }, []);

  const playKitchenChime = useCallback(
    (kind: 'step_done' | 'verdict_ready' | 'verdict_wait' | 'dish_ready' = 'step_done') => {
      audioController.playKitchenChime(kind);
    },
    []
  );

  return {
    isPlaying,
    isMuted,
    sfxMuted,
    audioBlocked,
    progress,
    amplitude,
    visemeRef,
    emphasizeRef,
    amplitudeRef,
    activeVoiceName,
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
