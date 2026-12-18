import React, { useEffect, useRef, useState } from 'react';

interface PresenterPiPProps {
  isPlaying: boolean;
  isMuted: boolean;
  amplitudeRef: React.MutableRefObject<number>;
  label?: string;
}

/**
 * Compact circular Host Presenter PiP (zero fake/AI cartoon face or SVG body!).
 * - Primary Mode: Drop real recorded Indian home-cook clips at
 *   `public/video/host-idle.mp4` and `public/video/host-talk.mp4` and they activate automatically.
 * - Default Fallback: Editorial minimalist kitchen monogram (`अ`) with an audio-reactive
 *   concentric speaking ring pulsing fluidly in sync with the Hindi narration.
 */
export const PresenterPiP: React.FC<PresenterPiPProps> = ({
  isPlaying,
  isMuted,
  amplitudeRef,
  label = 'Host',
}) => {
  const [hasHostVideo, setHasHostVideo] = useState(false);
  const outerRingRef = useRef<HTMLDivElement | null>(null);
  const midRingRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Safely check whether drop-in real MP4 host videos actually exist (guards against Vite SPA HTML fallback)
  useEffect(() => {
    let active = true;
    const probe = async () => {
      try {
        const res = await fetch('/video/host-talk.mp4', { method: 'HEAD' });
        const ct = res.headers.get('content-type') || '';
        if (active && res.ok && ct.startsWith('video/')) {
          setHasHostVideo(true);
        }
      } catch {
        // Silently stay on minimalist editorial monogram emblem
      }
    };
    void probe();
    return () => {
      active = false;
    };
  }, []);

  // Sync optional drop-in video play/pause with speech state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !hasHostVideo) return;
    if (isPlaying) {
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [hasHostVideo, isPlaying]);

  // Smooth 60fps zero-rerender audio-reactive speaking ring driver
  useEffect(() => {
    let rafId = 0;
    let smoothAmp = 0;

    const tick = () => {
      const target = isPlaying && !isMuted ? amplitudeRef.current : 0;
      smoothAmp += (target - smoothAmp) * 0.22;

      if (outerRingRef.current) {
        const scale = 1 + smoothAmp * 0.42;
        outerRingRef.current.style.transform = `scale(${scale.toFixed(3)})`;
        outerRingRef.current.style.opacity = `${(0.18 + smoothAmp * 0.58).toFixed(3)}`;
      }
      if (midRingRef.current) {
        const scale = 1 + smoothAmp * 0.22;
        midRingRef.current.style.transform = `scale(${scale.toFixed(3)})`;
        midRingRef.current.style.opacity = `${(0.28 + smoothAmp * 0.62).toFixed(3)}`;
      }

      const multipliers = [0.62, 1.0, 0.78, 0.92, 0.55];
      barRefs.current.forEach((bar, i) => {
        if (!bar) return;
        const t = performance.now() / 160;
        const flutter = smoothAmp > 0.03 ? 0.78 + 0.22 * Math.sin(t + i * 1.4) : 0;
        const h = Math.max(22, Math.min(100, 22 + smoothAmp * 78 * multipliers[i] * flutter));
        bar.style.height = `${h.toFixed(0)}%`;
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [amplitudeRef, isMuted, isPlaying]);

  return (
    <div className="pointer-events-none flex flex-col items-center gap-1.5 select-none">
      <div className="relative flex h-20 w-20 items-center justify-center sm:h-22 sm:w-22">
        {/* Dual audio-reactive speaking rings */}
        <div
          ref={outerRingRef}
          className="absolute inset-0 rounded-full border border-[#E3A02E]/75 transition-none"
          style={{ opacity: 0.2 }}
        />
        <div
          ref={midRingRef}
          className="absolute inset-1.5 rounded-full border-2 border-[#C8552E]/85 transition-none"
          style={{ opacity: 0.3 }}
        />

        {/* Circular Medallion: Real MP4 Video Host OR Minimalist Kitchen Monogram */}
        <div className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#FAD89B]/80 bg-[radial-gradient(circle_at_32%_28%,#C8552E_0%,#7A2E1A_55%,#2B1812_100%)] shadow-[0_10px_28px_-6px_rgba(12,6,4,0.72)] sm:h-17 sm:w-17">
          {hasHostVideo ? (
            <video
              ref={videoRef}
              src={isPlaying ? '/video/host-talk.mp4' : '/video/host-idle.mp4'}
              muted
              loop
              playsInline
              onError={() => setHasHostVideo(false)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center">
              <span className="font-hindi text-2xl font-bold leading-none text-[#FFF8EE] drop-shadow-sm">
                अ
              </span>
              <div className="mt-1 flex h-2.5 items-end justify-center gap-[2px]">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <span
                    key={idx}
                    ref={(el) => {
                      barRefs.current[idx] = el;
                    }}
                    className="w-[2px] rounded-full bg-[#FAD89B]"
                    style={{ height: '24%' }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <span className="rounded-full bg-[#190F0B]/68 px-2.5 py-0.5 text-[9.5px] font-semibold tracking-wider text-[#FCE0A6] uppercase backdrop-blur-xs">
        {label}
      </span>
    </div>
  );
};
