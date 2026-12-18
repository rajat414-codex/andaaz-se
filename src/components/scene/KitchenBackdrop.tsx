import React from 'react';

interface KitchenBackdropProps {
  mode: 'plain_intro' | 'cooking_studio';
  dishId?: string;
  parallaxX: number;
  parallaxY: number;
}

/**
 * Returns rich, deep, appetite-inspiring studio wall colors matched per dish so
 * the golden saree, red carrots, and crisp ivory floating text pop dramatically.
 */
function getDishStudioPalette(dishId = '') {
  if (dishId === 'gajar-ka-halwa') {
    return { start: '#2E1B16', mid: '#48281E', end: '#663826', halo: '#F7C97B' };
  }
  if (dishId === 'chole-bhature') {
    return { start: '#2F1F15', mid: '#4B301D', end: '#6C4327', halo: '#F6BE6A' };
  }
  if (dishId === 'masala-chai') {
    return { start: '#322017', mid: '#4C2E1F', end: '#6B422B', halo: '#F5CB86' };
  }
  if (dishId === 'cold-coffee') {
    return { start: '#231D1A', mid: '#3A2D25', end: '#523C2F', halo: '#F3D2A2' };
  }
  // Moong Dal Khichdi & default: rich deep cardamom-sage studio tone
  return { start: '#1D2B22', mid: '#293D30', end: '#3E4F3D', halo: '#F6D996' };
}

/**
 * Rich, layered, appetite-inspiring culinary studio & kitchen backdrop (1120x630):
 * - Shifts subtly per dish (deep cardamom-sage, terracotta-espresso, toasted copper-amber).
 * - Subtle DSLR depth-of-field blur on walnut shelf, matte ceramic jars, and subway backsplash.
 * - Warm sunlit marble countertop with delicate veining, ambient occlusion seam, and walnut cabinetry.
 */
