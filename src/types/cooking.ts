import { BartanVessel } from '../utils/measurements';

export type VisemeType =
  | 'rest'
  | 'closed_mbp'
  | 'slight'
  | 'open_ah'
  | 'wide_ee'
  | 'round_oo';

export type CharacterAction =
  | 'greet_explain'
  | 'intro_show_lists'
  | 'measure_half_spoon'
  | 'measure_one_spoon'
  | 'measure_two_spoons'
  | 'measure_pinch'
  | 'measure_cup'
  | 'rinse_drain'
  | 'froth_whisk'
  | 'pour_stream'
  | 'stir_simmer'
  | 'saute_toss'
  | 'tadka_temper'
  | 'check_consistency'
  | 'taste_finish'
  | 'alternative_callout';

export type VisualCueKind =
  | 'foam_thickness'
  | 'ice_layer'
  | 'rinse_clarity'
  | 'knuckle_water'
  | 'ribbon_drop'
  | 'tadka_crackle'
  | 'simmer_color'
  | 'roast_golden';

export interface MediaAsset {
  url: string | null;
  source: string;
  attribution: string;
  pageUrl?: string;
  status: 'verified_vault' | 'live_fetched' | 'parent_fallback' | 'pending_verification';
}

export interface StepBeat {
  atRatio: number;
  action: CharacterAction;
  gestureBadgeHi?: string;
  ingredientRefId?: string;
}

export interface IngredientAlternative {
  id: string;
  title: string;
  hindiTitle: string;
  metricValue: number;
  metricUnit: 'ml' | 'g' | 'L' | 'count';
  densityGPerMl?: number;
  countUnit?: string;
  stepAdaptation: string;
  hindiAdaptation: string;
  voiceDevanagari: string;
  voiceHinglish: string;
  imageKey?: string;
  imageSearchQuery: string;
}

export interface IngredientItem {
  id: string;
  name: string;
  hindiName: string;
  metricValue: number;
  metricUnit: 'ml' | 'g' | 'L' | 'count';
  densityGPerMl?: number;
  countUnit?: string;
  linkedStepId: string;
  imageKey: string;
  imageSearchQuery: string;
  alternatives: IngredientAlternative[];
}

export interface VoiceScript {
  audioAssetKey: string;
  devanagari: string;
  hinglish: string;
  englishMeaning: string;
  customAudioUrl?: string;
}

export interface PanCheckpointRubric {
  moistureTarget: 'dry' | 'reduced' | 'creamy' | 'frothy' | 'golden' | 'simmering';
  targetColorRgb: [number, number, number];
  readyVerdict: string;
  waitVerdict: string;
  readyHindi: string;
  waitHindi: string;
}

export type ActionKind = 'scoop_and_pour' | 'liquid_pour' | 'stir' | 'sprinkle';
export type ActionUtensil =
  | 'chhota_chamach'
  | 'bada_chamach'
  | 'katori'
  | 'steel_glass'
  | 'chay_cup'
  | 'bottle'
  | 'ladle';
export type StageVesselKind = 'saucepan' | 'kadhai' | 'glass' | 'handi';

export interface StepActionItem {
  ingredientId?: string;
  ingredient: string;
  imageKey?: string;
  searchQuery?: string;
  utensil: ActionUtensil;
  count: number;
  rawCount?: number;
  unitLabel: string;
  action: ActionKind;
  color: string;
  vessel: StageVesselKind;
}

export interface CookingStep {
  id: string;
  stepNumber: number;
  title: string;
  hindiTitle: string;
  action: CharacterAction;
  beats?: StepBeat[];
  actionSequence?: StepActionItem[];
  ingredientIdsUsed: string[];
  imageKey: string;
  imageSearchQuery: string;
  parentIngredientKey?: string;
  visualCue: {
    label: string;
    hindiLabel: string;
    checkpointText: string;
    kind: VisualCueKind;
  };
  panRubric: PanCheckpointRubric;
  voice: VoiceScript;
  durationMs: number;
}

export interface SareeTheme {
  base: string;
  shade: string;
  border: string;
  blouse: string;
}

export interface DishRecipe {
  id: string;
  cuisine: 'Indian' | 'Italian' | 'Asian' | 'International';
  name: string;
  hindiName: string;
  tagline: string;
  prepTime: string;
  prepMinutes?: number;
  baseServings: number;
  heroImageKey: string;
  imageSearchQuery: string;
  sareeTheme: SareeTheme;
  introVoice: VoiceScript;
  ingredients: IngredientItem[];
  steps: CookingStep[];
  sourceType?:
    | 'verified_seed'
    | 'classic_curated'
    | 'aws_lambda'
    | 'themealdb'
    | 'smart_local'
    | 'local_fallback';
}

export interface CheckPanResult {
  status: 'ready' | 'wait';
  verdict: string;
  verdictHindi: string;
  metrics: {
    moistureSheenPct: number;
    colorMatchPct: number;
    brightnessDelta: number;
  };
  engineLabel: string;
}

export type VoiceTier = 'Real Recording' | 'Cloud Neural' | 'Browser Fallback';
export type VoiceEngine = 'Real MP3' | 'Cloud Neural' | 'Browser TTS';
export type VoiceStatus = 'Ready' | 'Speaking' | 'Paused' | 'Blocked' | 'Error';
export type HostGesture = 'idle' | 'talk' | 'point-left' | 'point-right' | 'cook';
export type VoiceStyle = 'warm_creator' | 'crisp_quick';
export type CloudTtsProvider = 'polly_kajal' | 'sarvam' | 'elevenlabs';

export interface CueSegment {
  id: string;
  sceneIndex: number;
  kind: 'intro' | 'ingredient' | 'substitute' | 'step' | 'serve';
  subtitleHi: string;
  subtitleEn: string;
  spokenText: string;
  audioKey: string;
  activeIngredientId: string | null;
  activeSubstituteId?: string | null;
  gesture: HostGesture;
  estDurationMs: number;
}

export interface AwsConfigState {
  recipeApiUrl: string;
  checkPanApiUrl: string;
  cloudFrontMediaUrl: string;
  s3AudioBaseUrl: string;
  cloudTtsProxyUrl?: string;
  cloudTtsProvider?: CloudTtsProvider;
  pexelsApiKey: string;
  unsplashAccessKey: string;
  voiceMode: 'human_s3_only' | 'auto_hindi_woman' | 'sarvam_bulbul';
  voiceStyle?: VoiceStyle;
  preferredBrowserVoiceURI?: string;
  speechRate: number;
  sarvamApiKey?: string;
  sarvamSpeaker?: 'anushka' | 'manisha' | 'vidya';
}

export type { BartanVessel };
