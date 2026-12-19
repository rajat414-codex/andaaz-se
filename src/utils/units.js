/**
 * Canonical Deterministic Unit & Household Conversion Engine (`src/utils/units.js`).
 *
 * Strict rules:
 * - Oils, ghee, butter, small spices, salt, small sugar (<=65 g), small flour/besan/sattu (<=45 g):
 *   ALWAYS `chhota chamach` (5 ml/g) or `bada chamach` (15 ml/g) — NEVER steel glass.
 * - Solids / grains / grated veggies / paneer / tofu / curd:
 *   Base `160 g = 1 Medium Katori` (`120 g = 1 Chhoti Katori`) so `200 g paneer` and
 *   `200 g firm tofu` ALWAYS display identical `1¼ Medium Katori`!
 * - Liquids (milk, water, buttermilk, juice):
 *   Calibrated to selected Mera Bartan vessel (`Steel Glass 250 ml`, `Chay Cup 150 ml`,
 *   `Medium Katori 180 ml`, `Chhoti Katori 120 ml`, plus `Bottle 500 ml / 1 L` callouts).
 */

export const MERA_BARTAN_VESSELS = [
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

const FRACTION_GLYPHS = [
  [0.25, '¼'],
  [0.33, '⅓'],
  [0.5, '½'],
  [0.67, '⅔'],
  [0.75, '¾'],
];

export function formatReadableNumber(value) {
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

export function formatScaledMetric(value, unit, countUnit) {
  const clean = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;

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

export function inferMeasurementCategory(name, unit) {
  if (unit === 'count') return 'count';
  const n = String(name || '').toLowerCase();

  if (unit === 'L') return 'liquid';
  if (unit === 'ml') {
    if (/oil|ghee|butter|juice|vinegar|extract/.test(n)) return 'oil';
    return 'liquid';
  }

  if (
    /ghee|butter|oil|cardamom|elaichi|nutmeg|jaiphal|turmeric|haldi|salt|namak|cumin|jeera|hing|coffee|cocoa|tea|amla|pepper|oregano|soda|masala|chilli|chili|ajwain|coriander powder|dhania powder|kasuri|amchur/.test(
      n
    )
  ) {
    return /ghee|butter|oil/.test(n) ? 'oil' : 'spice';
  }

  if (/sugar|jaggery|gud|honey/.test(n)) return 'sugar';
  if (/carrot|gajar/.test(n)) return 'carrot';
  if (/maida|flour|atta|besan|sattu|sooji|semolina/.test(n)) return 'flour';

  return 'solid';
}

export function formatHouseholdUnit(amount, unit, category, vessel, opts = {}) {
  const safeVessel =
    vessel || MERA_BARTAN_VESSELS.find((v) => v.id === 'steel_glass') || MERA_BARTAN_VESSELS[2];

  if (unit === 'count' || category === 'count') {
    if (opts.countUnit === 'ice cubes') return 'chilled cubes';
    return opts.countUnit || 'pieces';
  }

  const nameHint = String(opts.nameHint || '').toLowerCase();
  const isSpoonScale =
    category === 'oil' ||
    category === 'spice' ||
    (category === 'sugar' && amount <= 65) ||
    (category === 'flour' && amount <= 45) ||
    (category === 'liquid' && unit === 'ml' && amount <= 35) ||
    (category === 'solid' && /paste|garlic|ginger/.test(nameHint) && amount <= 35);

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

  if (category === 'sugar') {
    const cups = amount / 200;
    const qtyStr = formatReadableNumber(cups);
    const tbsp = Math.round(amount / 15);
    return `${qtyStr} Cup / ~${tbsp} Bade Chamach`;
  }

  if (category === 'liquid') {
    const volumeMl = unit === 'L' ? amount * 1000 : amount;
    const liquidVessel =
      safeVessel.category === 'spoon'
        ? MERA_BARTAN_VESSELS.find((v) => v.id === 'steel_glass')
        : safeVessel;
    const vCount = volumeMl / liquidVessel.capacityMl;
    const qtyStr = formatReadableNumber(vCount);
    if (volumeMl >= 950 && volumeMl <= 1050) {
      return `${qtyStr} ${liquidVessel.name} / 2 Bottles`;
    }
    if (volumeMl >= 480 && volumeMl <= 520 && liquidVessel.id !== 'steel_glass') {
      return `${qtyStr} ${liquidVessel.name} / 1 Bottle`;
    }
    return `${qtyStr} ${liquidVessel.name}`;
  }

  // Deterministic solid Katori base:
  // Chhoti Katori = 120 g, Medium Katori (default for solids!) = 160 g
  const useChhoti = safeVessel.id === 'chhoti_katori';
  const katoriBase = useChhoti ? 120 : 160;
  const katoriName = useChhoti ? 'Chhoti Katori' : 'Medium Katori';

  let gramsPerKatori = katoriBase;
  if (category === 'carrot') gramsPerKatori = Math.round(katoriBase * 0.95);
  else if (category === 'flour') gramsPerKatori = Math.round(katoriBase * 0.85);

  const kCount = amount / gramsPerKatori;
  const qtyStr = formatReadableNumber(kCount);
  const extraNote =
    category === 'carrot' ? ` (~${Math.max(1, Math.round(amount / 95))} carrots)` : '';
  return `${qtyStr} ${katoriName}${extraNote}`;
}

export function formatPairedMeasure(item, selectedVessel, scaleFactor = 1) {
  const scaledVal = item.metricValue * scaleFactor;
  const metric = formatScaledMetric(scaledVal, item.metricUnit, item.countUnit);

  if (item.metricUnit === 'count') {
    const label = item.countUnit === 'ice cubes' ? 'chilled cubes' : 'pieces';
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
