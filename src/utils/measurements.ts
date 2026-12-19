export type VesselId =
  | 'chhoti_katori'
  | 'medium_katori'
  | 'steel_glass'
  | 'chay_cup'
  | 'bada_chamach'
  | 'chhota_chamach';

export type MeasurementCategory =
  | 'liquid'
  | 'oil'
  | 'spice'
  | 'sugar'
  | 'flour'
  | 'carrot'
  | 'solid'
  | 'count';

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

export interface QuantifiedIngredient {
  name?: string;
  metricValue: number;
  metricUnit: 'ml' | 'g' | 'L' | 'count';
  densityGPerMl?: number;
  countUnit?: string;
}

import {
  MERA_BARTAN_VESSELS as RAW_VESSELS,
  formatReadableNumber,
  formatScaledMetric,
  inferMeasurementCategory,
  formatHouseholdUnit as RAW_FORMAT_HOUSEHOLD,
  formatPairedMeasure as RAW_FORMAT_PAIRED,
} from './units';

export const MERA_BARTAN_VESSELS = RAW_VESSELS as BartanVessel[];

export function formatHouseholdUnit(
  amount: number,
  unit: 'ml' | 'g' | 'L' | 'count',
  category: MeasurementCategory,
  vessel: BartanVessel,
  opts?: { countUnit?: string; nameHint?: string }
): string {
  return RAW_FORMAT_HOUSEHOLD(amount, unit, category, vessel, opts);
}

export function formatPairedMeasure(
  item: QuantifiedIngredient,
  selectedVessel: BartanVessel,
  scaleFactor = 1
): { metric: string; household: string; paired: string } {
  return RAW_FORMAT_PAIRED(item, selectedVessel, scaleFactor);
}

export { formatReadableNumber, formatScaledMetric, inferMeasurementCategory };
