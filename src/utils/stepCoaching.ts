import { CookingStep, DishRecipe } from '../types/cooking';

export type HeatLevel = 'low' | 'medium' | 'high';

export interface StepCoachingMeta {
  heatLevel: HeatLevel;
  heatLabel: string;
  checkpointPrompt: string;
  microTipQuestion: string;
  microTipAnswer: string;
}

export function getDishStudioTheme(recipe: DishRecipe): {
  bg: string;
  accentHex: string;
  label: string;
} {
  const id = (recipe.id || '').toLowerCase();
  const nm = (recipe.name || '').toLowerCase();
  if (/coffee|chai|shake|cocoa/.test(id + nm)) {
    return {
      bg: 'radial-gradient(ellipse 72% 72% at 50% 40%, #4E3426 0%, #2B1D16 58%, #1A110C 100%)',
      accentHex: '#E3A02E',
      label: 'Roasted Coffee-Umber',
    };
  }
  if (/khichdi|dal|jeera|saag|spinach|palak|rice/.test(id + nm)) {
    return {
      bg: 'radial-gradient(ellipse 72% 72% at 50% 40%, #354D3E 0%, #1F2F25 58%, #141E18 100%)',
      accentHex: '#D8B15B',
      label: 'Cardamom-Sage',
    };
  }
  return {
    bg: 'radial-gradient(ellipse 72% 72% at 50% 40%, #583124 0%, #341E17 58%, #1D100C 100%)',
    accentHex: '#E3A02E',
    label: 'Spiced Terracotta-Espresso',
  };
}

export function deriveStepCoaching(step: CookingStep, recipe: DishRecipe): StepCoachingMeta {
  const txt = `${step.title} ${step.visualCue.label} ${step.visualCue.checkpointText}`.toLowerCase();
  const isCold = /cold coffee|iced|shake|lassi|soda/.test(recipe.id + recipe.name.toLowerCase());

  let heatLevel: HeatLevel = 'medium';
  let heatLabel = 'Medium Flame';
  if (isCold) {
    heatLevel = 'low';
    heatLabel = 'No Heat · Chilled';
  } else if (/simmer|low|slow|gentle|steam|rest|whisk|marinate|rinse|soak/.test(txt)) {
    heatLevel = 'low';
    heatLabel = 'Low Flame';
  } else if (/sear|char|boil|crackle|high|tadka|fry|crisp|golden/.test(txt)) {
    heatLevel = 'high';
    heatLabel = 'Med-High Flame';
  }

  let checkpointPrompt = `Quick Check: ${step.visualCue.label}?`;
  if (checkpointPrompt.length > 64) {
    checkpointPrompt = `Quick Check: Ready before next step?`;
  }

  let microTipQuestion = 'Why this flame level?';
  let microTipAnswer =
    'Steady heat keeps sugars and spices fragrant without scorching the base of the pan.';

  if (isCold) {
    microTipQuestion = 'How to get thicker café foam?';
    microTipAnswer = 'Use warm water (not boiling) and whisk coffee-sugar vigorously for 60–90 seconds until pale ribbon peaks form.';
  } else if (/stick|burn|char|sear/.test(txt)) {
    microTipQuestion = 'How to fix if it sticks?';
    microTipAnswer = 'Lower flame immediately, splash 15 ml (1 bada chamach) warm water or ghee along the pan edges, and scrape gently with a flat spatula.';
  } else if (/milk|doodh|simmer|reduce/.test(txt)) {
    microTipQuestion = 'Why low flame here?';
    microTipAnswer = 'Gentle simmering lets solids absorb milk naturally and prevents milk solids from scorching at the bottom.';
  } else if (/tadka|jeera|cumin|chilli|garlic/.test(txt)) {
    microTipQuestion = 'Common mistake to avoid?';
    microTipAnswer = 'Always lower or turn off flame before adding Kashmiri chilli powder so it stays ruby-red instead of turning bitter.';
  } else if (/paneer|tofu|coat|marinade/.test(txt)) {
    microTipQuestion = 'Why rest after coating?';
    microTipAnswer = 'Even 15 mins lets hung curd and roasted besan bond to cubes so masala doesn’t slide off on the hot tawa.';
  } else if (/rinse|soak|drain|wash/.test(txt)) {
    microTipQuestion = 'Why rinse till clear?';
    microTipAnswer = 'Washing away excess surface starch keeps grains separate, fluffy, and never gluey.';
  }

  return {
    heatLevel,
    heatLabel,
    checkpointPrompt,
    microTipQuestion,
    microTipAnswer,
  };
}
