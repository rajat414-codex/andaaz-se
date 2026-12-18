import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const DEFAULT_POSES = {
  idle: '/host/host-idle.png',
  talkOpen: '/host/host-talk-open.png',
  talkClosed: '/host/host-talk-closed.png',
  pointLeft: '/host/host-point-left.png',
  pointRight: '/host/host-point-right.png',
  cook: '/host/host-cook.png',
};

const POSE_KEYS = ['idle', 'talkOpen', 'talkClosed', 'pointLeft', 'pointRight', 'cook'];
const GESTURE_COOLDOWN_MS = 3000;
const MOUTH_MIN_HOLD_MS = 120;
const LPF_ALPHA = 0.2;

/**
 * Calm, Glitch-Free Hand-Drawn Illustrated Cooking Host (`public/host/*.png`).
 * - Preloads and decodes (`img.decode()`) every cutout before displaying (zero flash).
 * - Strictly decouples full-body hand gestures (min 3.0s cooldown) from mouth lip-sync.
 * - Single delta-clamped requestAnimationFrame loop (max 50ms) with low-pass amplitude
 *   smoothing (alpha = 0.2) and 120ms minimum mouth hold.
 * - GPU-composited 300ms opacity cross-fades; zero unmounting or spastic pose jumping.
 */
export function HostCharacter({
  scenePhase,
  isPlaying,
  isMuted,
  gestureMode = 'auto', // 'auto' | 'point_left' | 'point_right' | 'cook'
  dimForAction = false,
  amplitudeRef,
  visemeRef,
  customPoseUrls = {},
  onUploadClick,
}) {
  const prefersReducedMotion = useReducedMotion();
  const [loadedMap, setLoadedMap] = useState({});
  const [displayPose, setDisplayPose] = useState('idle');

  const gestureRef = useRef('idle');
  const lastGestureSwitchRef = useRef(0);
  const lastSceneRef = useRef(scenePhase);
  const smoothAmpRef = useRef(0);
  const mouthOpenRef = useRef(false);
  const lastMouthToggleRef = useRef(0);
  const displayPoseRef = useRef('idle');

  const resolvedUrls = {
    idle: customPoseUrls.idle || DEFAULT_POSES.idle,
    talkOpen: customPoseUrls.talkOpen || DEFAULT_POSES.talkOpen,
    talkClosed: customPoseUrls.talkClosed || DEFAULT_POSES.talkClosed,
    pointLeft: customPoseUrls.pointLeft || DEFAULT_POSES.pointLeft,
    pointRight: customPoseUrls.pointRight || DEFAULT_POSES.pointRight,
    cook: customPoseUrls.cook || DEFAULT_POSES.cook,
  };

  // Preload & decode all pose cutouts once so opacity cross-fades never flash white/blank
  useEffect(() => {
    let active = true;
    POSE_KEYS.forEach((key) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = resolvedUrls[key];
      const markReady = () => {
        if (active) setLoadedMap((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
      };
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(markReady)
          .catch(() => {
            if (img.complete && img.naturalWidth > 0) markReady();
            else if (active) setLoadedMap((prev) => ({ ...prev, [key]: false }));
          });
      } else {
        img.onload = markReady;
        img.onerror = () => {
          if (active) setLoadedMap((prev) => ({ ...prev, [key]: false }));
        };
      }
    });
    return () => {
      active = false;
    };
  }, [
    resolvedUrls.idle,
    resolvedUrls.talkOpen,
    resolvedUrls.talkClosed,
    resolvedUrls.pointLeft,
    resolvedUrls.pointRight,
    resolvedUrls.cook,
  ]);

  // ONE single delta-clamped requestAnimationFrame loop driving calm gestures + smoothed lip-sync
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const pickAvailable = (key) => {
      if (loadedMap[key]) return key;
      if (key === 'talkOpen' && loadedMap.talkClosed) return 'talkClosed';
      if (key === 'talkClosed' && loadedMap.idle) return 'idle';
      if (key === 'cook' && loadedMap.idle) return 'idle';
      if (key === 'pointLeft' && loadedMap.idle) return 'idle';
      if (key === 'pointRight' && loadedMap.idle) return 'idle';
      if (loadedMap.idle) return 'idle';
      return POSE_KEYS.find((k) => loadedMap[k]) || 'idle';
    };

    const tick = (now) => {
      const dt = Math.min(50, Math.max(4, now - lastTime));
      lastTime = now;

      // Scene transition resets cooldown once so Scene 1 -> Scene 2 shifts calmly immediately
      const sceneChanged = scenePhase !== lastSceneRef.current;
      if (sceneChanged) {
        lastSceneRef.current = scenePhase;
        lastGestureSwitchRef.current = 0;
      }

      // Low-pass filter (alpha = 0.2) on incoming RMS amplitude
      const rawAmp = isPlaying && !isMuted ? amplitudeRef?.current || 0 : 0;
      const dtScale = Math.min(2, dt / 16.67);
      const alpha = 1 - Math.pow(1 - LPF_ALPHA, dtScale);
      smoothAmpRef.current += (rawAmp - smoothAmpRef.current) * alpha;
      const smoothAmp = smoothAmpRef.current;

      const viseme = isPlaying && !isMuted ? visemeRef?.current || 'rest' : 'rest';
      const isSpeaking = isPlaying && !isMuted && smoothAmp > 0.08;

      // Desired high-level hand gesture (NEVER tied to syllables!)
      let desiredGesture = 'idle';
      if (scenePhase === 'scene2_cooking') {
        desiredGesture = gestureMode === 'point_right' ? 'pointRight' : 'cook';
      } else if (gestureMode === 'point_left') {
        desiredGesture = 'pointLeft';
      } else if (gestureMode === 'point_right') {
        desiredGesture = 'pointRight';
      } else if (scenePhase === 'scene1_intro') {
        desiredGesture = isPlaying && !isMuted ? 'talk' : 'idle';
      }

      // Enforce strict 3.0-second gesture cooldown before changing hand gesture
      if (desiredGesture !== gestureRef.current) {
        const elapsed = now - lastGestureSwitchRef.current;
        const allowImmediate =
          sceneChanged ||
          (!isPlaying && desiredGesture === 'idle') ||
          elapsed >= GESTURE_COOLDOWN_MS;
        if (allowImmediate) {
          gestureRef.current = desiredGesture;
          lastGestureSwitchRef.current = now;
        }
      }

      // Decoupled lip-sync alternation: ONLY switches talkOpen <-> talkClosed inside 'talk' gesture!
      let targetFrame = gestureRef.current;
      if (gestureRef.current === 'talk') {
        const wantsOpen =
          isSpeaking &&
          (viseme === 'open_ah' ||
            viseme === 'wide_ee' ||
            viseme === 'round_oo' ||
            smoothAmp > 0.22);

        if (!isSpeaking) {
          mouthOpenRef.current = false;
        } else if (
          wantsOpen !== mouthOpenRef.current &&
          now - lastMouthToggleRef.current >= MOUTH_MIN_HOLD_MS
        ) {
          mouthOpenRef.current = wantsOpen;
          lastMouthToggleRef.current = now;
        }
        targetFrame = mouthOpenRef.current ? 'talkOpen' : 'talkClosed';
      } else {
        mouthOpenRef.current = false;
      }

      const nextFrame = pickAvailable(targetFrame);
      if (nextFrame !== displayPoseRef.current) {
        displayPoseRef.current = nextFrame;
        setDisplayPose(nextFrame);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [amplitudeRef, gestureMode, isMuted, isPlaying, loadedMap, scenePhase, visemeRef]);

  const anyLoaded = POSE_KEYS.some((k) => loadedMap[k]);
  const isCook = displayPose === 'cook';

  return (
    <div className="pointer-events-none relative flex h-full w-full items-end justify-center select-none">
      {/* Subtle warm-dark vignette behind torso so pastel kurta & ink lines pop over food photos */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[94%] w-full"
        style={{
          background:
            'radial-gradient(ellipse 48% 60% at 50% 60%, rgba(22, 12, 8, 0.56) 0%, rgba(22, 12, 8, 0.22) 56%, transparent 100%)',
        }}
      />

      {anyLoaded ? (
        <motion.div
          animate={{
            scale: dimForAction ? 0.92 : 1,
            opacity: dimForAction ? 0.88 : 1,
            scaleY: prefersReducedMotion ? 1 : [1, 1.01, 1],
            x: prefersReducedMotion ? 0 : isCook ? [-2.5, 2.5, -2.5] : [-1.5, 1.5, -1.5],
            rotate: prefersReducedMotion ? 0 : isCook ? [-1.1, 1.1, -1.1] : [-0.6, 0.6, -0.6],
          }}
          transition={{
            scale: { type: 'spring', stiffness: 135, damping: 30 },
            opacity: { duration: 0.35, ease: 'easeOut' },
            scaleY: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
            x: { duration: isCook ? 3.8 : 5.2, repeat: Infinity, ease: 'easeInOut' },
            rotate: { duration: isCook ? 3.8 : 5.2, repeat: Infinity, ease: 'easeInOut' },
          }}
          className="relative aspect-square h-[98%] max-h-[420px] origin-bottom"
          style={{
            willChange: 'transform, opacity',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, black 80%, rgba(0,0,0,0.42) 94%, transparent 100%)',
            maskImage:
              'linear-gradient(to bottom, black 0%, black 80%, rgba(0,0,0,0.42) 94%, transparent 100%)',
            filter: 'drop-shadow(0 12px 24px rgba(12, 7, 5, 0.44))',
          }}
        >
          {POSE_KEYS.map((key) =>
            loadedMap[key] ? (
              <img
                key={key}
                src={resolvedUrls[key]}
                alt={`Andaaz Se host ${key}`}
                draggable={false}
                decoding="async"
                style={{ willChange: 'opacity' }}
                className={`absolute inset-0 h-full w-full object-contain object-bottom transition-opacity duration-300 ease-out ${
                  displayPose === key ? 'opacity-100' : 'opacity-0'
                }`}
              />
            ) : null
          )}
        </motion.div>
      ) : (
        <button
          type="button"
          onClick={onUploadClick}
          className="pointer-events-auto mb-6 rounded-full border border-[#FAD89B]/45 bg-[#1B110C]/68 px-3.5 py-1.5 text-[11px] font-semibold text-[#FCE0A6] backdrop-blur-xs transition hover:bg-[#C8552E] hover:text-white"
        >
          Upload Host Poses (`public/host/*.png`)
        </button>
      )}
    </div>
  );
}