export const KitchenBackdrop: React.FC<KitchenBackdropProps> = ({
  mode,
  dishId = 'gajar-ka-halwa',
  parallaxX,
  parallaxY,
}) => {
  const palette = getDishStudioPalette(dishId);
  const bgTx = (parallaxX * -6).toFixed(2);
  const bgTy = (parallaxY * -4).toFixed(2);
  const shelfTx = (parallaxX * -3.5).toFixed(2);
  const shelfTy = (parallaxY * -2.2).toFixed(2);

  return (
    <g id="kitchen-backdrop">
      <defs>
        {/* Depth-of-field blurs for realistic camera separation */}
        <filter id="softBgBlur" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="2.6" />
        </filter>
        <filter id="softLightBlur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="7" />
        </filter>

        {/* Subtle matte plaster & marble grain */}
        <filter id="subtleStoneGrain" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.032 0.14"
            numOctaves="3"
            seed="7"
            result="noise"
          />
          <feColorMatrix
            type="matrix"
            values="0.32 0 0 0 0.72  0 0.28 0 0 0.65  0 0 0.24 0 0.56  0 0 0 0.16 0"
          />
        </filter>

        {/* Rich dish-matched appetizing studio gradient */}
        <linearGradient id="sageStudioWallGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.start} />
          <stop offset="50%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.end} />
        </linearGradient>

        {/* Warm golden studio key light falling cleanly over host & cookware */}
        <radialGradient id="studioSunlightWash" cx="46%" cy="28%" r="62%">
          <stop offset="0%" stopColor={palette.halo} stopOpacity="0.34" />
          <stop offset="48%" stopColor="#E4A85B" stopOpacity="0.12" />
          <stop offset="100%" stopColor={palette.start} stopOpacity="0" />
        </radialGradient>

        {/* Focused center portrait separation halo behind host & kadhai */}
        <radialGradient id="hostKeyHalo" cx="50%" cy="44%" r="34%">
          <stop offset="0%" stopColor="#FFF0CF" stopOpacity="0.28" />
          <stop offset="60%" stopColor="#E9B86F" stopOpacity="0.08" />
          <stop offset="100%" stopColor={palette.start} stopOpacity="0" />
        </radialGradient>

        {/* Deep editorial edge vignette ensuring razor-crisp floating cream text */}
        <radialGradient id="studioVignette" cx="50%" cy="46%" r="72%">
          <stop offset="48%" stopColor="#140D09" stopOpacity="0" />
          <stop offset="100%" stopColor="#100A07" stopOpacity="0.48" />
        </radialGradient>

        {/* Scene 2 rich dish-matched kitchen wall */}
        <linearGradient id="kitchenWallWarmGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.start} />
          <stop offset="56%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.end} />
        </linearGradient>

        {/* Warm honed marble / sandstone countertop */}
        <linearGradient id="sandstoneCounterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#E9DCC9" />
          <stop offset="55%" stopColor="#DAC6AE" />
          <stop offset="100%" stopColor="#C8B094" />
        </linearGradient>

        {/* Counterfront chamfered edge & ambient occlusion */}
        <linearGradient id="counterLipGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#B89E82" />
          <stop offset="45%" stopColor="#A68C70" />
          <stop offset="100%" stopColor="#856C54" />
        </linearGradient>

        <linearGradient id="wallCounterAO" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2C211A" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#2C211A" stopOpacity="0" />
        </linearGradient>

        <linearGradient id="cabinetUnderShadow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1D140E" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#1D140E" stopOpacity="0" />
        </linearGradient>

        {/* Grained warm walnut wood for shelving & cabinetry */}
        <linearGradient id="walnutShelfGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#926A47" />
          <stop offset="55%" stopColor="#6E4C31" />
          <stop offset="100%" stopColor="#4F3521" />
        </linearGradient>

        <linearGradient id="walnutCabinetGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7A5B43" />
          <stop offset="100%" stopColor="#5B412E" />
        </linearGradient>

        {/* Subtle matte subway tile backsplash pattern */}
        <pattern id="backsplashTile" width="84" height="32" patternUnits="userSpaceOnUse">
          <rect width="84" height="32" fill="none" />
          <path
            d="M 0 32 L 84 32 M 42 0 L 42 16 M 0 16 L 84 16 M 0 0 L 0 16"
            stroke="#ECE2D3"
            strokeOpacity="0.11"
            strokeWidth="1"
          />
          <rect x="1" y="1" width="40" height="14" fill="#F8EEDB" fillOpacity="0.025" />
          <rect x="43" y="17" width="40" height="14" fill="#2A2018" fillOpacity="0.025" />
        </pattern>

        {/* Matte ceramic jar shading */}
        <linearGradient id="ceramicCreamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#C9B79F" />
          <stop offset="40%" stopColor="#EFE3D2" />
          <stop offset="100%" stopColor="#B8A28A" />
        </linearGradient>
        <linearGradient id="ceramicClayGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8E5B42" />
          <stop offset="42%" stopColor="#B97B5C" />
          <stop offset="100%" stopColor="#7A4B35" />
        </linearGradient>
        <linearGradient id="ceramicSageGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#5D6B59" />
          <stop offset="42%" stopColor="#82927D" />
          <stop offset="100%" stopColor="#4F5C4B" />
        </linearGradient>

        {/* Brushed brass accent */}
        <linearGradient id="brassAccentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E6C57A" />
          <stop offset="100%" stopColor="#A57B35" />
        </linearGradient>
      </defs>

      {mode === 'plain_intro' ? (
        <g>
          <rect x="-20" y="-20" width="1160" height="670" fill="url(#sageStudioWallGrad)" />
          <rect x="-20" y="-20" width="1160" height="670" fill="url(#studioSunlightWash)" />
          <rect x="-20" y="-20" width="1160" height="670" fill="url(#hostKeyHalo)" />

          {/* Subtle plaster wall micro-texture */}
          <rect
            x="-20"
            y="-20"
            width="1160"
            height="670"
            filter="url(#subtleStoneGrain)"
            opacity="0.28"
          />

          {/* Soft out-of-focus angled daylight window shadow bars on studio wall */}
          <g transform={`translate(${bgTx}, ${bgTy})`} filter="url(#softLightBlur)" opacity="0.18">
            <polygon points="110,-10 310,-10 530,545 240,545" fill="#FDF2DF" />
            <polygon points="355,-10 435,-10 655,545 570,545" fill="#FDF2DF" />
          </g>

          {/* Subtle recessed studio wainscoting / dado rail for authentic depth */}
          <g transform={`translate(${shelfTx}, ${shelfTy})`} filter="url(#softBgBlur)" opacity="0.34">
            <rect x="0" y="534" width="1120" height="7" fill="#505849" />
            <rect x="0" y="541" width="1120" height="102" fill="#6B5A49" />
            {[160, 380, 740, 960].map((px) => (
              <rect
                key={px}
                x={px}
                y="558"
                width="160"
                height="68"
                rx="4"
                fill="none"
                stroke="#4F4033"
                strokeOpacity="0.45"
                strokeWidth="2"
              />
            ))}
          </g>

          {/* Crisp subtle floor seam */}
          <line x1="0" y1="538" x2="1120" y2="538" stroke="#F0E3CF" strokeOpacity="0.18" strokeWidth="1" />
          <rect x="-20" y="-20" width="1160" height="670" fill="url(#studioVignette)" />
        </g>
      ) : (
        <g>
          <rect x="-20" y="-20" width="1160" height="670" fill="url(#kitchenWallWarmGrad)" />
          <rect x="-20" y="-20" width="1160" height="670" fill="url(#studioSunlightWash)" />
          <rect x="-20" y="-20" width="1160" height="670" fill="url(#hostKeyHalo)" />

          {/* Muted ceramic subway tile backsplash zone (y = 326..476) */}
          <rect x="0" y="326" width="1120" height="150" fill="url(#backsplashTile)" />
          <line x1="0" y1="326" x2="1120" y2="326" stroke="#EADBC6" strokeOpacity="0.22" strokeWidth="1.5" />

          {/* Soft out-of-focus sunlit window shaft */}
          <g transform={`translate(${bgTx}, ${bgTy})`} filter="url(#softLightBlur)" opacity="0.22">
            <polygon points="180,-10 420,-10 690,478 360,478" fill="#FDF2DF" />
          </g>

          {/* Depth-of-field blurred floating walnut shelf & matte ceramic spice jars */}
          <g transform={`translate(${shelfTx}, ${shelfTy})`} filter="url(#softBgBlur)" opacity="0.62">
            {/* Soft shadow cast beneath floating shelf */}
            <rect x="336" y="164" width="388" height="12" rx="4" fill="#2A1F17" opacity="0.26" />
            {/* Shelf plank */}
            <rect x="330" y="150" width="396" height="14" rx="2.5" fill="url(#walnutShelfGrad)" />
            <line x1="334" y1="152" x2="722" y2="152" stroke="#C89E75" strokeOpacity="0.45" strokeWidth="1.2" />

            {/* Matte ceramic cream canister with walnut lid (left-center) */}
            <g transform="translate(368, 92)">
              <rect x="0" y="12" width="32" height="46" rx="8" fill="url(#ceramicCreamGrad)" />
              <rect x="3" y="5" width="26" height="8" rx="2.5" fill="#6D4B30" />
              <rect x="11" y="2" width="10" height="4" rx="1.5" fill="#523722" />
            </g>

            {/* Small terracotta masala dabba / pitcher */}
            <g transform="translate(410, 108)">
              <rect x="0" y="10" width="26" height="32" rx="7" fill="url(#ceramicClayGrad)" />
              <rect x="2" y="4" width="22" height="7" rx="2" fill="#C9A262" />
            </g>

            {/* Soft olive ceramic vase with dry eucalyptus sprig (right-center) */}
            <g transform="translate(652, 82)">
              <path
                d="M 10 24 C 2 34, 0 56, 4 68 L 32 68 C 36 56, 34 34, 26 24 L 24 14 L 12 14 Z"
                fill="url(#ceramicSageGrad)"
              />
              <path
                d="M 18 14 Q 14 -2 6 -12 M 18 14 Q 24 -4 34 -14"
                fill="none"
                stroke="#4D5D49"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <ellipse cx="9" cy="-4" rx="4.5" ry="2.8" transform="rotate(-35 9 -4)" fill="#7A8F73" />
              <ellipse cx="29" cy="-6" rx="4.5" ry="2.8" transform="rotate(32 29 -6)" fill="#6D8266" />
              <ellipse cx="22" cy="1" rx="4" ry="2.4" transform="rotate(20 22 1)" fill="#889D81" />
            </g>

            {/* Tall matte cream spice bottle beside vase */}
            <g transform="translate(620, 100)">
              <rect x="0" y="12" width="22" height="38" rx="6" fill="url(#ceramicCreamGrad)" />
              <rect x="5" y="4" width="12" height="9" rx="2" fill="#7A5638" />
            </g>
          </g>

          {/* Subtle ambient occlusion shadow where backsplash meets countertop */}
          <rect x="0" y="466" width="1120" height="10" fill="url(#wallCounterAO)" />

          {/* Clean Warm Honed Marble / Sandstone Countertop Slab (y = 476..508) */}
          <polygon points="0,476 1120,476 1120,508 0,508" fill="url(#sandstoneCounterGrad)" />
          <rect
            x="0"
            y="476"
            width="1120"
            height="32"
            filter="url(#subtleStoneGrain)"
            opacity="0.32"
          />

          {/* Delicate organic marble veining across the countertop */}
          <g fill="none" strokeLinecap="round" opacity="0.28">
            <path
              d="M 48 486 Q 112 482, 168 493 T 288 489"
              stroke="#9E8770"
              strokeWidth="1.2"
            />
            <path
              d="M 332 498 Q 410 486, 488 496 T 640 484"
              stroke="#8F7862"
              strokeWidth="1.1"
            />
            <path
              d="M 712 488 Q 785 498, 868 485 T 1045 497"
              stroke="#9E8770"
              strokeWidth="1.25"
            />
            <path
              d="M 180 500 Q 252 494, 315 503"
              stroke="#FBF4E9"
              strokeWidth="0.9"
              opacity="0.65"
            />
            <path
              d="M 622 496 Q 690 490, 742 501"
              stroke="#FBF4E9"
              strokeWidth="0.9"
              opacity="0.65"
            />
          </g>

          {/* Warm sunlit back bevel & chamfered front lip */}
          <line x1="0" y1="476.5" x2="1120" y2="476.5" stroke="#F6EBDC" strokeOpacity="0.82" strokeWidth="1.5" />
          <rect x="0" y="508" width="1120" height="12" fill="url(#counterLipGrad)" />
          <line x1="0" y1="508.5" x2="1120" y2="508.5" stroke="#F2E4D1" strokeOpacity="0.52" strokeWidth="1" />

          {/* Grained Walnut Lower Cabinetry */}
          <rect x="0" y="520" width="1120" height="120" fill="url(#walnutCabinetGrad)" />
          <rect x="0" y="520" width="1120" height="14" fill="url(#cabinetUnderShadow)" />

          {/* Subtle vertical wood shaker panels & brushed brass cabinet pulls */}
          {[0, 280, 560, 840].map((panelX) => (
            <g key={panelX}>
              {panelX > 0 && (
                <line x1={panelX} y1="528" x2={panelX} y2="630" stroke="#3F2C1E" strokeWidth="1.8" />
              )}
              <rect
                x={panelX + 20}
                y="538"
                width="240"
                height="86"
                rx="4"
                fill="none"
                stroke="#4B3423"
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
              <rect
                x={panelX + 114}
                y="550"
                width="52"
                height="4.5"
                rx="2.2"
                fill="url(#brassAccentGrad)"
                opacity="0.82"
              />
            </g>
          ))}

          {/* Fine wood grain lines */}
          <g stroke="#452F20" strokeOpacity="0.16" strokeWidth="1">
            <line x1="12" y1="564" x2="265" y2="564" />
            <line x1="296" y1="588" x2="544" y2="588" />
            <line x1="578" y1="556" x2="824" y2="556" />
            <line x1="862" y1="598" x2="1104" y2="598" />
          </g>

          <rect x="-20" y="-20" width="1160" height="670" fill="url(#studioVignette)" />
        </g>
      )}
    </g>
  );
};
