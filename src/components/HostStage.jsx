import React, { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';

const DEFAULT_POSES = {
  idle: '/host/host-idle.png',
  talkOpen: '/host/host-talk-open.png',
  talkClosed: '/host/host-talk-closed.png',
  pointLeft: '/host/host-point-left.png',
  pointRight: '/host/host-point-right.png',
  cook: '/host/host-cook.png',
};

const POSE_KEYS = ['idle', 'talkOpen', 'talkClosed', 'pointLeft', 'pointRight', 'cook'];
const MOUTH_MIN_HOLD_MS = 105;
const LPF_ALPHA = 0.24;

/**
 * Alive Multi-Layer Host Stage (`src/components/HostStage.jsx`).
 * - Zero 404 HEAD probes on mount: uses the 6 verified PNG cutouts in `public/host/`
 *   unless the user uploads custom `.webm`/`.mp4` loops.
 * - Driven straight by `activeCue.gesture` (`'idle' | 'talk' | 'point-left' | 'point-right' | 'cook'`)
 *   so hand gestures, subtitles, highlighted ingredient rows, and sound NEVER drift out of sync!
 */
/**
 * @param {{
 *   scenePhase?: string;
 *   isPlaying?: boolean;
 *   isMuted?: boolean;
 *   playbackSpeed?: number;
 *   explicitGesture?: 'idle' | 'talk' | 'point-left' | 'point-right' | 'cook' | null;
 *   gestureMode?: string;
 *   dimForAction?: boolean;
 *   amplitudeRef?: any;
 *   visemeRef?: any;
 *   emphasizeRef?: any;
 *   customPoseUrls?: Record<string, string>;
 *   customVideoUrls?: Record<string, string>;
 *   onStateChange?: (state: string) => void;
 *   onUploadClick?: () => void;
 * }} props
 */
export function HostStage({
  scenePhase = 'scene1_intro', // 'scene1_intro' | 'scene2_cooking'
  isPlaying = false,
  isMuted = false,
  playbackSpeed = 1,
  explicitGesture = null, // 'idle' | 'talk' | 'point-left' | 'point-right' | 'cook' | null
  gestureMode = 'auto',
  dimForAction = false,
  amplitudeRef,
  visemeRef,
  emphasizeRef,
  customPoseUrls = {},
  customVideoUrls = {},
  onStateChange,
  onUploadClick,
}) {
  const [loadedMap, setLoadedMap] = useState({});
  const [videoReady, setVideoReady] = useState(null); // 'idle' | 'talk' | 'cook' | null
  const [displayPose, setDisplayPose] = useState('idle');

  const anchorRef = useRef(null);
  const videoRef = useRef(null);

  const motionRef = useRef({
    gesture: 'idle',
    lastGestureSwitch: 0,
    lastScene: scenePhase,
    smoothAmp: 0,
    mouthOpen: false,
    lastMouthToggle: 0,
    phaseSec: 0,
    nodEnv: 0,
    leanX: 0,
    leanRot: 0,
    displayPose: 'idle',
    lastStateReport: '',
  });

  const resolvedPoses = {
    idle: customPoseUrls.idle || DEFAULT_POSES.idle,
    talkOpen: customPoseUrls.talkOpen || DEFAULT_POSES.talkOpen,
    talkClosed: customPoseUrls.talkClosed || DEFAULT_POSES.talkClosed,
    pointLeft: customPoseUrls.pointLeft || DEFAULT_POSES.pointLeft,
    pointRight: customPoseUrls.pointRight || DEFAULT_POSES.pointRight,
    cook: customPoseUrls.cook || DEFAULT_POSES.cook,
  };

  // Only mount video loops if user explicitly uploaded one (avoids 404 console spam on /host/*.webm!)
  useEffect(() => {
    const customUrl =
      customVideoUrls.talk || customVideoUrls.idle || customVideoUrls.cook || '';
    if (customUrl) {
      const key = customVideoUrls.talk ? 'talk' : customVideoUrls.cook ? 'cook' : 'idle';
      setVideoReady({ key, url: customUrl });
    } else {
      setVideoReady(null);
    }
  }, [customVideoUrls.cook, customVideoUrls.idle, customVideoUrls.talk]);

  // Preload & decode every PNG cutout once so cross-fades never flash
  useEffect(() => {
    let active = true;
    POSE_KEYS.forEach((key) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = resolvedPoses[key];
      const markOk = () => {
        if (active) setLoadedMap((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
      };
      const markFail = () => {
        if (active) setLoadedMap((prev) => ({ ...prev, [key]: false }));
      };
      if (typeof img.decode === 'function') {
        img.decode().then(markOk).catch(() => {
          if (img.complete && img.naturalWidth > 0) markOk();
          else markFail();
        });
      } else {
        img.onload = markOk;
        img.onerror = markFail;
      }
    });
    return () => {
      active = false;
    };
  }, [
    resolvedPoses.cook,
    resolvedPoses.idle,
    resolvedPoses.pointLeft,
    resolvedPoses.pointRight,
    resolvedPoses.talkClosed,
    resolvedPoses.talkOpen,
  ]);

  // Sync optional video playbackRate & play/pause
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = Math.max(0.5, Math.min(2, playbackSpeed || 1));
    if (isPlaying) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, playbackSpeed, videoReady]);

  // ONE delta-clamped requestAnimationFrame loop driving continuous alive motion via GPU transform
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const pickAvailable = (key) => {
      if (loadedMap[key]) return key;
      if (key === 'talkOpen' && loadedMap.talkClosed) return 'talkClosed';
      if (key === 'talkClosed' && loadedMap.idle) return 'idle';
      if (loadedMap.idle) return 'idle';
      return POSE_KEYS.find((k) => loadedMap[k]) || 'idle';
    };

    const tick = (now) => {
      const dtMs = Math.min(50, Math.max(4, now - lastNow));
      lastNow = now;
      const dtSec = dtMs / 1000;
      const st = motionRef.current;

      // Reset gesture cooldown once on clean scene shift
      const sceneChanged = scenePhase !== st.lastScene;
      if (sceneChanged) {
        st.lastScene = scenePhase;
        st.lastGestureSwitch = 0;
      }

      // Low-pass filtered speech energy
      const rawAmp = isPlaying && !isMuted ? amplitudeRef?.current || 0 : 0;
      const dtScale = Math.min(2, dtMs / 16.67);
      const alpha = 1 - Math.pow(1 - LPF_ALPHA, dtScale);
      st.smoothAmp += (rawAmp - st.smoothAmp) * alpha;
      const amp = st.smoothAmp;
      const isSpeaking = isPlaying && !isMuted && amp > 0.06;
      const viseme = isPlaying && !isMuted ? visemeRef?.current || 'rest' : 'rest';
      const emphasize = isPlaying && !isMuted ? Boolean(emphasizeRef?.current) : false;

      // CueSegment explicitGesture drives the pose IMMEDIATELY (zero stale lag!)
      let desired = 'idle';
      if (!isPlaying) {
        desired = explicitGesture === 'cook' ? 'cook' : 'idle';
      } else if (explicitGesture) {
        desired = explicitGesture;
      } else if (scenePhase === 'scene2_cooking') {
        desired = gestureMode === 'point_right' ? 'point-right' : 'cook';
      } else if (gestureMode === 'point_left') {
        desired = 'point-left';
      } else if (gestureMode === 'point_right') {
        desired = 'point-right';
      } else if (isPlaying && !isMuted) {
        desired = 'talk';
      }

      if (desired !== st.gesture) {
        st.gesture = desired;
        st.lastGestureSwitch = now;
      }

      // Report clean active state upward for Sync Monitor
      if (st.gesture !== st.lastStateReport) {
        st.lastStateReport = st.gesture;
        onStateChange?.(st.gesture);
      }

      // Map gesture -> pose frame with decoupled lip-sync (105ms min hold)
      let targetFrame = 'idle';
      if (st.gesture === 'talk') {
        const wantsOpen =
          isSpeaking &&
          (viseme === 'open_ah' || viseme === 'wide_ee' || viseme === 'round_oo' || amp > 0.18);
        if (!isSpeaking) {
          st.mouthOpen = false;
        } else if (wantsOpen !== st.mouthOpen && now - st.lastMouthToggle >= MOUTH_MIN_HOLD_MS) {
          st.mouthOpen = wantsOpen;
          st.lastMouthToggle = now;
        }
        targetFrame = st.mouthOpen ? 'talkOpen' : 'talkClosed';
      } else {
        st.mouthOpen = false;
        if (st.gesture === 'point-left') targetFrame = 'pointLeft';
        else if (st.gesture === 'point-right') targetFrame = 'pointRight';
        else if (st.gesture === 'cook') targetFrame = 'cook';
        else targetFrame = 'idle';
      }

      const nextFrame = pickAvailable(targetFrame);
      if (nextFrame !== st.displayPose) {
        st.displayPose = nextFrame;
        setDisplayPose(nextFrame);
      }

      // Continuous alive multi-layer GPU transform (frozen immediately on Pause!)
      if (!reduceMotion && anchorRef.current) {
        if (isPlaying) {
          st.phaseSec += dtSec * Math.max(0.75, Math.min(1.4, playbackSpeed || 1));
        }

        // Smooth head/gaze target leans + subtle optical depth parallax toward focus lane
        const targetLeanX =
          st.gesture === 'point-left' ? -10 : st.gesture === 'point-right' ? 10 : 0;
        const targetLeanRot =
          st.gesture === 'point-left' ? -1.8 : st.gesture === 'point-right' ? 1.8 : 0;
        st.leanX += (targetLeanX - st.leanX) * Math.min(1, dtSec * 4.5);
        st.leanRot += (targetLeanRot - st.leanRot) * Math.min(1, dtSec * 4.5);

        // Affirmative measurement nod envelope
        const nodTarget = emphasize ? 1 : 0;
        st.nodEnv += (nodTarget - st.nodEnv) * Math.min(1, dtSec * 8);
        const nodY = Math.sin(st.phaseSec * 11) * 3.2 * st.nodEnv;

        // Breathing (3.6s sine -> scaleY 1.0 .. 1.016)
        const breath = 0.5 - 0.5 * Math.cos((st.phaseSec / 3.6) * Math.PI * 2);
        const scaleY = 1 + breath * 0.016;

        // Natural weight sway (±5px, ±0.8deg when speaking or cooking)
        const swayGain = st.gesture === 'cook' ? 1.15 : isSpeaking ? 1 : 0.3;
        const swayX = Math.sin(st.phaseSec * 1.45) * 5 * swayGain;
        const swayRot = Math.cos(st.phaseSec * 1.2) * 0.8 * swayGain;

        const baseScale = dimForAction ? 0.94 : 1;
        const tx = st.leanX + swayX;
        const ty = nodY;
        const rot = st.leanRot + swayRot;

        anchorRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${baseScale.toFixed(3)}, ${(baseScale * scaleY).toFixed(4)})`;
        anchorRef.current.style.opacity = dimForAction ? '0.88' : '1';
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    amplitudeRef,
    dimForAction,
    emphasizeRef,
    explicitGesture,
    gestureMode,
    isMuted,
    isPlaying,
    loadedMap,
    onStateChange,
    playbackSpeed,
    scenePhase,
    visemeRef,
  ]);

  const anyPngLoaded = POSE_KEYS.some((k) => loadedMap[k]);

  return (
    <div className="pointer-events-none relative flex h-full w-full items-end justify-center select-none">
      {/* Subtle warm radial key-light halo behind host silhouette */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[96%] w-full"
        style={{
          background:
            'radial-gradient(ellipse 52% 62% at 50% 58%, rgba(255,224,182,0.16) 0%, rgba(20,12,8,0.34) 52%, transparent 100%)',
        }}
      />

      {videoReady ? (
        <div
          ref={anchorRef}
          className="relative aspect-square h-[98%] max-h-[430px] origin-bottom transition-opacity duration-300"
          style={{
            willChange: 'transform, opacity',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, black 80%, rgba(0,0,0,0.4) 94%, transparent 100%)',
            maskImage:
              'linear-gradient(to bottom, black 0%, black 80%, rgba(0,0,0,0.4) 94%, transparent 100%)',
          }}
        >
          <video
            ref={videoRef}
            src={videoReady.url}
            muted
            loop
            playsInline
            className="h-full w-full object-contain object-bottom"
          />
        </div>
      ) : anyPngLoaded ? (
        <div
          ref={anchorRef}
          className="relative aspect-square h-[98%] max-h-[430px] origin-bottom transition-opacity duration-300"
          style={{
            willChange: 'transform, opacity',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, black 80%, rgba(0,0,0,0.42) 94%, transparent 100%)',
            maskImage:
              'linear-gradient(to bottom, black 0%, black 80%, rgba(0,0,0,0.42) 94%, transparent 100%)',
            filter: 'drop-shadow(0 14px 28px rgba(12, 7, 5, 0.48))',
          }}
        >
          {POSE_KEYS.map((key) =>
            loadedMap[key] ? (
              <img
                key={key}
                src={resolvedPoses[key]}
                alt={`AndaaZ Se host ${key}`}
                draggable={false}
                decoding="async"
                style={{ willChange: 'opacity', transitionDuration: '220ms' }}
                className={`absolute inset-0 h-full w-full object-contain object-bottom transition-opacity ease-out ${
                  displayPose === key ? 'opacity-100' : 'opacity-0'
                }`}
              />
            ) : null
          )}
        </div>
      ) : (
        /* Editorial silhouetted Host Studio Frame fallback (zero cartoon SVG!) */
        <div className="pointer-events-auto mb-8 flex w-[210px] flex-col items-center justify-center rounded-2xl border border-[#E3A02E]/35 bg-[#1B120D]/68 px-5 py-7 text-center backdrop-blur-sm">
          <p className="text-[10px] font-bold tracking-[0.16em] text-[#E3A02E] uppercase">
            Host Studio Frame
          </p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#EADFD5]">
            Drop your transparent host video or cutout PNGs (`public/host/`).
          </p>
          <button
            type="button"
            onClick={onUploadClick}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#C65D3B] px-3.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#AE4B2C]"
          >
            <Upload className="h-3 w-3" />
            <span>Upload Host Media</span>
          </button>
        </div>
      )}
    </div>
  );
}
