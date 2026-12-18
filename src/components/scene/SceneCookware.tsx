import React from 'react';

interface SceneCookwareProps {
  dishId: string;
  stepNumber: number;
  timeSec: number;
  cx?: number;
}

/**
 * Realistic metallic kitchen stove burner & heavy-bottomed kadhai/saucepan/glass
 * positioned right in front of the host character at waist level so she is visibly
 * cooking real food with specular highlights, dual-tone gas flames, and blurred steam wisps.
 */
export const SceneCookware: React.FC<SceneCookwareProps> = ({
  dishId,
  stepNumber,
  timeSec,
  cx = 594,
}) => {
  const isColdCoffee = dishId === 'cold-coffee';
  const isChai = dishId === 'masala-chai';
  const isKhichdi = dishId === 'moong-dal-khichdi';
  const isHalwa = dishId === 'gajar-ka-halwa';
  const isChole = dishId === 'chole-bhature';

  const baseY = 478;

  // Soft blurred wisps of steam rising from hot cookware
  const renderSteam = (x: number, y: number, strength = 1) => (
    <g filter="url(#steamBlur)" opacity={0.58 * strength}>
      {[0, 1, 2, 3].map((i) => {
        const phase = (timeSec * 0.48 + i * 0.25) % 1;
        const sy = y - phase * 76;
        const drift = Math.sin(timeSec * 1.9 + i * 1.65) * (6 + phase * 10);
        const sx = x + (i - 1.5) * 19 + drift;
        const op = Math.sin(phase * Math.PI) * 0.78;
        const sw = 3.5 + phase * 5;
        return (
          <path
            key={i}
            d={`M ${sx.toFixed(1)} ${(sy + 18).toFixed(1)} Q ${(sx - 10).toFixed(1)} ${(sy + 2).toFixed(1)}, ${(sx + 7).toFixed(1)} ${(sy - 14).toFixed(1)}`}
            fill="none"
            stroke="#FFF8EE"
            strokeWidth={sw.toFixed(1)}
            strokeLinecap="round"
            opacity={op}
          />
        );
      })}
    </g>
  );

  // Cold Coffee: Tall frosted ribbed glass on wooden coaster (no gas burner)
  if (isColdCoffee) {
    const fillColor =
      stepNumber === 1 ? '#4E2D18' : stepNumber === 2 ? '#C58E5B' : '#C9A179';
    const fillHeight = stepNumber === 1 ? 38 : stepNumber === 2 ? 60 : 98;
    const topY = baseY - 10 - fillHeight;
    return (
      <g id="scene-cold-coffee-glass">
        <defs>
          <filter id="coffeeContactBlur" x="-30%" y="-40%" width="160%" height="200%">
            <feGaussianBlur stdDeviation="4.2" />
          </filter>
          <linearGradient id="glassSpecular" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
            <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.08" />
            <stop offset="78%" stopColor="#FFFFFF" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="coffeeLiquidGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3D2212" stopOpacity="0.35" />
            <stop offset="35%" stopColor={fillColor} stopOpacity="0.95" />
            <stop offset="100%" stopColor="#4A2A15" stopOpacity="0.52" />
          </linearGradient>
          <radialGradient id="foamDomeGrad" cx="42%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#FFFBF2" />
            <stop offset="68%" stopColor="#F0E0C8" />
            <stop offset="100%" stopColor="#D6BA96" />
          </radialGradient>
        </defs>

        <ellipse cx={cx} cy={baseY + 7} rx="48" ry="9" fill="#201610" opacity="0.38" filter="url(#coffeeContactBlur)" />
        <ellipse cx={cx} cy={baseY + 1} rx="39" ry="7" fill="#9A683F" stroke="#684326" strokeWidth="1" />
        <ellipse cx={cx} cy={baseY - 0.5} rx="36" ry="5.5" fill="none" stroke="#C7976A" strokeOpacity="0.45" strokeWidth="0.9" />

        {/* Frosted glass body */}
        <path
          d={`M ${cx - 30} ${baseY - 120} L ${cx - 24} ${baseY - 4} Q ${cx} ${baseY + 3} ${cx + 24} ${baseY - 4} L ${cx + 30} ${baseY - 120} Z`}
          fill="#FFFDF8"
          fillOpacity="0.24"
          stroke="#E5D9CA"
          strokeWidth="1.5"
        />
        {/* Layered espresso / milk fill */}
        <path
          d={`M ${cx - 27} ${topY} L ${cx - 22} ${baseY - 5} Q ${cx} ${baseY + 1} ${cx + 22} ${baseY - 5} L ${cx + 27} ${topY} Z`}
          fill={fillColor}
        />
        <path
          d={`M ${cx - 27} ${topY} L ${cx - 22} ${baseY - 5} Q ${cx} ${baseY + 1} ${cx + 22} ${baseY - 5} L ${cx + 27} ${topY} Z`}
          fill="url(#coffeeLiquidGrad)"
        />
        {/* Translucent ice cubes floating near top */}
        {stepNumber >= 2 && (
          <g fill="#F8FBFE" fillOpacity="0.42" stroke="#FFFFFF" strokeOpacity="0.58" strokeWidth="0.8">
            <rect x={cx - 14} y={topY + 10} width="12" height="11" rx="2" transform={`rotate(-14 ${cx - 8} ${topY + 15})`} />
            <rect x={cx + 2} y={topY + 14} width="13" height="11" rx="2" transform={`rotate(18 ${cx + 8} ${topY + 19})`} />
          </g>
        )}
        {/* Rich whipped foam dome + cocoa dusting */}
        {stepNumber >= 2 && (
          <g>
            <path
              d={`M ${cx - 28} ${topY + 4} Q ${cx} ${topY - 22} ${cx + 28} ${topY + 4} Q ${cx} ${topY + 11} ${cx - 28} ${topY + 4} Z`}
              fill="url(#foamDomeGrad)"
            />
            {[-10, -3, 5, 11, -6, 1].map((dx, idx) => (
              <circle key={idx} cx={cx + dx} cy={topY - 4 + (idx % 3) * 2.5} r="1" fill="#5A331C" opacity="0.65" />
            ))}
          </g>
        )}
        {/* Glass window reflection ribs */}
        <path
          d={`M ${cx - 29} ${baseY - 120} L ${cx - 23} ${baseY - 4} Q ${cx} ${baseY + 3} ${cx + 23} ${baseY - 4} L ${cx + 29} ${baseY - 120} Z`}
          fill="url(#glassSpecular)"
        />
        {[-12, 0, 12].map((rx) => (
          <line
            key={rx}
            x1={cx + rx}
            y1={baseY - 114}
            x2={cx + rx * 0.8}
            y2={baseY - 8}
            stroke="#FFFFFF"
            strokeOpacity="0.14"
            strokeWidth="1.2"
          />
        ))}
        <ellipse cx={cx} cy={baseY - 120} rx="30" ry="5.5" fill="none" stroke="#EFE4D7" strokeWidth="1.6" />
      </g>
    );
  }

  // Hot food interior palette matched to active dish + step
  let foodBase = '#CE4824';
  let foodDeep = '#8E2813';
  let foodHighlight = '#F6AA52';
  let foodAccent = '#E46934';
  if (isHalwa) {
    if (stepNumber === 1) {
      foodBase = '#D94B23';
      foodDeep = '#8F2610';
      foodHighlight = '#F7BE60'; // glistening ghee sheen
      foodAccent = '#EC7436';
    } else if (stepNumber === 2) {
      foodBase = '#E4A07B';
      foodDeep = '#BA6744';
      foodHighlight = '#FFF7EA'; // simmering milk bubbles
      foodAccent = '#D45731';
    } else {
      foodBase = '#AF321E';
      foodDeep = '#6F1B0E';
      foodHighlight = '#EEDCB9'; // almond / cashew slivers
      foodAccent = '#CE4929';
    }
  } else if (isChole) {
    foodBase = stepNumber <= 2 ? '#8A4824' : '#6D351A';
    foodDeep = '#441F0E';
    foodHighlight = '#DDA157';
    foodAccent = '#AA6232';
  } else if (isKhichdi) {
    foodBase = stepNumber === 1 ? '#D8CBB4' : '#E0AE42';
    foodDeep = stepNumber === 1 ? '#A5957D' : '#A9781D';
    foodHighlight = '#F7E7B8';
    foodAccent = '#5A3417';
  } else if (isChai) {
    foodBase = stepNumber === 1 ? '#6A3219' : '#B57B4C';
    foodDeep = stepNumber === 1 ? '#3D190A' : '#7C4B28';
    foodHighlight = '#F5E8D6';
    foodAccent = '#965A31';
  }

  const flamePulse = Math.sin(timeSec * 11.5) * 0.6 + Math.cos(timeSec * 17.2) * 0.4;

  return (
    <g id="scene-stove-and-kadhai">
      <defs>
        <filter id="contactBlur" x="-30%" y="-60%" width="160%" height="220%">
          <feGaussianBlur stdDeviation="4.6" />
        </filter>
        <filter id="steamBlur" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.4" />
        </filter>
        <filter id="flameGlow" x="-40%" y="-60%" width="180%" height="220%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>

        {/* Sleek dark glass / anodized steel single-burner stove */}
        <linearGradient id="stoveBodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#46413D" />
          <stop offset="28%" stopColor="#2A2624" />
          <stop offset="100%" stopColor="#1A1716" />
        </linearGradient>

        {/* Brushed brass control knob */}
        <radialGradient id="brassKnobGrad" cx="35%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#F5D993" />
          <stop offset="55%" stopColor="#C99A4E" />
          <stop offset="100%" stopColor="#725020" />
        </radialGradient>

        {/* Realistic heavy-bottomed seasoned steel / cast-iron kadhai metallic gradient */}
        <linearGradient id="kadhaiMetalGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#272320" />
          <stop offset="18%" stopColor="#655E58" />
          <stop offset="31%" stopColor="#47413D" />
          <stop offset="68%" stopColor="#282421" />
          <stop offset="88%" stopColor="#3B3530" />
          <stop offset="100%" stopColor="#1B1816" />
        </linearGradient>

        {/* Metallic inner steel rim gradient */}
        <linearGradient id="kadhaiRimGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2F2A27" />
          <stop offset="24%" stopColor="#857C74" />
          <stop offset="58%" stopColor="#4B443F" />
          <stop offset="100%" stopColor="#24201E" />
        </linearGradient>

        {/* Stainless steel chai saucepan gradient */}
        <linearGradient id="steelPanGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8F877E" />
          <stop offset="24%" stopColor="#ECE6DE" />
          <stop offset="56%" stopColor="#B8B0A6" />
          <stop offset="88%" stopColor="#777068" />
          <stop offset="100%" stopColor="#A69D94" />
        </linearGradient>

        {/* Food concave lighting inside kadhai */}
        <radialGradient id="foodSurfaceGrad" cx="38%" cy="38%" r="64%">
          <stop offset="0%" stopColor={foodBase} />
          <stop offset="72%" stopColor={foodBase} />
          <stop offset="100%" stopColor={foodDeep} />
        </radialGradient>

        {/* Warm ambient bounce light under burner */}
        <radialGradient id="burnerBounceGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F5A64A" stopOpacity="0.62" />
          <stop offset="55%" stopColor="#5AA4E5" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#5AA4E5" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft grounded contact shadow on honed marble countertop */}
      <ellipse
        cx={cx}
        cy={baseY + 10}
        rx="98"
        ry="13"
        fill="#1E1510"
        opacity="0.36"
        filter="url(#contactBlur)"
      />

      {/* Sleek Modern Single-Burner Gas Stove Base */}
      <g id="gas-stove">
        <rect
          x={cx - 88}
          y={baseY - 6}
          width="176"
          height="17"
          rx="5.5"
          fill="url(#stoveBodyGrad)"
          stroke="#554F4A"
          strokeWidth="0.9"
        />
        {/* Subtle top bevel glass reflection */}
        <line
          x1={cx - 82}
          y1={baseY - 4.8}
          x2={cx + 82}
          y2={baseY - 4.8}
          stroke="#D7CFC6"
          strokeOpacity="0.32"
          strokeWidth="0.9"
        />
        {/* Brushed brass control knob */}
        <circle cx={cx + 68} cy={baseY + 2.5} r="5" fill="url(#brassKnobGrad)" stroke="#553B16" strokeWidth="0.8" />
        <line x1={cx + 68} y1={baseY - 1.5} x2={cx + 68} y2={baseY + 2.5} stroke="#4C3312" strokeWidth="1" />

        {/* Cast-iron burner pan support grates */}
        <rect x={cx - 58} y={baseY - 12} width="116" height="6.5" rx="2" fill="#322E2B" stroke="#1E1B19" strokeWidth="0.8" />
        <rect x={cx - 42} y={baseY - 14.5} width="8" height="4" rx="1" fill="#4A4440" />
        <rect x={cx + 34} y={baseY - 14.5} width="8" height="4" rx="1" fill="#4A4440" />

        {/* Ambient gas flame bounce glow under kadhai base */}
        <ellipse
          cx={cx}
          cy={baseY - 11}
          rx="48"
          ry="9"
          fill="url(#burnerBounceGrad)"
          filter="url(#flameGlow)"
          opacity={0.72 + flamePulse * 0.16}
        />

        {/* Flickering dual-tone gas flame ring: blue base cone + warm amber tips */}
        <g opacity={0.88 + flamePulse * 0.08}>
          {[-34, -22, -10, 2, 14, 26, 36].map((dx, i) => {
            const h = 5.5 + ((i * 7 + 3) % 3) * 1.1 + Math.sin(timeSec * 12 + i * 1.8) * 1.2;
            return (
              <g key={i} transform={`translate(${cx + dx}, ${baseY - 11})`}>
                <path
                  d={`M -3.8 1 Q -2.2 ${-h * 0.9}, 0 ${-h * 1.45} Q 2.2 ${-h * 0.9}, 3.8 1 Z`}
                  fill="#F39A38"
                  opacity="0.92"
                />
                <path
                  d={`M -2.8 1 Q -1.2 ${-h * 0.55}, 0 ${-h * 0.95} Q 1.2 ${-h * 0.55}, 2.8 1 Z`}
                  fill="#64B5F6"
                />
              </g>
            );
          })}
        </g>
      </g>

      {/* Heavy-Bottomed Indian Kadhai (or Stainless Saucepan for Chai) */}
      {isChai ? (
        <g id="chai-saucepan">
          {/* Wooden handle with brass ferrule */}
          <rect x={cx + 50} y={baseY - 62} width="12" height="8" rx="1.5" fill="#C9A258" stroke="#7A5B23" strokeWidth="0.7" />
          <rect x={cx + 60} y={baseY - 63} width="48" height="10" rx="4.5" fill="#6F4428" stroke="#472814" strokeWidth="0.9" />
          <path
            d={`M ${cx - 52} ${baseY - 72} L ${cx - 48} ${baseY - 18} Q ${cx} ${baseY - 6} ${cx + 48} ${baseY - 18} L ${cx + 52} ${baseY - 72} Z`}
            fill="url(#steelPanGrad)"
            stroke="#6E665E"
            strokeWidth="1.2"
          />
          <ellipse cx={cx} cy={baseY - 72} rx="52" ry="12" fill="#E8E2DA" stroke="#7B736A" strokeWidth="1.2" />
          <ellipse cx={cx} cy={baseY - 69} rx="46" ry="9.2" fill="url(#foodSurfaceGrad)" />
          {[-24, -8, 10, 22].map((ox, i) => (
            <ellipse
              key={i}
              cx={cx + ox}
              cy={baseY - 70 + (i % 2) * 3}
              rx="4.2"
              ry="1.8"
              fill={foodHighlight}
              opacity="0.52"
            />
          ))}
        </g>
      ) : (
        <g id="heavy-kadhai">
          {/* Left & Right riveted cast-iron loop handles */}
          <path
            d={`M ${cx - 66} ${baseY - 52} Q ${cx - 90} ${baseY - 52} ${cx - 72} ${baseY - 33}`}
            fill="none"
            stroke="#221E1B"
            strokeWidth="7.2"
            strokeLinecap="round"
          />
          <path
            d={`M ${cx - 66} ${baseY - 52} Q ${cx - 87} ${baseY - 52} ${cx - 72} ${baseY - 34}`}
            fill="none"
            stroke="#605852"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.58"
          />
          <path
            d={`M ${cx + 66} ${baseY - 52} Q ${cx + 90} ${baseY - 52} ${cx + 72} ${baseY - 33}`}
            fill="none"
            stroke="#221E1B"
            strokeWidth="7.2"
            strokeLinecap="round"
          />
          <path
            d={`M ${cx + 66} ${baseY - 52} Q ${cx + 87} ${baseY - 52} ${cx + 72} ${baseY - 34}`}
            fill="none"
            stroke="#59514B"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.52"
          />

          {/* Soft contact shadow directly underneath kadhai base on stove grate */}
          <ellipse cx={cx} cy={baseY - 8} rx="48" ry="6" fill="#0F0C0A" opacity="0.52" filter="url(#contactBlur)" />

          {/* Deep curved heavy-bottomed dark iron kadhai body */}
          <path
            d={`M ${cx - 70} ${baseY - 54} C ${cx - 70} ${baseY - 12}, ${cx - 38} ${baseY - 8}, ${cx} ${baseY - 8} C ${cx + 38} ${baseY - 8}, ${cx + 70} ${baseY - 12}, ${cx + 70} ${baseY - 54} Z`}
            fill="url(#kadhaiMetalGrad)"
            stroke="#1A1715"
            strokeWidth="1.3"
          />

          {/* Left-side vertical studio window specular reflection */}
          <path
            d={`M ${cx - 52} ${baseY - 46} C ${cx - 49} ${baseY - 26}, ${cx - 34} ${baseY - 17}, ${cx - 19} ${baseY - 14}`}
            fill="none"
            stroke="#C7BEB5"
            strokeWidth="4.2"
            strokeLinecap="round"
            opacity="0.32"
          />
          {/* Subtle warm flame edge bounce on bottom rim */}
          <path
            d={`M ${cx - 32} ${baseY - 10} Q ${cx} ${baseY - 6}, ${cx + 32} ${baseY - 10}`}
            fill="none"
            stroke="#E79440"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity={0.34 + flamePulse * 0.1}
          />
          {/* Handle rivets */}
          <circle cx={cx - 63} cy={baseY - 43} r="2" fill="#6F665F" />
          <circle cx={cx + 63} cy={baseY - 43} r="2" fill="#6F665F" />

          {/* Kadhai metallic rolled rim */}
          <ellipse
            cx={cx}
            cy={baseY - 54}
            rx="70"
            ry="15.2"
            fill="url(#kadhaiRimGrad)"
            stroke="#1D1917"
            strokeWidth="1.4"
          />
          <ellipse
            cx={cx}
            cy={baseY - 54}
            rx="67.5"
            ry="13.8"
            fill="none"
            stroke="#C8BEB3"
            strokeOpacity="0.42"
            strokeWidth="1.1"
          />

          {/* Concave food bed inside kadhai */}
          <ellipse cx={cx} cy={baseY - 51} rx="62.5" ry="11.6" fill="url(#foodSurfaceGrad)" />

          {/* Rich dish-matched food textures & glistening highlights */}
          {isHalwa && stepNumber === 1 && (
            <g>
              {/* Glossy grated Delhi carrot shreds */}
              {[
                [-42, -52, 12], [-30, -56, 11], [-18, -49, 13], [-6, -54, 12], [6, -48, 12],
                [18, -56, 11], [30, -51, 13], [40, -54, 10], [-36, -46, 11], [-12, -45, 13],
                [10, -55, 12], [24, -47, 11], [-24, -52, 11], [0, -50, 12], [14, -50, 11],
                [-8, -58, 10], [2, -44, 10], [-20, -57, 9],
              ].map(([ox, oy, len], idx) => (
                <path
                  key={idx}
                  d={`M ${(cx + ox).toFixed(1)} ${(baseY + oy).toFixed(1)} q ${(len * 0.45).toFixed(1)} ${idx % 2 === 0 ? -3.2 : 2.8} ${len} 0.6`}
                  fill="none"
                  stroke={idx % 3 === 0 ? foodHighlight : foodAccent}
                  strokeWidth={idx % 3 === 0 ? '2.2' : '2.6'}
                  strokeLinecap="round"
                  opacity={idx % 3 === 0 ? 0.85 : 0.92}
                />
              ))}
              {/* Subtle glistening ghee pools */}
              {[-24, 2, 26].map((gx, i) => (
                <ellipse
                  key={i}
                  cx={cx + gx}
                  cy={baseY - 50 + (i % 2) * 3}
                  rx="7.5"
                  ry="2.2"
                  fill="#FDE29A"
                  opacity={0.42 + 0.14 * Math.sin(timeSec * 3.2 + i)}
                />
              ))}
            </g>
          )}

          {isHalwa && stepNumber === 2 && (
            <g>
              {/* Simmering milky carrot mix + rising cream bubbles */}
              {[-36, -20, -4, 14, 30, -12, 6, 22].map((ox, idx) => {
                const bub = Math.abs(Math.sin(timeSec * 2.8 + idx * 1.1));
                return (
                  <g key={idx}>
                    <path
                      d={`M ${(cx + ox - 5).toFixed(1)} ${(baseY - 52 + (idx % 3) * 3).toFixed(1)} q 5 -2.5 10 1`}
                      fill="none"
                      stroke={foodAccent}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <circle
                      cx={cx + ox + 2}
                      cy={baseY - 53 + (idx % 2) * 4}
                      r={(1.8 + bub * 1.6).toFixed(1)}
                      fill={foodHighlight}
                      opacity={0.55 + bub * 0.35}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {isHalwa && stepNumber >= 3 && (
            <g>
              {/* Deep ruby glossy halwa + slivered almonds/cashews */}
              {[-36, -22, -8, 6, 20, 34, -14, 12, 0].map((ox, idx) => (
                <path
                  key={idx}
                  d={`M ${(cx + ox - 5).toFixed(1)} ${(baseY - 52 + (idx % 3) * 3).toFixed(1)} q 6 -3 11 1`}
                  fill="none"
                  stroke={idx % 2 === 0 ? foodAccent : '#E2623B'}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  opacity="0.88"
                />
              ))}
              {[-26, -6, 14, 28, -15, 4].map((nx, idx) => (
                <ellipse
                  key={idx}
                  cx={cx + nx}
                  cy={baseY - 51 + ((idx + 1) % 3) * 2.8}
                  rx="4.2"
                  ry="1.6"
                  transform={`rotate(${idx * 28 - 30} ${cx + nx} ${baseY - 51})`}
                  fill={foodHighlight}
                  opacity="0.92"
                />
              ))}
            </g>
          )}

          {!isHalwa && (
            <g>
              {[-36, -22, -10, 4, 16, 28, 38, -16, 8, -2].map((ox, idx) =>
                isChole ? (
                  <circle
                    key={idx}
                    cx={cx + ox}
                    cy={baseY - 52 + (idx % 3) * 3}
                    r="3.2"
                    fill={foodHighlight}
                    stroke={foodDeep}
                    strokeWidth="0.6"
                    opacity="0.88"
                  />
                ) : (
                  <path
                    key={idx}
                    d={`M ${(cx + ox - 5).toFixed(1)} ${(baseY - 52 + (idx % 3) * 3).toFixed(1)} q 6 -2.5 10 1`}
                    fill="none"
                    stroke={idx % 3 === 0 ? foodAccent : foodHighlight}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    opacity="0.84"
                  />
                )
              )}
            </g>
          )}

          {/* Subtle glossy rim light curve across food top */}
          <path
            d={`M ${cx - 42} ${baseY - 56} Q ${cx - 10} ${baseY - 60}, ${cx + 22} ${baseY - 57}`}
            fill="none"
            stroke="#FFF4DC"
            strokeOpacity="0.26"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Soft blurred wisps of rising steam matched to active step */}
      {renderSteam(cx, baseY - 68, stepNumber === 1 ? 0.78 : 1)}
    </g>
  );
};
