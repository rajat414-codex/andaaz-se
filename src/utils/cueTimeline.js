/**
 * Single-Source-of-Truth Cue Timeline (`src/utils/cueTimeline.js`).
 *
 * Breaks every scene (Intro, Ingredients & Swaps, Cooking Steps, Serve) into ordered
 * `CueSegment` objects so audio, subtitles, active ingredient row highlight, substitute
 * focus, and host hand gesture ALWAYS stay 100% locked together!
 */
import { formatPairedMeasure } from './units';

/**
 * @param {any} recipe
 * @param {number} sceneIndex - 0 = Intro, 1 = Ingredients & Swaps, 2..N+1 = Steps, N+2 = Serve
 * @param {Record<string, any>} activeSwaps
 * @param {any} vessel
 * @param {number} scaleFactor
 * @param {number} [paceMult=1]
 * @returns {Array<{
 *   id: string;
 *   sceneIndex: number;
 *   kind: 'intro' | 'ingredient' | 'substitute' | 'step' | 'serve';
 *   subtitleHi: string;
 *   subtitleEn: string;
 *   spokenText: string;
 *   audioKey: string;
 *   activeIngredientId: string | null;
 *   activeSubstituteId?: string | null;
 *   gesture: 'idle' | 'talk' | 'point-left' | 'point-right' | 'cook';
 *   estDurationMs: number;
 * }>}
 */
