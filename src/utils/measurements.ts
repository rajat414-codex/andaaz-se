export type VesselId =
  | 'chhoti_katori'
  | 'medium_katori'
  | 'steel_glass'
  | 'chay_cup'
  | 'bada_chamach'
  | 'chhota_chamach';

export interface BartanVessel {
  id: VesselId;
  name: string;
  hindiName: string;
  capacityMl: number;
  scaleLabel: string;
  category: 'liquid' | 'katori' | 'spoon';
  vaultKey: string;
  imageSearchQuery: string;
}

export const MERA_BARTAN_VESSELS: BartanVessel[] = [
  {
    id: 'chhoti_katori',
    name: 'Chhoti Katori',
    hindiName: 'छोटी कटोरी',
    capacityMl: 120,
    scaleLabel: '~120 ml',
    category: 'katori',
    vaultKey: 'vessel-cup',
    imageSearchQuery: 'stainless steel katori bowl india',
  },
  {
    id: 'medium_katori',
    name: 'Medium Katori',
    hindiName: 'मीडियम कटोरी',
    capacityMl: 180,
    scaleLabel: '~180 ml',
    category: 'katori',
    vaultKey: 'vessel-cup',
    imageSearchQuery: 'steel bowl india',
  },
  {
    id: 'steel_glass',
    name: 'Steel Glass',
    hindiName: 'स्टील गिलास',
    capacityMl: 250,
    scaleLabel: '~250 ml',
    category: 'liquid',
    vaultKey: 'vessel-glass',
    imageSearchQuery: 'steel tumbler glass india',
  },
  {
    id: 'chay_cup',
    name: 'Chay Cup',
    hindiName: 'चाय कप',
    capacityMl: 150,
    scaleLabel: '~150 ml',
    category: 'liquid',
    vaultKey: 'vessel-cup',
    imageSearchQuery: 'chai teacup',
  },
  {
    id: 'bada_chamach',
    name: 'Bada Chamach',
    hindiName: 'बड़ा चम्मच',
    capacityMl: 15,
    scaleLabel: '~15 ml/g',
    category: 'spoon',
    vaultKey: 'vessel-spoon',
    imageSearchQuery: 'tablespoon steel spoon',
  },
  {
    id: 'chhota_chamach',
    name: 'Chhota Chamach',
    hindiName: 'छोटा चम्मच',
    capacityMl: 5,
    scaleLabel: '~5 ml/g',
    category: 'spoon',
    vaultKey: 'vessel-spoon',
    imageSearchQuery: 'teaspoon steel spoon',
  },
];

export interface QuantifiedIngredient {
  name?: string;
  metricValue: number;
  metricUnit: 'ml' | 'g' | 'L' | 'count';
  densityGPerMl?: number;
  countUnit?: string;
}

const FRACTION_GLYPHS: [number, string][] = [
  [0.25, '¼'],
  [0.33, '⅓'],
  [0.5, '½'],
  [0.67, '⅔'],
  [0.75, '¾'],
];

function formatReadableNumber(value: number): string {
  if (value <= 0) return '0';
  if (value < 0.2) return '¼';

  const whole = Math.floor(value);
  const rem = value - whole;

  if (rem < 0.14) return `${whole}`;
  if (rem > 0.86) return `${whole + 1}`;

  let bestFrac = '';
  let bestDist = 1;
  for (const [f, glyph] of FRACTION_GLYPHS) {
    const d = Math.abs(rem - f);
    if (d < bestDist) {
      bestDist = d;
      bestFrac = glyph;
    }
  }
  return whole === 0 ? bestFrac : `${whole}${bestFrac}`;
}

export function formatScaledMetric(
  value: number,
  unit: 'ml' | 'g' | 'L' | 'count',
  countUnit?: string
): string {
  const clean =
    value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;

  if (unit === 'L') {
    const ml = value * 1000;
    return ml >= 1000 ? `${+(ml / 1000).toFixed(2)} L` : `${Math.round(ml)} ml`;
  }
  if (unit === 'ml') {
    return clean >= 1000 ? `${+(clean / 1000).toFixed(2)} L` : `${clean} ml`;
  }
  if (unit === 'g') {
    return clean >= 1000 ? `${+(clean / 1000).toFixed(2)} kg` : `${clean} g`;
  }
  const roundedCount = Math.max(1, Math.round(value * 2) / 2);
  return `${formatReadableNumber(roundedCount)} ${countUnit || 'pcs'}`;
}

type SmartKind = 'spoon_small' | 'solid_katori' | 'liquid';

function classifyIngredient(item: QuantifiedIngredient, scaledVal: number): SmartKind {
  const n = (item.name || '').toLowerCase();

  // Pure liquids (except tiny water splash <= 30 ml)
  if (item.metricUnit === 'L') return 'liquid';
  if (item.metricUnit === 'ml') {
    if (scaledVal <= 35) return 'spoon_small';
    return 'liquid';
  }

  // Fats, oils, spices, coffee, tea, small sugar/nuts always use spoons!
  if (
    /ghee|butter|oil|cardamom|elaichi|nutmeg|jaiphal|turmeric|haldi|salt|namak|cumin|jeera|hing|coffee|cocoa|tea|amla|pepper|oregano|soda|masala/.test(
      n
    )
  ) {
    return scaledVal >= 90 ? 'solid_katori' : 'spoon_small';
  }

  // Sugar / nuts / semolina in small amounts (<= 65 g) use Bade Chamach; bulk uses Katori/Cup
  if (/sugar|jaggery|gud|almond|cashew|raisin|peanut|sooji|semolina/.test(n) && scaledVal <= 65) {
    return 'spoon_small';
  }

  // Everything else solid (grated carrots, dal, rice, chickpeas, maida, curd, onion, tomato) -> Katori / Cup
  return 'solid_katori';
}

