import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { AwsConfigState, StepActionItem } from '../../types/cooking';
import { RealPhotoPiP } from '../media/RealPhotoPiP';

interface DualPovCookingStageProps {
  actionSequence: StepActionItem[];
  stepKey: string;
  isPlaying: boolean;
  awsConfig: AwsConfigState;
  onActiveActionChange?: (active: StepActionItem | null, isForegroundDemo: boolean) => void;
}

interface FrameState {
  seqIndex: number;
  rep: number; // 1-based current repetition
  phase: number; // 0..1 inside active cycle
  totalTime: number;
}

const CYCLE_MS: Record<StepActionItem['action'], number> = {
  scoop_and_pour: 2150,
  liquid_pour: 2300,
  sprinkle: 1900,
  stir: 3000,
};

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function quadBezier(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
}

/**
 * 45° Elevated Hand-POV Cooking Action Engine (locked viewBox 460×220).
 * - Single delta-clamped requestAnimationFrame clock (max 50ms dt, zero competing intervals).
 * - Exact quantity-matched repetitions (e.g., "2 Chhote Chamach Cheeni" = literally 2 scoop arcs).
 * - Joint-anchored wrist, forearm & utensil so hands never detach or float outside the vessel.
 * - Realistic metallic vessels (`saucepan`, `kadhai`, `handi`, `glass`), flame flicker & particle physics.
 */