export function buildCueQueue(
  recipe,
  sceneIndex,
  activeSwaps = {},
  vessel,
  scaleFactor = 1,
  paceMult = 1
) {
  if (!recipe) return [];
  const mult = Number.isFinite(paceMult) && paceMult > 0 ? paceMult : 1;
  const steps = Array.isArray(recipe.steps) ? recipe.steps : [];
  const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  const serveIndex = steps.length + 2;

  // SCENE 0 — Intro greeting
  if (sceneIndex === 0) {
    return [
      {
        id: 'intro-0',
        sceneIndex: 0,
        kind: 'intro',
        subtitleHi: `नमस्ते! आज हम बनाएंगे ${recipe.hindiName || recipe.name}।`,
        subtitleEn: `${recipe.name} — ${recipe.tagline || 'Exact metric + household guide.'}`,
        spokenText: `नमस्ते! आज हम बनाएंगे ${recipe.hindiName || recipe.name}। चलिए, बिना अंदाज़े के परफ़ेक्ट रेसिपी बनाते हैं।`,
        audioKey: 'scene-0-intro',
        activeIngredientId: null,
        activeSubstituteId: null,
        gesture: 'talk',
        estDurationMs: Math.round(3600 * mult),
      },
    ];
  }

  // SCENE 1 — Ingredients & Substitutes (every single row highlighted atomically!)
  if (sceneIndex === 1) {
    const cues = [
      {
        id: 'ing-opener',
        sceneIndex: 1,
        kind: 'intro',
        subtitleHi: recipe.introVoice?.devanagari || 'चलिए, पहले सारे सामान का सटीक नाप देख लेते हैं।',
        subtitleEn:
          recipe.introVoice?.englishMeaning ||
          `Let's check all ${ingredients.length} ingredients with exact metric and household units.`,
        spokenText: 'चलिए, पहले बाईं तरफ़ हर सामान का सटीक नाप देख लेते हैं।',
        audioKey: 'scene-1-opener',
        activeIngredientId: ingredients[0]?.id || null,
        activeSubstituteId: null,
        gesture: 'point-left',
        estDurationMs: Math.round(2800 * mult),
      },
    ];

    ingredients.forEach((ing, idx) => {
      const applied = activeSwaps[ing.id];
      const displayName = applied ? applied.title : ing.name;
      const hiName = applied ? applied.hindiTitle || applied.title : ing.hindiName || ing.name;
      const calc = applied
        ? formatPairedMeasure({ ...applied, name: applied.title }, vessel, scaleFactor)
        : formatPairedMeasure(ing, vessel, scaleFactor);

      const cleanSpokenHouse = calc.household.replace(/\s*\([^)]*\)/g, '').trim();
      cues.push({
        id: `ing-${idx}`,
        sceneIndex: 1,
        kind: 'ingredient',
        subtitleHi: `${hiName} — ${calc.metric} (${calc.household})`,
        subtitleEn: `${displayName}: ${calc.metric} · ${calc.household}`,
        spokenText: `${hiName}, ${calc.metric} (${cleanSpokenHouse})`,
        audioKey: `scene-1-ing-${idx}`,
        activeIngredientId: ing.id,
        activeSubstituteId: null,
        gesture: 'point-left',
        estDurationMs: Math.round(3000 * mult),
      });

      const primaryAlt = ing.alternatives?.[0];
      if (primaryAlt && (idx < 2 || activeSwaps[ing.id])) {
        const altCalc = formatPairedMeasure(
          { ...primaryAlt, name: primaryAlt.title },
          vessel,
          scaleFactor
        );
        cues.push({
          id: `sub-${idx}`,
          sceneIndex: 1,
          kind: 'substitute',
          subtitleHi: `${ing.hindiName || ing.name} नहीं है? तो ${primaryAlt.hindiTitle || primaryAlt.title} (${altCalc.metric} · ${altCalc.household}) इस्तेमाल करें।`,
          subtitleEn: `Missing ${ing.name.split('(')[0].trim()}? Swap with ${primaryAlt.title} (${altCalc.metric} · ${altCalc.household}).`,
          spokenText:
            primaryAlt.voiceDevanagari ||
            `अगर ${hiName} नहीं है, तो ${primaryAlt.hindiTitle || primaryAlt.title} ${altCalc.metric} (${altCalc.household}) डालें।`,
          audioKey: `scene-1-sub-${idx}`,
          activeIngredientId: ing.id,
          activeSubstituteId: primaryAlt.id,
          gesture: 'point-right',
          estDurationMs: Math.round(3600 * mult),
        });
      }
    });

    return cues;
  }

  // SCENE 2..N+1 — Detailed Step-by-Step Cooking
  if (sceneIndex >= 2 && sceneIndex < serveIndex) {
    const stepIdx = sceneIndex - 2;
    const step = steps[stepIdx];
    if (!step) return [];

    const primaryIngId =
      step.ingredientIdsUsed?.[0] || ingredients[0]?.id || null;

    const cues = [
      {
        id: `step-${stepIdx}`,
        sceneIndex,
        kind: 'step',
        subtitleHi: step.voice?.devanagari || step.hindiTitle || step.title,
        subtitleEn: step.voice?.englishMeaning || step.title,
        spokenText: step.voice?.devanagari || step.hindiTitle || step.title,
        audioKey: `scene-${sceneIndex}-step`,
        activeIngredientId: primaryIngId,
        activeSubstituteId: null,
        gesture: 'cook',
        estDurationMs: Math.round(Math.max(5500, step.durationMs || 7000) * mult),
      },
    ];

    if (step.visualCue?.label) {
      cues.push({
        id: `step-${stepIdx}-check`,
        sceneIndex,
        kind: 'step',
        subtitleHi: step.visualCue.hindiLabel || `चेकपॉइंट: ${step.visualCue.label}`,
        subtitleEn: `Visual Checkpoint: ${step.visualCue.label}`,
        spokenText:
          step.visualCue.hindiLabel ||
          `दाईं तरफ़ फोटो से मिलाएं, ${step.visualCue.label}`,
        audioKey: `scene-${sceneIndex}-check`,
        activeIngredientId: primaryIngId,
        activeSubstituteId: null,
        gesture: 'point-right',
        estDurationMs: Math.round(3400 * mult),
      });
    }

    return cues;
  }

  // FINAL SERVE SCENE
  return [
    {
      id: 'serve-0',
      sceneIndex: serveIndex,
      kind: 'serve',
      subtitleHi: `गरमागरम ${recipe.hindiName || recipe.name} तैयार है! परोसिए और आनंद लीजिए।`,
      subtitleEn: `${recipe.name} is ready — serve warm and enjoy!`,
      spokenText: `वाह! गरमागरम ${recipe.hindiName || recipe.name} तैयार है! परोसिए और आनंद लीजिए।`,
      audioKey: `scene-${serveIndex}-serve`,
      activeIngredientId: null,
      activeSubstituteId: null,
      gesture: 'talk',
      estDurationMs: Math.round(4200 * mult),
    },
  ];
}
