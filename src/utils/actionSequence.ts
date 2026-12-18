import {
  ActionKind,
  ActionUtensil,
  CookingStep,
  DishRecipe,
  IngredientItem,
  StageVesselKind,
  StepActionItem,
} from '../types/cooking';
import { BartanVessel } from './measurements';

/**
 * Picks the authentic dish-appropriate foreground cooking vessel for the 45° Hand-POV layer.
 */
export function resolveDishVessel(recipe: DishRecipe): StageVesselKind {
  const id = (recipe.id || '').toLowerCase();
  const nm = (recipe.name || '').toLowerCase();
  if (id.includes('chai') || nm.includes('chai') || nm.includes('tea')) return 'saucepan';
  if (
    id.includes('coffee') ||
    nm.includes('coffee') ||
    nm.includes('shake') ||
    nm.includes('lassi') ||
    recipe.tagline.toLowerCase().includes('chilled')
  ) {
    return 'glass';
  }
  if (
    id.includes('khichdi') ||
    nm.includes('khichdi') ||
    nm.includes('dal') ||
    nm.includes('soup') ||
    nm.includes('rice') ||
    nm.includes('pulao')
  ) {
    return 'handi';
  }
  return 'kadhai';
}

function resolveIngredientColor(ing: IngredientItem): string {
  const n = (ing.name || '').toLowerCase();
  if (/sugar|cheeni|salt|namak|milk powder|flour|maida|soda/.test(n)) return '#FAF6EE';
  if (/milk|doodh|cream|curd|dahi/.test(n)) return '#FBF7EE';
  if (/water|paani/.test(n)) return '#D9EDF5';
  if (/ghee|butter|oil|tel/.test(n)) return '#E8B647';
  if (/turmeric|haldi/.test(n)) return '#E0A124';
  if (/tea|patti/.test(n)) return '#3D2618';
  if (/coffee/.test(n)) return '#4A2B18';
  if (/cocoa/.test(n)) return '#52301C';
  if (/cardamom|elaichi|herb|oregano|coriander|dhaniya/.test(n)) return '#7D9256';
  if (/carrot|gajar/.test(n)) return '#D84E24';
  if (/onion|pyaaz/.test(n)) return '#B65D72';
  if (/tomato|tamatar/.test(n)) return '#C93F2B';
  if (/potato|aloo/.test(n)) return '#DFB873';
  if (/chana|chickpea|dal|moong|jeera|cumin/.test(n)) return '#C48A3B';
  if (/almond|cashew|nut|kaju|badam/.test(n)) return '#DEC49A';
  if (/cheese/.test(n)) return '#F5D67F';
  if (/ice/.test(n)) return '#E2F1F8';
  return '#D9A76A';
}

function classifyStepAction(
  ing: IngredientItem,
  selectedVessel: BartanVessel,
  scaledVal: number
): { action: ActionKind; utensil: ActionUtensil; rawCount: number; unitLabel: string } {
  const n = (ing.name || '').toLowerCase();

  // Liquids (including small water splashes <= 35 ml!)
  if (ing.metricUnit === 'L' || ing.metricUnit === 'ml') {
    const ml = ing.metricUnit === 'L' ? scaledVal * 1000 : scaledVal;
    const isOil = /oil|ghee|butter/.test(n);
    if (isOil) {
      const spoons = Math.max(1, Math.round(ml / 15));
      return {
        action: 'scoop_and_pour',
        utensil: 'bada_chamach',
        rawCount: spoons,
        unitLabel: spoons === 1 ? 'Bada Chamach' : 'Bade Chamach',
      };
    }
    if (ml <= 35) {
      const spoons = Math.max(1, Math.round(ml / 15));
      return {
        action: 'scoop_and_pour',
        utensil: 'bada_chamach',
        rawCount: spoons,
        unitLabel: spoons === 1 ? 'Bada Chamach' : 'Bade Chamach',
      };
    }
    const isBottle = ml >= 900;
    const cap = isBottle
      ? 500
      : selectedVessel.category === 'spoon'
      ? 250
      : selectedVessel.capacityMl;
    const cnt = Math.max(1, Math.round(ml / cap));
    const utensil: ActionUtensil = isBottle
      ? 'bottle'
      : selectedVessel.id === 'chay_cup'
      ? 'chay_cup'
      : selectedVessel.category === 'katori'
      ? 'katori'
      : 'steel_glass';
    const unitLabel = isBottle
      ? cnt === 1
        ? 'Bottle'
        : 'Bottles'
      : selectedVessel.category === 'spoon'
      ? cnt === 1
        ? 'Steel Glass'
        : 'Steel Glass'
      : selectedVessel.name;
    return { action: 'liquid_pour', utensil, rawCount: cnt, unitLabel };
  }

  // Sprinkle garnish / dry aromatics
  if (/cardamom|elaichi|almond|cashew|nut|raisin|oregano|chilli flake|pepper|jaiphal|coriander/.test(n)) {
    const cnt = Math.max(1, Math.min(3, Math.round(scaledVal / 5) || 1));
    return {
      action: 'sprinkle',
      utensil: 'chhota_chamach',
      rawCount: cnt,
      unitLabel: cnt === 1 ? 'Chhota Chamach' : 'Chhote Chamach',
    };
  }

  // Small fats, oil, ghee, tea leaves, sugar, spices, coffee -> exact spoon scoops!
  if (/ghee|butter|oil|salt|namak|turmeric|haldi|cumin|jeera|coffee|cocoa|tea|patti|masala/.test(n)) {
    if (scaledVal <= 12) {
      const cnt = Math.max(1, Math.round(scaledVal / 5));
      return {
        action: 'scoop_and_pour',
        utensil: 'chhota_chamach',
        rawCount: cnt,
        unitLabel: cnt === 1 ? 'Chhota Chamach' : 'Chhote Chamach',
      };
    }
    const cnt = Math.max(1, Math.round(scaledVal / 15));
    return {
      action: 'scoop_and_pour',
      utensil: 'bada_chamach',
      rawCount: cnt,
      unitLabel: cnt === 1 ? 'Bada Chamach' : 'Bade Chamach',
    };
  }

  // Sugar / jaggery (e.g., Masala Chai 20g -> 2 Chhote Chamach, 40g -> 4 Chhote Chamach!)
  if (/sugar|cheeni|jaggery|gud/.test(n)) {
    if (scaledVal <= 45) {
      const cnt = Math.max(1, Math.round(scaledVal / 10));
      return {
        action: 'scoop_and_pour',
        utensil: 'chhota_chamach',
        rawCount: cnt,
        unitLabel: cnt === 1 ? 'Chhota Chamach' : 'Chhote Chamach',
      };
    }
    const cnt = Math.max(1, Math.round(scaledVal / 35));
    return {
      action: 'scoop_and_pour',
      utensil: 'bada_chamach',
      rawCount: cnt,
      unitLabel: cnt === 1 ? 'Bada Chamach' : 'Bade Chamach',
    };
  }

  // Bulk solids (grated carrots, potatoes, onions, chickpeas, dal, rice, flour) -> katori scoops
  const katoriCap = selectedVessel.category === 'katori' ? selectedVessel.capacityMl : 160;
  const cnt = Math.max(1, Math.round(scaledVal / katoriCap));
  return {
    action: 'scoop_and_pour',
    utensil: 'katori',
    rawCount: cnt,
    unitLabel: selectedVessel.category === 'katori' ? selectedVessel.name : 'Katori',
  };
}