export const DualPovCookingStage: React.FC<DualPovCookingStageProps> = ({
  actionSequence,
  stepKey,
  isPlaying,
  awsConfig,
  onActiveActionChange,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [frame, setFrame] = useState<FrameState>({
    seqIndex: 0,
    rep: 1,
    phase: 0,
    totalTime: 0,
  });

  const timelineRef = useRef({
    elapsedMs: 0,
    totalSec: 0,
    lastSeqIndex: -1,
  });

  const schedule = useMemo(() => {
    let cursor = 0;
    return actionSequence.map((item, idx) => {
      const cycle = CYCLE_MS[item.action] || 2100;
      const reps = Math.max(1, item.count || 1);
      const isFinalStir = idx === actionSequence.length - 1 && item.action === 'stir';
      const duration = isFinalStir ? 999999 : cycle * reps;
      const entry = { item, idx, start: cursor, end: cursor + duration, cycle, reps, isFinalStir };
      cursor += duration;
      return entry;
    });
  }, [actionSequence]);

  useEffect(() => {
    timelineRef.current = { elapsedMs: 0, totalSec: 0, lastSeqIndex: -1 };
    setFrame({ seqIndex: 0, rep: 1, phase: 0, totalTime: 0 });
  }, [stepKey, actionSequence]);

  // Single delta-clamped requestAnimationFrame loop driving exact cycles & particles
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(50, Math.max(4, now - lastNow));
      lastNow = now;
      const st = timelineRef.current;

      if (isPlaying && !prefersReducedMotion) {
        st.elapsedMs += dtMs;
      }
      st.totalSec += dtMs / 1000;

      const activeEntry =
        schedule.find((s) => st.elapsedMs >= s.start && st.elapsedMs < s.end) ||
        schedule[schedule.length - 1];

      if (activeEntry) {
        const localMs = Math.max(0, st.elapsedMs - activeEntry.start);
        const rawCycle = localMs / activeEntry.cycle;
        const rep = activeEntry.isFinalStir
          ? 1
          : Math.min(activeEntry.reps, Math.floor(rawCycle) + 1);
        const phase = activeEntry.isFinalStir ? rawCycle % 1 : Math.min(0.999, rawCycle % 1);

        if (activeEntry.idx !== st.lastSeqIndex) {
          st.lastSeqIndex = activeEntry.idx;
          onActiveActionChange?.(activeEntry.item, !activeEntry.isFinalStir);
        }

        setFrame({
          seqIndex: activeEntry.idx,
          rep,
          phase,
          totalTime: st.totalSec,
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, onActiveActionChange, prefersReducedMotion, schedule]);

  const current = actionSequence[frame.seqIndex] || actionSequence[0];
  if (!current) return null;

  const vessel = current.vessel || 'kadhai';
  const isGlass = vessel === 'glass';
  const bowlCx = 82;
  const bowlRimY = 152;
  const vesselCx = 278;
  const baseY = 176;
  const vesselRimY =
    vessel === 'saucepan' ? 114 : vessel === 'handi' ? 112 : vessel === 'glass' ? 78 : 122;
  const liquidSurfaceY =
    vessel === 'glass' ? 112 : vessel === 'saucepan' ? 118 : vessel === 'handi' ? 116 : 126;

  // Dynamic liquid fill boost for pour animations
  const pourFillLift =
    current.action === 'liquid_pour' && frame.phase > 0.3
      ? Math.min(10, (frame.phase - 0.3) * 14 + (frame.rep - 1) * 4)
      : 0;

  // Compute exact joint-anchored hand wrist coordinate & tilt angle
  let wristX = 160;
  let wristY = 82;
  let wristAngle = -8; // degrees
  let carryingContent = false;
  let pourStreamAlpha = 0;
  let particleProgress = -1;
  let rippleProgress = -1;

  if (current.action === 'scoop_and_pour') {
    const p = frame.phase;
    if (p < 0.24) {
      const k = easeInOut(p / 0.24);
      wristX = lerp(192, bowlCx + 38, k);
      wristY = lerp(88, bowlRimY - 24, k);
      wristAngle = lerp(-8, -24, k);
    } else if (p < 0.56) {
      const k = easeInOut((p - 0.24) / 0.32);
      wristX = quadBezier(bowlCx + 38, 190, vesselCx + 34, k);
      wristY = quadBezier(bowlRimY - 24, 54, vesselRimY - 38, k);
      wristAngle = lerp(-24, -4, k);
      carryingContent = true;
    } else if (p < 0.84) {
      const k = (p - 0.56) / 0.28;
      wristX = vesselCx + 34;
      wristY = vesselRimY - 38 + Math.sin(k * Math.PI) * 5;
      wristAngle = lerp(-4, 42, easeInOut(Math.min(1, k * 2.2)));
      carryingContent = k < 0.68;
      particleProgress = k;
      if (k > 0.28) rippleProgress = Math.min(1, (k - 0.28) / 0.72);
    } else {
      const k = easeInOut((p - 0.84) / 0.16);
      wristX = lerp(vesselCx + 34, 192, k);
      wristY = lerp(vesselRimY - 38, 88, k);
      wristAngle = lerp(42, -8, k);
    }
  } else if (current.action === 'liquid_pour') {
    const p = frame.phase;
    if (p < 0.22) {
      const k = easeInOut(p / 0.22);
      wristX = lerp(395, vesselCx + 68, k);
      wristY = lerp(102, vesselRimY - 46, k);
      wristAngle = lerp(0, -18, k);
    } else if (p < 0.8) {
      const k = (p - 0.22) / 0.58;
      const tilt = easeInOut(Math.min(1, k * 3.5));
      wristX = vesselCx + 68;
      wristY = vesselRimY - 46;
      wristAngle = lerp(-18, -56, tilt);
      pourStreamAlpha = tilt > 0.45 ? Math.min(0.92, (tilt - 0.45) * 1.9) : 0;
      if (pourStreamAlpha > 0.2) rippleProgress = (frame.totalTime * 1.6) % 1;
    } else {
      const k = easeInOut((p - 0.8) / 0.2);
      wristX = lerp(vesselCx + 68, 395, k);
      wristY = lerp(vesselRimY - 46, 102, k);
      wristAngle = lerp(-56, 0, k);
    }
  } else if (current.action === 'sprinkle') {
    const p = frame.phase;
    wristX = vesselCx + Math.sin(p * Math.PI * 2) * 34 + 34;
    wristY = vesselRimY - 42 + Math.cos(p * Math.PI * 4) * 4;
    wristAngle = 14 + Math.sin(p * Math.PI * 4) * 8;
    particleProgress = p;
    rippleProgress = p;
  } else {
    // Smooth elliptical stir strictly clamped inside vessel rim!
    const angle = frame.phase * Math.PI * 2;
    const tipX = vesselCx + Math.cos(angle) * 28;
    const tipY = liquidSurfaceY - 2 + Math.sin(angle) * 5;
    wristX = tipX + 22;
    wristY = tipY - 56;
    wristAngle = 14 + Math.cos(angle) * 5;
  }

  // Exact rotated world-space origin of utensil tip / pour lip so streams NEVER detach!
  const rad = (wristAngle * Math.PI) / 180;
  const toWorld = (lx: number, ly: number) => ({
    x: wristX + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: wristY + lx * Math.sin(rad) + ly * Math.cos(rad),
  });
  const spoonTipWorld =
    current.utensil === 'bada_chamach'
      ? toWorld(-62, 1)
      : current.utensil === 'katori'
      ? toWorld(-38, 2)
      : toWorld(-51, 1);
  const pourLipWorld =
    current.utensil === 'bottle' ? toWorld(-36, -18) : toWorld(-39, -6);

  const flamePulse = Math.sin(frame.totalTime * 11) * 0.5 + Math.cos(frame.totalTime * 17) * 0.5;
  const activeCountText =
    current.action === 'stir'
      ? current.unitLabel
      : current.action === 'liquid_pour'
      ? `Pour ${frame.rep} / ${current.count} · ${current.ingredient}${
          (current.rawCount || current.count) > 4 ? ` (×${current.rawCount})` : ''
        }`
      : current.action === 'sprinkle'
      ? `Sprinkle ${frame.rep} / ${current.count} · ${current.ingredient}`
      : `Scoop ${frame.rep} / ${current.count} · ${current.ingredient} (${current.unitLabel})${
          (current.rawCount || current.count) > 4 ? ` ×${current.rawCount}` : ''
        }`;

  const showSideBowl = current.action === 'scoop_and_pour' || current.action === 'sprinkle';

  return (
    <div className="pointer-events-none relative h-full w-full select-none">
      {/* Crisp Minimal Unboxed Action Counter Above Vessel Rim */}
      <div className="absolute inset-x-0 top-1 z-20 flex justify-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FAD89B]/45 bg-[#1B100B]/78 px-3 py-0.5 text-[10.5px] font-bold tracking-wide text-[#FCE0A6] shadow-md backdrop-blur-xs">
          <span
            className="h-2 w-2 rounded-full border border-white/40"
            style={{ backgroundColor: current.color }}
          />
          <span>{activeCountText}</span>
        </span>
      </div>

      {/* Tiny Real-Photo Link Badge Beside the Side Ingredient Bowl */}
      {showSideBowl && current.imageKey && (
        <div className="absolute bottom-[36px] left-[4%] z-20">
          <RealPhotoPiP
            imageKey={current.imageKey}
            searchQuery={current.searchQuery}
            alt={current.ingredient}
            awsConfig={awsConfig}
            className="h-10 w-10 rounded-xl ring-1 ring-[#FAD89B]/55"
          />
        </div>
      )}

      <svg
        viewBox="0 0 460 220"
        preserveAspectRatio="xMidYMax meet"
        className="h-full w-full overflow-visible"
        aria-label={`45 degree cooking demonstration: ${activeCountText}`}
      >
        <defs>
          <filter id="dpContactBlur" x="-30%" y="-60%" width="160%" height="220%">
            <feGaussianBlur stdDeviation="3.4" />
          </filter>
          <filter id="dpSteamBlur" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.8" />
          </filter>
          <linearGradient id="dpCounterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E9DBC7" />
            <stop offset="65%" stopColor="#CEB79D" />
            <stop offset="100%" stopColor="#A98F73" />
          </linearGradient>
          <linearGradient id="dpSteelGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#857D74" />
            <stop offset="24%" stopColor="#F2ECE4" />
            <stop offset="56%" stopColor="#B8AFA4" />
            <stop offset="86%" stopColor="#776F66" />
            <stop offset="100%" stopColor="#A9A096" />
          </linearGradient>
          <linearGradient id="dpIronGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#26221F" />
            <stop offset="20%" stopColor="#665E57" />
            <stop offset="62%" stopColor="#292522" />
            <stop offset="100%" stopColor="#1B1816" />
          </linearGradient>
          <linearGradient id="dpHandSkin" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F0BD95" />
            <stop offset="60%" stopColor="#DA9A70" />
            <stop offset="100%" stopColor="#BC7A52" />
          </linearGradient>
          <linearGradient id="dpBurnerBase" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#46403C" />
            <stop offset="100%" stopColor="#1B1715" />
          </linearGradient>
          <linearGradient id="dpLiquidMaskGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.18" />
            <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        {/* Grounded Warm Marble Countertop Slab */}
        <path
          d="M 10 172 L 450 172 L 458 214 L 2 214 Z"
          fill="url(#dpCounterGrad)"
          opacity="0.96"
        />
        <line x1="10" y1="172.5" x2="450" y2="172.5" stroke="#FBF3E7" strokeOpacity="0.8" strokeWidth="1.2" />
        <path
          d="M 60 184 Q 140 178, 220 188 T 390 182"
          fill="none"
          stroke="#8E755B"
          strokeOpacity="0.25"
          strokeWidth="1"
        />

        {/* LEFT SIDE INGREDIENT BOWL (shown for scoop_and_pour / sprinkle) */}
        {showSideBowl && (
          <g id="side-ingredient-bowl">
            <ellipse
              cx={bowlCx}
              cy={baseY + 4}
              rx="38"
              ry="7"
              fill="#1E140E"
              opacity="0.34"
              filter="url(#dpContactBlur)"
            />
            <path
              d={`M ${bowlCx - 34} ${bowlRimY} C ${bowlCx - 32} ${baseY - 2}, ${bowlCx - 16} ${baseY + 2}, ${bowlCx} ${baseY + 2} C ${bowlCx + 16} ${baseY + 2}, ${bowlCx + 32} ${baseY - 2}, ${bowlCx + 34} ${bowlRimY} Z`}
              fill="url(#dpSteelGrad)"
              stroke="#6D645B"
              strokeWidth="1"
            />
            <ellipse cx={bowlCx} cy={bowlRimY} rx="34" ry="8.5" fill="#EBE5DC" stroke="#756C63" strokeWidth="1" />
            {/* Textured mound of active ingredient */}
            <path
              d={`M ${bowlCx - 28} ${bowlRimY + 1} Q ${bowlCx} ${bowlRimY - 11} ${bowlCx + 28} ${bowlRimY + 1} Q ${bowlCx} ${bowlRimY + 7} ${bowlCx - 28} ${bowlRimY + 1} Z`}
              fill={current.color}
              stroke="#241914"
              strokeOpacity="0.16"
              strokeWidth="0.7"
            />
          </g>
        )}

        {/* FOREGROUND GAS BURNER & CONTACT SHADOW (not shown for cold coffee glass) */}
        {!isGlass && (
          <g id="dp-gas-burner">
            <ellipse
              cx={vesselCx}
              cy={baseY + 6}
              rx="78"
              ry="10"
              fill="#18100B"
              opacity="0.4"
              filter="url(#dpContactBlur)"
            />
            <rect
              x={vesselCx - 70}
              y={baseY - 5}
              width="140"
              height="12"
              rx="4"
              fill="url(#dpBurnerBase)"
              stroke="#5A524B"
              strokeWidth="0.8"
            />
            <circle cx={vesselCx + 54} cy={baseY + 1} r="3.4" fill="#D4A353" stroke="#6E4E1F" strokeWidth="0.7" />
            <rect x={vesselCx - 46} y={baseY - 10} width="92" height="5" rx="2" fill="#322D2A" />
            {/* Delicate flickering dual-tone natural gas flame */}
            <g opacity={0.86 + flamePulse * 0.1}>
              {[-28, -16, -4, 8, 20, 30].map((dx, i) => {
                const fh = 5 + (i % 2) * 1.4 + Math.sin(frame.totalTime * 13 + i * 1.7) * 1.1;
                return (
                  <g key={i} transform={`translate(${vesselCx + dx}, ${baseY - 10})`}>
                    <path
                      d={`M -3.4 1 Q -1.8 ${-fh * 0.85}, 0 ${-fh * 1.4} Q 1.8 ${-fh * 0.85}, 3.4 1 Z`}
                      fill="#F39A38"
                    />
                    <path
                      d={`M -2.2 1 Q -0.9 ${-fh * 0.55}, 0 ${-fh * 0.92} Q 0.9 ${-fh * 0.55}, 2.2 1 Z`}
                      fill="#64B5F6"
                    />
                  </g>
                );
              })}
            </g>
          </g>
        )}

        {/* DISH-APPROPRIATE 45° VESSEL */}
        {vessel === 'saucepan' && (
          <g id="vessel-saucepan">
            <rect x={vesselCx + 50} y={120} width="12" height="7" rx="1.5" fill="#CCA358" stroke="#7A5B23" strokeWidth="0.6" />
            <rect x={vesselCx + 60} y={119} width="50" height="9" rx="4" fill="#6F4428" stroke="#472814" strokeWidth="0.8" />
            <path
              d={`M ${vesselCx - 52} ${vesselRimY} L ${vesselCx - 48} ${baseY - 14} Q ${vesselCx} ${baseY - 4} ${vesselCx + 48} ${baseY - 14} L ${vesselCx + 52} ${vesselRimY} Z`}
              fill="url(#dpSteelGrad)"
              stroke="#6C645B"
              strokeWidth="1.1"
            />
            <ellipse cx={vesselCx} cy={vesselRimY} rx="52" ry="12" fill="#EFEAE2" stroke="#7A7269" strokeWidth="1.1" />
            <ellipse cx={vesselCx} cy={liquidSurfaceY - pourFillLift * 0.35} rx="46" ry="9.5" fill="#B57B4C" />
            <ellipse cx={vesselCx} cy={liquidSurfaceY - pourFillLift * 0.35} rx="46" ry="9.5" fill="url(#dpLiquidMaskGrad)" />
          </g>
        )}

        {vessel === 'handi' && (
          <g id="vessel-handi">
            <path
              d={`M ${vesselCx - 48} ${vesselRimY} C ${vesselCx - 64} ${vesselRimY + 26}, ${vesselCx - 56} ${baseY - 8}, ${vesselCx} ${baseY - 6} C ${vesselCx + 56} ${baseY - 8}, ${vesselCx + 64} ${vesselRimY + 26}, ${vesselCx + 48} ${vesselRimY} Z`}
              fill="url(#dpSteelGrad)"
              stroke="#685E54"
              strokeWidth="1.1"
            />
            <ellipse cx={vesselCx} cy={vesselRimY} rx="49" ry="11.5" fill="#F0EBE3" stroke="#766D64" strokeWidth="1.1" />
            <ellipse cx={vesselCx} cy={liquidSurfaceY - pourFillLift * 0.3} rx="43" ry="8.5" fill="#E0AE42" />
            {[-20, -4, 14, 24].map((ox, i) => (
              <circle
                key={i}
                cx={vesselCx + ox}
                cy={liquidSurfaceY + (i % 2) * 2.5}
                r={(1.8 + Math.abs(Math.sin(frame.totalTime * 3 + i)) * 1.4).toFixed(1)}
                fill="#FFF4D2"
                opacity="0.7"
              />
            ))}
          </g>
        )}

        {vessel === 'kadhai' && (
          <g id="vessel-kadhai">
            <path
              d={`M ${vesselCx - 58} 124 Q ${vesselCx - 80} 124 ${vesselCx - 64} 142`}
              fill="none"
              stroke="#24201D"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d={`M ${vesselCx + 58} 124 Q ${vesselCx + 80} 124 ${vesselCx + 64} 142`}
              fill="none"
              stroke="#24201D"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d={`M ${vesselCx - 62} ${vesselRimY} C ${vesselCx - 62} ${baseY - 10}, ${vesselCx - 34} ${baseY - 6}, ${vesselCx} ${baseY - 6} C ${vesselCx + 34} ${baseY - 6}, ${vesselCx + 62} ${baseY - 10}, ${vesselCx + 62} ${vesselRimY} Z`}
              fill="url(#dpIronGrad)"
              stroke="#1A1715"
              strokeWidth="1.2"
            />
            <ellipse cx={vesselCx} cy={vesselRimY} rx="62" ry="13.5" fill="#4A423D" stroke="#1E1A18" strokeWidth="1.2" />
            <ellipse cx={vesselCx} cy={liquidSurfaceY - pourFillLift * 0.2} rx="55" ry="10.2" fill={current.action === 'stir' ? current.color : '#C9542C'} />
            {[-28, -14, 0, 14, 28, -6, 10].map((ox, i) => (
              <path
                key={i}
                d={`M ${vesselCx + ox - 5} ${liquidSurfaceY - 1 + (i % 3) * 2.5} q 5 -2.5 10 1`}
                fill="none"
                stroke="#F9C97C"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.72"
              />
            ))}
          </g>
        )}

        {vessel === 'glass' && (
          <g id="vessel-glass">
            <ellipse
              cx={vesselCx}
              cy={baseY + 4}
              rx="42"
              ry="7.5"
              fill="#1E140E"
              opacity="0.34"
              filter="url(#dpContactBlur)"
            />
            <ellipse cx={vesselCx} cy={baseY} rx="34" ry="5.5" fill="#9A683F" stroke="#6B4527" strokeWidth="0.9" />
            <path
              d={`M ${vesselCx - 28} ${vesselRimY} L ${vesselCx - 22} ${baseY - 4} Q ${vesselCx} ${baseY + 2} ${vesselCx + 22} ${baseY - 4} L ${vesselCx + 28} ${vesselRimY} Z`}
              fill="#FFFDF8"
              fillOpacity="0.28"
              stroke="#E8DDD0"
              strokeWidth="1.3"
            />
            <path
              d={`M ${vesselCx - 25} ${liquidSurfaceY - pourFillLift} L ${vesselCx - 20} ${baseY - 5} Q ${vesselCx} ${baseY} ${vesselCx + 20} ${baseY - 5} L ${vesselCx + 25} ${liquidSurfaceY - pourFillLift} Z`}
              fill="#B98456"
            />
            <path
              d={`M ${vesselCx - 26} ${liquidSurfaceY - pourFillLift + 2} Q ${vesselCx} ${liquidSurfaceY - pourFillLift - 16} ${vesselCx + 26} ${liquidSurfaceY - pourFillLift + 2} Q ${vesselCx} ${liquidSurfaceY - pourFillLift + 8} ${vesselCx - 26} ${liquidSurfaceY - pourFillLift + 2} Z`}
              fill="#F5E6D1"
            />
            <ellipse cx={vesselCx} cy={vesselRimY} rx="28" ry="5" fill="none" stroke="#F4ECE2" strokeWidth="1.4" />
          </g>
        )}

        {/* RISING SOFT STEAM WISPS ON HOT VESSELS */}
        {!isGlass && (
          <g filter="url(#dpSteamBlur)" opacity="0.48">
            {[0, 1, 2].map((i) => {
              const phase = (frame.totalTime * 0.45 + i * 0.34) % 1;
              const sy = vesselRimY - 6 - phase * 48;
              const sx = vesselCx + (i - 1) * 18 + Math.sin(frame.totalTime * 1.8 + i * 1.5) * 6;
              return (
                <path
                  key={i}
                  d={`M ${sx.toFixed(1)} ${(sy + 12).toFixed(1)} Q ${(sx - 6).toFixed(1)} ${sy.toFixed(1)}, ${(sx + 5).toFixed(1)} ${(sy - 10).toFixed(1)}`}
                  fill="none"
                  stroke="#FFF7EC"
                  strokeWidth={(2.8 + phase * 3.5).toFixed(1)}
                  strokeLinecap="round"
                  opacity={Math.sin(phase * Math.PI) * 0.72}
                />
              );
            })}
          </g>
        )}

        {/* EXPANDING RIPPLE RING INSIDE VESSEL ON POUR / DROP */}
        {rippleProgress >= 0 && (
          <ellipse
            cx={vesselCx}
            cy={liquidSurfaceY}
            rx={(8 + rippleProgress * 34).toFixed(1)}
            ry={(2.5 + rippleProgress * 6.5).toFixed(1)}
            fill="none"
            stroke="#FFF9EF"
            strokeWidth="1.6"
            opacity={(1 - rippleProgress) * 0.78}
          />
        )}

        {/* CONTINUOUS LAMINAR LIQUID POUR STREAM (anchored exactly to rotated vessel mouth lip!) */}
        {current.action === 'liquid_pour' && pourStreamAlpha > 0.05 && (
          <path
            d={`M ${pourLipWorld.x.toFixed(1)} ${pourLipWorld.y.toFixed(1)} Q ${((pourLipWorld.x + vesselCx) / 2 - 4).toFixed(1)} ${vesselRimY - 6}, ${vesselCx} ${liquidSurfaceY}`}
            fill="none"
            stroke={current.color}
            strokeWidth="7.5"
            strokeLinecap="round"
            opacity={pourStreamAlpha}
          />
        )}

        {/* FALLING PARTICLES (anchored exactly to rotated spoon bowl / tip!) */}
        {(current.action === 'scoop_and_pour' || current.action === 'sprinkle') &&
          particleProgress >= 0 && (
            <g>
              {Array.from({ length: 10 }).map((_, idx) => {
                const offset = idx * 0.085;
                const t = particleProgress - offset;
                if (t <= 0 || t >= 0.72) return null;
                const p = t / 0.72;
                const startX =
                  current.action === 'sprinkle'
                    ? spoonTipWorld.x + ((idx * 13) % 16) - 8
                    : spoonTipWorld.x + ((idx % 3) - 1) * 3;
                const py = lerp(spoonTipWorld.y + 3, liquidSurfaceY + 2, p * p);
                const px = startX + Math.sin(idx * 2.1 + p * 5) * 3.5;
                return (
                  <circle
                    key={idx}
                    cx={px.toFixed(1)}
                    cy={py.toFixed(1)}
                    r={idx % 3 === 0 ? '2.4' : '1.8'}
                    fill={current.color}
                    stroke="#241914"
                    strokeOpacity="0.18"
                    strokeWidth="0.4"
                    opacity={Math.sin(p * Math.PI)}
                  />
                );
              })}
            </g>
          )}

        {/* JOINT-ANCHORED 45° HAND, WRIST, FOREARM & EXACT UTENSIL */}
        <g
          id="hand-pov-utensil-group"
          transform={`translate(${wristX.toFixed(1)}, ${wristY.toFixed(1)}) rotate(${wristAngle.toFixed(1)})`}
          style={{ transformOrigin: '0px 0px' }}
        >
          {/* Exact Utensil Locked Inside Grip */}
          {(current.utensil === 'chhota_chamach' || current.utensil === 'bada_chamach') && (
            <g>
              <rect
                x={current.utensil === 'bada_chamach' ? -58 : -48}
                y="-2.4"
                width={current.utensil === 'bada_chamach' ? 68 : 58}
                height="4.8"
                rx="2.4"
                fill="url(#dpSteelGrad)"
                stroke="#6C635A"
                strokeWidth="0.7"
              />
              <ellipse
                cx={current.utensil === 'bada_chamach' ? -62 : -51}
                cy="1"
                rx={current.utensil === 'bada_chamach' ? 12 : 8.5}
                ry={current.utensil === 'bada_chamach' ? 6.5 : 4.8}
                fill="url(#dpSteelGrad)"
                stroke="#5F574F"
                strokeWidth="0.8"
              />
              {/* Visible ingredient mound riding inside spoon bowl */}
              {carryingContent && (
                <path
                  d={
                    current.utensil === 'bada_chamach'
                      ? 'M -71 0 Q -62 -10 -53 0 Q -62 4 -71 0 Z'
                      : 'M -58 0 Q -51 -8 -44 0 Q -51 3 -58 0 Z'
                  }
                  fill={current.color}
                  stroke="#241914"
                  strokeOpacity="0.16"
                  strokeWidth="0.5"
                />
              )}
            </g>
          )}

          {current.utensil === 'katori' && (
            <g transform="translate(-30, 8)">
              <path
                d="M -20 -6 C -18 12, 18 12, 20 -6 Z"
                fill="url(#dpSteelGrad)"
                stroke="#635B52"
                strokeWidth="0.9"
              />
              <ellipse cx="0" cy="-6" rx="20" ry="5" fill="#EDE7DE" stroke="#6E665C" strokeWidth="0.8" />
              {carryingContent && (
                <ellipse cx="0" cy="-5" rx="16" ry="3.6" fill={current.color} />
              )}
            </g>
          )}

          {(current.utensil === 'steel_glass' || current.utensil === 'chay_cup' || current.utensil === 'bottle') && (
            <g transform="translate(-26, 6)">
              {current.utensil === 'bottle' ? (
                <path
                  d="M -14 -24 L -6 -24 L -6 -12 L 10 -4 L 10 26 Q 0 30 -18 26 L -18 -4 Z"
                  fill="#DDECF4"
                  stroke="#5E7A8C"
                  strokeWidth="1"
                />
              ) : (
                <path
                  d="M -16 -14 L -12 20 Q 0 24 12 20 L 16 -14 Z"
                  fill="url(#dpSteelGrad)"
                  stroke="#635B52"
                  strokeWidth="1"
                />
              )}
            </g>
          )}

          {current.utensil === 'ladle' && (
            <g transform="rotate(68)">
              <rect x="-4" y="-2.5" width="66" height="5" rx="2.5" fill="url(#dpSteelGrad)" stroke="#635B52" strokeWidth="0.7" />
              <ellipse cx="64" cy="0" rx="10" ry="6.5" fill="url(#dpSteelGrad)" stroke="#5E564D" strokeWidth="0.8" />
            </g>
          )}

          {/* Forearm & Pastel Pink Kurta Sleeve Cuff (matches illustrated host!) */}
          <path
            d="M 8 -10 L 82 -18 L 86 14 L 8 10 Z"
            fill="url(#dpHandSkin)"
            stroke="#9E603C"
            strokeWidth="0.8"
          />
          <path
            d="M 48 -14 L 122 -24 L 128 20 L 48 13 Z"
            fill="#F4C2D2"
            stroke="#8B5A68"
            strokeWidth="0.8"
          />
          {/* Subtle glass & gold bangle at wrist */}
          <ellipse cx="14" cy="0" rx="2.8" ry="10.2" fill="none" stroke="#DFB15A" strokeWidth="2" />
          <ellipse cx="18" cy="0" rx="2.6" ry="10.6" fill="none" stroke="#B6563D" strokeWidth="1.8" />

          {/* Clean Grip Hand wrapping around handle */}
          <path
            d="M -10 -7 C -2 -11, 10 -10, 14 -2 C 16 6, 10 12, -2 11 C -9 10, -13 4, -10 -7 Z"
            fill="url(#dpHandSkin)"
            stroke="#9A5C38"
            strokeWidth="0.85"
          />
          <path
            d="M -6 -4 Q 0 -1, 4 4 M -5 2 Q 0 5, 4 8"
            fill="none"
            stroke="#A86A45"
            strokeWidth="0.75"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
};
