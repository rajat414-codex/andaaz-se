/**
 * Unified Editorial Motion System (`src/styles/motionTokens.js`).
 * Inspired by Apple / Linear / Framer / Arc fluid physics — zero linear feel,
 * zero cheap rubbery bounces, strictly GPU-composited properties.
 */

/** @type {[number, number, number, number]} */
export const EASE_EDITORIAL = [0.22, 1, 0.36, 1];

/** @type {{ type: 'spring', stiffness: number, damping: number, mass: number }} */
export const SPRING_FLUID = {
  type: 'spring',
  stiffness: 220,
  damping: 28,
  mass: 0.9,
};

/** @type {{ type: 'spring', stiffness: number, damping: number }} */
export const SPRING_SNAP = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

export const SPRING_CURSOR = {
  stiffness: 320,
  damping: 34,
  mass: 0.4,
};

/** @type {import('framer-motion').Variants} */
export const SCENE_TRANSITION_VARIANTS = {
  enter: (direction = 1) => ({
    opacity: 0,
    x: direction >= 0 ? 18 : -18,
    scale: 1.035,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: {
      duration: 0.42,
      ease: EASE_EDITORIAL,
    },
  },
  exit: (direction = 1) => ({
    opacity: 0,
    x: direction >= 0 ? -14 : 14,
    scale: 1.01,
    transition: {
      duration: 0.28,
      ease: EASE_EDITORIAL,
    },
  }),
};

/** @type {{ type: 'spring', stiffness: number, damping: number, mass: number }} */
export const DRAWER_SPRING = {
  type: 'spring',
  stiffness: 280,
  damping: 32,
  mass: 0.85,
};