/**
 * Generates an exact quantity-matched `actionSequence` for ANY cooking step (seeded or custom).
 * Caps animated visual repetitions at 4 cycles while exposing `rawCount` for an accurate `×N` badge.
 */
export function buildStepActionSequence(
  recipe: DishRecipe,
  step: CookingStep,
  selectedVessel: BartanVessel,
  scaleFactor: number,
  appliedAlternatives: Record<string, { title: string; metricValue: number; metricUnit: 'ml' | 'g' | 'L' | 'count'; imageKey?: string; imageSearchQuery: string }> = {}
): StepActionItem[] {
  const vessel = resolveDishVessel(recipe);

  if (step.actionSequence && step.actionSequence.length > 0) {
    return step.actionSequence.map((item) => {
      const scaledRaw = Math.max(1, Math.round(item.count * scaleFactor));
      return {
        ...item,
        rawCount: scaledRaw,
        count: Math.min(4, scaledRaw),
        vessel: item.vessel || vessel,
      };
    });
  }

  const seq: StepActionItem[] = [];
  const usedIngs = step.ingredientIdsUsed
    .map((id) => recipe.ingredients.find((i) => i.id === id))
    .filter((x): x is IngredientItem => Boolean(x));

  for (const ing of usedIngs) {
    const swap = appliedAlternatives[ing.id];
    const effectiveName = swap ? swap.title : ing.name;
    const effectiveVal = (swap ? swap.metricValue : ing.metricValue) * scaleFactor;
    const effectiveUnit = swap ? swap.metricUnit : ing.metricUnit;
    const info = classifyStepAction(
      { ...ing, name: effectiveName, metricValue: effectiveVal, metricUnit: effectiveUnit },
      selectedVessel,
      effectiveVal
    );
    seq.push({
      ingredientId: ing.id,
      ingredient: effectiveName.split('(')[0].trim(),
      imageKey: swap?.imageKey || ing.imageKey,
      searchQuery: swap?.imageSearchQuery || ing.imageSearchQuery,
      utensil: info.utensil,
      rawCount: info.rawCount,
      count: Math.min(4, info.rawCount),
      unitLabel: info.unitLabel,
      action: info.action,
      color: resolveIngredientColor({ ...ing, name: effectiveName }),
      vessel,
    });
  }

  // Always transition cleanly into a smooth elliptical stir/roast phase inside the vessel
  seq.push({
    ingredient: recipe.name,
    utensil: 'ladle',
    rawCount: 1,
    count: 1,
    unitLabel: vessel === 'glass' ? 'Swirl & Blend' : 'Stir Gently',
    action: 'stir',
    color:
      recipe.id === 'gajar-ka-halwa'
        ? '#D64D24'
        : recipe.id === 'masala-chai'
        ? '#B87A48'
        : recipe.id === 'cold-coffee'
        ? '#B78458'
        : recipe.id === 'moong-dal-khichdi'
        ? '#DEB042'
        : '#C47A3B',
    vessel,
  });

  return seq;
}
