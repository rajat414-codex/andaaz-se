export type AppRoute =
  | { view: 'home' }
  | { view: 'dashboard' }
  | { view: 'explore' }
  | { view: 'record'; initialTab?: 'audio' | 'video' }
  | { view: 'recipe'; recipeId: string; justGenerated?: boolean }
  | { view: 'cook'; recipeId: string };

export interface HeirloomIngredient {
  id: string;
  label: string;
  metricQty: number;
  metricUnit: 'g' | 'ml' | 'tbsp' | 'tsp' | 'pcs';
  householdNote: string; // e.g., "3 katori", "2 steel glass", "4 bade chamach"
  displayText: string; // e.g., "500g fresh red winter carrots (grated)"
  shortText: string; // e.g., "500g Grated carrots"
  swapTip?: string;
}

export interface HeirloomStep {
  id: string;
  stepNumber: number;
  title: string;
  instruction: string;
  hindiVoice: string;
  hinglishVoice: string;
  timerSeconds: number;
  photo: string;
  importantCue: string;
  familyTip: string;
  ingredientIds: string[];
  summaryLabel: string;
}

export interface HeirloomRecipe {
  id: string;
  title: string;
  shortTitle: string;
  categoryEyebrow: string;
  categoryLabel: string; // e.g. "Winter Dessert", "Winter Classic", "Festive Sweet", "Breakfast"
  regionalStyle: string; // e.g. "Punjabi Style", "North Indian", "Traditional"
  sourceLabel: string; // e.g. "Dadi's Kitchen", "Nani's Recipe"
  recordedBy: string;
  spokenBy: string;
  description: string;
  prepTime: string;
  cookTime: string;
  totalTimeLabel: string;
  baseServings: number;
  servingsRangeLabel: string;
  familyStyle: string;
  heroPhoto: string;
  cookingPhoto: string;
  seasonal?: boolean;
  saved?: boolean;
  ingredients: HeirloomIngredient[];
  steps: HeirloomStep[];
  aiCues: {
    technique: string;
    visualCue: string;
    texture: string;
    familyTip: string;
  };
  familyNotes: string;
}
