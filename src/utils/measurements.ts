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

export type MeasurementCategory =
  | 'liquid'
  | 'oil'
  | 'spice'
  | 'sugar'
  | 'flour'
  | 'carrot'
  | 'solid'
  | 'count';

export function inferMeasurementCategory(
  name: string,
  unit: 'ml' | 'g' | 'L' | 'count'
): MeasurementCategory {
  if (unit === 'count') return 'count';
  const n = (name || '').toLowerCase();

  if (unit === 'L') return 'liquid';
  if (unit === 'ml') {
    if (/oil|ghee|butter|juice|vinegar|extract/.test(n)) return 'oil';
    return 'liquid';
  }

  if (
    /ghee|butter|oil|cardamom|elaichi|nutmeg|jaiphal|turmeric|haldi|salt|namak|cumin|jeera|hing|coffee|cocoa|tea|amla|pepper|oregano|soda|masala|chilli|chili|ajwain|coriander powder|dhania powder|kasuri/.test(
      n
    )
  ) {
    return /ghee|butter|oil/.test(n) ? 'oil' : 'spice';
  }

  if (/sugar|jaggery|gud|honey/.test(n)) return 'sugar';
  if (/carrot|gajar/.test(n)) return 'carrot';
  if (/maida|flour|atta|besan|sattu|sooji|semolina/.test(n)) return 'flour';

  // Paneer, tofu, curd, dahi, dal, rice, chickpeas, onion, tomato, capsicum, potato -> deterministic solid!
  return 'solid';
}

/**
 * Single deterministic household unit converter.
 * Identical (amount, unit, category, vessel) ALWAYS produces the exact same string
 * — e.g. 200 g Paneer and 200 g Firm Tofu both map deterministically to "1¼ Katori".
 */
export function formatHouseholdUnit(
  amount: number,
  unit: 'ml' | 'g' | 'L' | 'count',
  category: MeasurementCategory,
  vessel: BartanVessel,
  opts?: { countUnit?: string; nameHint?: string }
): string {
  if (unit === 'count' || category === 'count') {
    if (opts?.countUnit === 'ice cubes') return 'chilled cubes';
    return opts?.countUnit || 'pieces';
  }

  // Normalize tiny liquid splashes (<= 35 ml) & oils/spices/small sugar -> spoons
  const isSpoonScale =
    category === 'oil' ||
    category === 'spice' ||
    (category === 'sugar' && amount <= 65) ||
    (category === 'flour' && amount <= 45) ||
    (category === 'liquid' && unit === 'ml' && amount <= 35) ||
    (category === 'solid' && /paste|garlic|ginger/.test((opts?.nameHint || '').toLowerCase()) && amount <= 35);

  if (isSpoonScale && amount < 90) {
    if (amount <= 12) {
      const tspCount = amount / 5;
      const qtyStr = formatReadableNumber(tspCount);
      return `${qtyStr} ${tspCount > 1.25 ? 'Chhote Chamach' : 'Chhota Chamach'}`;
    }
    const tbspCount = amount / 15;
    const qtyStr = formatReadableNumber(tbspCount);
    return `${qtyStr} ${tbspCount > 1.25 ? 'Bade Chamach' : 'Bada Chamach'}`;
  }

  // Bulk sugar -> Cup / Chamach
  if (category === 'sugar') {
    const cups = amount / 200;
    const qtyStr = formatReadableNumber(cups);
    const tbsp = Math.round(amount / 15);
    return `${qtyStr} Cup / ~${tbsp} Bade Chamach`;
  }

  // Liquids -> User's selected liquid vessel (fallback to Steel Glass if spoon is selected)
  if (category === 'liquid') {
    const volumeMl = unit === 'L' ? amount * 1000 : amount;
    const liquidVessel =
      vessel.category === 'spoon'
        ? MERA_BARTAN_VESSELS.find((v) => v.id === 'steel_glass')!
        : vessel;
    const vCount = volumeMl / liquidVessel.capacityMl;
    const qtyStr = formatReadableNumber(vCount);
    if (volumeMl >= 950 && volumeMl <= 1050) {
      return `${qtyStr} ${liquidVessel.name} / 2 Bottles`;
    }
    return `${qtyStr} ${liquidVessel.name}`;
  }

  // Solids (Paneer, Tofu, Dal, Rice, Curd, Veggies, Flours) -> deterministic Katori!
  const katoriCap = vessel.category === 'katori' ? vessel.capacityMl : 160;
  const katoriName = vessel.category === 'katori' ? vessel.name : 'Katori';

  // Category-only divisor (never dependent on arbitrary ingredient name tweaks!)
  let gramsPerKatori = katoriCap;
  if (category === 'carrot') gramsPerKatori = Math.round(katoriCap * 0.95);
  else if (category === 'flour') gramsPerKatori = Math.round(katoriCap * 0.85);

  const kCount = amount / gramsPerKatori;
  const qtyStr = formatReadableNumber(kCount);
  const extraNote =
    category === 'carrot' ? ` (~${Math.max(1, Math.round(amount / 95))} carrots)` : '';
  return `${qtyStr} ${katoriName}${extraNote}`;
}

/**
 * Smart culinary pairing built on the deterministic `formatHouseholdUnit`:
 * - Oils/Ghee/Spices/small sugars -> Bade Chamach (15 g/ml) or Chhota Chamach (5 g/ml).
 * - Solids (Paneer, Tofu, Veggies, Dal, Rice, Flour, Curd) -> deterministic Katori (~160 g default).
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

  const category = inferMeasurementCategory(item.name || '', item.metricUnit);
  const household = formatHouseholdUnit(scaledVal, item.metricUnit, category, selectedVessel, {
    countUnit: item.countUnit,
    nameHint: item.name,
  });

  return {
    metric,
    household,
    paired: `${metric} (${household})`,
  };
}