/**
 * Smart culinary pairing:
 * - Oils/Ghee/Spices/small sugars -> Bade Chamach (15 g/ml) or Chhota Chamach (5 g/ml).
 * - Solids/Grated veggies/Dal/Rice/Flour -> Katori (~150–180 g/ml) or Cup (never Steel Glass!).
 * - Liquids (Milk/Water/Buttermilk) -> User's selected "Mera Bartan" liquid vessel (+ Bottles).
 */
export function formatPairedMeasure(
  item: QuantifiedIngredient,
  selectedVessel: BartanVessel,
  scaleFactor: number
): { metric: string; household: string; paired: string } {
  const scaledVal = item.metricValue * scaleFactor;
  const metric = formatScaledMetric(scaledVal, item.metricUnit, item.countUnit);

  if (item.metricUnit === 'count') {
    const label =
      item.countUnit === 'ice cubes' ? 'chilled cubes' : 'pieces';
    return { metric, household: label, paired: `${metric} (${label})` };
  }

  const kind = classifyIngredient(item, scaledVal);

  // 1. Oils, ghee, spices, coffee, small sugar/nuts -> Chamach!
  if (kind === 'spoon_small') {
    if (scaledVal <= 12) {
      const tspCount = scaledVal / 5;
      const qtyStr = formatReadableNumber(tspCount);
      const unitLabel = tspCount > 1.25 ? 'Chhote Chamach' : 'Chhota Chamach';
      return {
        metric,
        household: `${qtyStr} ${unitLabel}`,
        paired: `${metric} (${qtyStr} ${unitLabel})`,
      };
    }
    const tbspCount = scaledVal / 15;
    const qtyStr = formatReadableNumber(tbspCount);
    const unitLabel = tbspCount > 1.25 ? 'Bade Chamach' : 'Bada Chamach';
    return {
      metric,
      household: `${qtyStr} ${unitLabel}`,
      paired: `${metric} (${qtyStr} ${unitLabel})`,
    };
  }

  // 2. Solids (Grated Carrots, Dal, Rice, Flour, Chickpeas, bulk Sugar) -> Katori / Cup (NEVER Steel Glass!)
  if (kind === 'solid_katori') {
    const n = (item.name || '').toLowerCase();
    // Pick katori if user selected one, else default sensible Medium Katori (~150–160 g effective)
    const katoriCap =
      selectedVessel.category === 'katori' ? selectedVessel.capacityMl : 160;
    const katoriName =
      selectedVessel.category === 'katori' ? selectedVessel.name : 'Katori';

    // Realistic household weight per katori for common Indian staples
    let gramsPerKatori = katoriCap;
    if (/carrot|gajar/.test(n)) gramsPerKatori = Math.round(katoriCap * 0.95); // grated packed ~150g per katori
    else if (/maida|flour|atta/.test(n)) gramsPerKatori = Math.round(katoriCap * 0.85);
    else if (/sugar|jaggery|gud/.test(n)) {
      const cups = scaledVal / 200;
      const qtyStr = formatReadableNumber(cups);
      const tbsp = Math.round(scaledVal / 15);
      return {
        metric,
        household: `${qtyStr} Cup`,
        paired: `${metric} (${qtyStr} Cup / ~${tbsp} Bade Chamach)`,
      };
    }

    const kCount = scaledVal / gramsPerKatori;
    const qtyStr = formatReadableNumber(kCount);
    const extraNote = /carrot|gajar/.test(n)
      ? ` (~${Math.max(1, Math.round(scaledVal / 95))} carrots)`
      : '';
    return {
      metric,
      household: `${qtyStr} ${katoriName}${extraNote}`,
      paired: `${metric} (${qtyStr} ${katoriName}${extraNote})`,
    };
  }

  // 3. Liquids (Milk, Water, Buttermilk, Decoction) -> User's chosen "Mera Bartan" vessel!
  const volumeMl = item.metricUnit === 'L' ? scaledVal * 1000 : scaledVal;
  const liquidVessel =
    selectedVessel.category === 'spoon'
      ? MERA_BARTAN_VESSELS.find((v) => v.id === 'steel_glass')!
      : selectedVessel;

  const vCount = volumeMl / liquidVessel.capacityMl;
  const qtyStr = formatReadableNumber(vCount);
  let household = `${qtyStr} ${liquidVessel.name}`;

  if (volumeMl >= 950 && volumeMl <= 1050) {
    household = `${qtyStr} ${liquidVessel.name} / 2 Bottles`;
  } else if (volumeMl >= 480 && volumeMl <= 520 && liquidVessel.id === 'steel_glass') {
    household = `${qtyStr} ${liquidVessel.name}`;
  }

  return {
    metric,
    household,
    paired: `${metric} (${household})`,
  };
}
