import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { EASE_EDITORIAL, SPRING_SNAP } from '../../styles/motionTokens';

/**
 * Whisper-subtle SVG paper grain overlay (2.2% opacity, zero per-frame CPU cost).
 */
export const EditorialGrain: React.FC<{ className?: string; local?: boolean }> = ({
  className = '',
  local = false,
}) => (
  <svg
    aria-hidden="true"
    className={`pointer-events-none select-none ${
      local ? 'absolute inset-0 h-full w-full' : 'fixed inset-0 z-[5] h-screen w-screen'
    } ${className}`}
    style={{ opacity: 0.024, mixBlendMode: 'multiply' }}
  >
    <filter id={local ? 'andaaz-grain-stage' : 'andaaz-grain-global'}>
      <feTurbulence
        type="fractalNoise"
        baseFrequency="0.82"
        numOctaves="2"
        stitchTiles="stitch"
      />
      <feColorMatrix type="saturate" values="0" />
    </filter>
    <rect
      width="100%"
      height="100%"
      filter={`url(#${local ? 'andaaz-grain-stage' : 'andaaz-grain-global'})`}
    />
  </svg>
);

/**
 * Slow GPU-only drifting warm radial light blobs matched to active dish studio tone.
 * Pure radial gradients + transform translate3d (zero per-frame blur filter loops!).
 */
export const AmbientDepthBlobs: React.FC<{ tone?: 'terracotta' | 'sage' | 'umber' }> = ({
  tone = 'terracotta',
}) => {
  const palette =
    tone === 'sage'
      ? ['rgba(122, 168, 128, 0.20)', 'rgba(216, 177, 91, 0.14)']
      : tone === 'umber'
      ? ['rgba(196, 134, 72, 0.20)', 'rgba(198, 93, 59, 0.13)']
      : ['rgba(198, 93, 59, 0.22)', 'rgba(227, 160, 46, 0.14)'];

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="animate-ambient-a absolute -top-1/4 -left-1/5 h-[90%] w-[70%] rounded-full"
        style={{
          background: `radial-gradient(circle, ${palette[0]} 0%, transparent 66%)`,
          willChange: 'transform',
        }}
      />
      <div
        className="animate-ambient-b absolute -right-1/5 -bottom-1/4 h-[88%] w-[68%] rounded-full"
        style={{
          background: `radial-gradient(circle, ${palette[1]} 0%, transparent 68%)`,
          willChange: 'transform',
        }}
      />
    </div>
  );
};

/**
 * Kinetic baseline mask reveal sliding typography upward out of overflow:hidden.
 */
export const MaskedReveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: 'div' | 'h1' | 'h2' | 'p' | 'span';
}> = ({ children, delay = 0, className = '', as = 'div' }) => {
  const Tag = as;
  return (
    <Tag className={`block overflow-hidden ${className}`}>
      <motion.span
        initial={{ y: '105%', opacity: 0.25 }}
        animate={{ y: '0%', opacity: 1 }}
        transition={{ duration: 0.52, delay, ease: EASE_EDITORIAL }}
        className="block"
        style={{ willChange: 'transform, opacity' }}
      >
        {children}
      </motion.span>
    </Tag>
  );
};

/**
 * Tactile Odometer / Rolling Number Transition (`tabular-nums`).
 * Animates only the digits/characters that actually change vertically.
 */
export const RollingNumber: React.FC<{ value: string | number; className?: string }> = ({
  value,
  className = '',
}) => {
  const chars = String(value).split('');
  return (
    <span className={`inline-flex items-baseline overflow-hidden tabular-nums ${className}`}>
      {chars.map((ch, idx) => (
        <span
          key={`${chars.length}-${idx}`}
          className="relative inline-flex h-[1.18em] items-center justify-center overflow-hidden"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={ch}
              initial={{ y: '85%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              exit={{ y: '-85%', opacity: 0 }}
              transition={SPRING_SNAP}
              className="inline-block whitespace-pre"
              style={{ willChange: 'transform, opacity' }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
};

/**
 * Crisp SVG stroke-draw checkmark micro-celebration (`pathLength: 0 -> 1`).
 */
export const StrokeCheckmark: React.FC<{ className?: string }> = ({
  className = 'h-3.5 w-3.5 text-[#9AD28E]',
}) => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <motion.path
      d="M3 8.5L6.5 12L13 4.5"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0, opacity: 0.4 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
    />
  </svg>
);
