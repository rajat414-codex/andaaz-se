import seedRecipes from '../data/seedRecipes.json';
import { CLASSIC_RECIPES, matchClassicRecipe } from '../data/classicRecipes';

/**
 * 3-Tier Never-Fail Recipe Engine (`src/services/recipeApi.js`):
 *  - Tier 1: 10 Curated Authentic Seed Dishes (exact metric + Mera Bartan).
 *  - Tier 2: Live AWS Lambda / AI Endpoint (strict JSON validation) + free TheMealDB fallback.
 *  - Tier 3: Smart Local Ingredient & Method Composer (zero-config fallback for any free-text dish).
 */

const FORBIDDEN_PLACEHOLDERS = [
  'main base',
  'core base',
  'basic spices',
  'sample',
  'ingredient 1',
  'placeholder',
];

/**
 * Strict schema guard for Tier 2 AWS Lambda / LLM JSON responses.
 */
export function validateRecipeSchema(recipe) {
  if (!recipe || typeof recipe !== 'object') return false;
  if (!recipe.name || !Array.isArray(recipe.ingredients) || recipe.ingredients.length < 2) {
    return false;
  }
  if (!Array.isArray(recipe.steps) || recipe.steps.length < 2) return false;

  for (const ing of recipe.ingredients) {
    const nm = String(ing.name || '').toLowerCase();
    if (!nm || FORBIDDEN_PLACEHOLDERS.some((p) => nm.includes(p))) return false;
    if (typeof ing.metricValue !== 'number' || ing.metricValue <= 0) return false;
    if (!['ml', 'g', 'L', 'count'].includes(ing.metricUnit)) return false;
    if (!ing.imageSearchQuery) return false;
  }
  return true;
}

export function getSeedRecipes() {
  return seedRecipes;
}

export function getAllCuratedRecipes() {
  const verified = seedRecipes.map((r) => ({ ...r, sourceType: r.sourceType || 'verified_seed' }));
  const chai = getMasalaChaiSeed();
  const classics = CLASSIC_RECIPES.filter((c) => c.id !== 'rajma-masala');
  const seen = new Set();
  return [...verified, chai, ...classics].filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
}

function titleCase(str) {
  return String(str || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function slugify(str) {
  return (
    String(str || 'custom-dish')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-dish'
  );
}

/* -------------------------------------------------------------------------- */
/* Tier 1 — Verified Hero Seed Library                                        */
/* -------------------------------------------------------------------------- */

function getMasalaChaiSeed() {
  return {
    id: 'masala-chai',
    cuisine: 'Indian',
    name: 'Masala Chai',
    hindiName: 'मसाला चाय',
    tagline: 'Ginger-cardamom Assam tea brewed to warm biscuit-caramel shade',
    prepMinutes: 7,
    prepTime: '7 mins',
    baseServings: 2,
    heroImageKey: 'masala-chai',
    imageSearchQuery: 'Masala chai',
    sareeTheme: { base: '#D99E44', shade: '#B17927', border: '#8A2F26', blouse: '#4C3329' },
    sourceType: 'verified_seed',
    introVoice: {
      audioAssetKey: 'masala-chai/scene-1-intro.mp3',
      devanagari:
        'नमस्ते! आज हम बनाएंगे अदरक-इलायची वाली कड़क मसाला चाय। बाईं तरफ़ हर सामान का सटीक नाप और दाईं तरफ़ घरेलू विकल्प देखिए।',
      hinglish: 'Namaste! Aaj hum banayenge kadak adrak-elaichi masala chai.',
      englishMeaning: 'Welcome! Today we are brewing authentic ginger-cardamom Masala Chai.',
    },
    ingredients: [
      {
        id: 'chai-water',
        name: 'Water',
        hindiName: 'पानी',
        metricValue: 200,
        metricUnit: 'ml',
        densityGPerMl: 1.0,
        linkedStepId: 'mc-step-1',
        imageKey: 'masala-chai',
        imageSearchQuery: 'Water',
        alternatives: [
          {
            id: 'alt-more-milk',
            title: 'Full-Milk Kadak Style',
            hindiTitle: 'ज़्यादा दूध वाली गाढ़ी चाय',
            metricValue: 100,
            metricUnit: 'ml',
            densityGPerMl: 1.0,
            stepAdaptation: 'Use 100 ml water + 300 ml milk for thicker tapri body.',
            hindiAdaptation: '100 ml पानी और 300 ml दूध से टपरी वाली गाढ़ी चाय बनेगी।',
            voiceDevanagari: 'गाढ़ी चाय चाहिए तो पानी 100 ml और दूध 300 ml रखें।',
            voiceHinglish: 'Gaadhi chai ke liye 100 ml paani aur 300 ml doodh rakhein.',
            imageKey: 'ing-milk',
            imageSearchQuery: 'Milk',
          },
        ],
      },
      {
        id: 'chai-leaves',
        name: 'Black Tea Leaves (Chai Patti)',
        hindiName: 'चायपत्ती',
        metricValue: 8,
        metricUnit: 'g',
        densityGPerMl: 0.45,
        linkedStepId: 'mc-step-1',
        imageKey: 'ing-tea',
        imageSearchQuery: 'Black tea',
        alternatives: [
          {
            id: 'alt-tea-bags',
            title: 'Black Tea Bags',
            hindiTitle: 'टी बैग्स',
            metricValue: 2,
            metricUnit: 'count',
            countUnit: 'tea bags',
            stepAdaptation: 'Steep in simmering water 2 mins before adding milk.',
            hindiAdaptation: 'दूध डालने से पहले 2 मिनट उबलते पानी में भिगोएं।',
            voiceDevanagari: 'खुली पत्ती नहीं है तो 2 ब्लैक टी बैग डाल दें।',
            voiceHinglish: 'Khuli patti nahi hai to 2 black tea bag daal dein.',
            imageKey: 'ing-tea',
            imageSearchQuery: 'Tea bag',
          },
        ],
      },
      {
        id: 'chai-sugar',
        name: 'Granulated Sugar',
        hindiName: 'चीनी',
        metricValue: 20,
        metricUnit: 'g',
        densityGPerMl: 0.85,
        linkedStepId: 'mc-step-2',
        imageKey: 'ing-sugar',
        imageSearchQuery: 'Sugar',
        alternatives: [
          {
            id: 'alt-chai-gud',
            title: 'Grated Jaggery (Gud Off-Flame)',
            hindiTitle: 'आंच बंद कर गुड़ मिलाना',
            metricValue: 20,
            metricUnit: 'g',
            densityGPerMl: 0.78,
            stepAdaptation: 'Switch gas OFF after boiling before stirring gud so milk never splits.',
            hindiAdaptation: 'गैस बंद करने के बाद गुड़ घोलें ताकि दूध फटे नहीं।',
            voiceDevanagari: 'गुड़ वाली चाय के लिए गैस बंद करने के बाद 20 ग्राम गुड़ मिलाएं।',
            voiceHinglish: 'Gud wali chai mein gas band karke 20 g gud milayein.',
            imageKey: 'ing-sugar',
            imageSearchQuery: 'Jaggery',
          },
        ],
      },
      {
        id: 'chai-milk',
        name: 'Whole Milk',
        hindiName: 'दूध',
        metricValue: 250,
        metricUnit: 'ml',
        densityGPerMl: 1.0,
        linkedStepId: 'mc-step-2',
        imageKey: 'ing-milk',
        imageSearchQuery: 'Milk',
        alternatives: [
          {
            id: 'alt-milk-pwd',
            title: 'Milk Powder + Warm Water',
            hindiTitle: 'मिल्क पाउडर',
            metricValue: 30,
            metricUnit: 'g',
            densityGPerMl: 0.5,
            stepAdaptation: 'Whisk into 250 ml warm water before pouring into boiled tea liquor.',
            hindiAdaptation: '250 ml गुनगुने पानी में घोलकर डालें।',
            voiceDevanagari: 'दूध न हो तो 30 ग्राम मिल्क पाउडर 250 ml पानी में घोलें।',
            voiceHinglish: 'Doodh na ho to 30 g milk powder 250 ml paani mein gholein.',
            imageKey: 'ing-milk',
            imageSearchQuery: 'Powdered milk',
          },
        ],
      },
      {
        id: 'chai-cardamom',
        name: 'Crushed Green Cardamom',
        hindiName: 'कुटी हरी इलायची',
        metricValue: 2,
        metricUnit: 'g',
        densityGPerMl: 0.55,
        linkedStepId: 'mc-step-1',
        imageKey: 'ing-cardamom',
        imageSearchQuery: 'Cardamom',
        alternatives: [
          {
            id: 'alt-clove',
            title: 'Crushed Cloves / Cinnamon Pinch',
            hindiTitle: 'लौंग या दालचीनी',
            metricValue: 2,
            metricUnit: 'count',
            countUnit: 'cloves',
            stepAdaptation: 'Boil gently in water first for warm winter spice aroma.',
            hindiAdaptation: 'पहले पानी में उबालकर खुशबू निकालें।',
            voiceDevanagari: 'इलायची न हो तो 2 लौंग कूटकर डालें।',
            voiceHinglish: 'Elaichi na ho to 2 laung kootkar daalein.',
            imageKey: 'ing-cardamom',
            imageSearchQuery: 'Clove',
          },
        ],
      },
    ],
    steps: [
      {
        id: 'mc-step-1',
        stepNumber: 1,
        title: 'Boil Water, Cardamom & Tea Leaves',
        hindiTitle: 'पानी, इलायची व चायपत्ती उबालना',
        action: 'stir_simmer',
        ingredientIdsUsed: ['chai-water', 'chai-cardamom', 'chai-leaves'],
        imageKey: 'ing-tea',
        parentIngredientKey: 'ing-tea',
        imageSearchQuery: 'Black tea',
        visualCue: {
          label: 'Deep mahogany tea liquor before milk',
          hindiLabel: 'दूध से पहले गहरा लाल-भूरा रंग',
          checkpointText: 'Simmer 60 seconds so cardamom aroma blooms cleanly.',
          kind: 'simmer_color',
        },
        panRubric: {
          moistureTarget: 'simmering',
          targetColorRgb: [108, 52, 26],
          readyVerdict: 'Rich dark liquor! Pour in {NEXT} milk now.',
          waitVerdict: 'Boil 30 seconds more until water turns deep reddish-amber.',
          readyHindi: 'बढ़िया रंग आ गया! अब दूध डालें।',
          waitHindi: '30 सेकंड और उबलने दें।',
        },
        voice: {
          audioAssetKey: 'masala-chai/scene-2-step-1.mp3',
          devanagari: 'उबलते पानी में कुटी इलायची और चायपत्ती डालकर गहरा रंग उतरने दें।',
          hinglish: 'Paani mein elaichi aur chaipatti daalkar gehra rang aane dein.',
          englishMeaning: 'Simmer crushed cardamom and tea leaves until the water turns deep mahogany.',
        },
        durationMs: 7500,
      },
      {
        id: 'mc-step-2',
        stepNumber: 2,
        title: 'Pour Milk, Add Sugar & Strain',
        hindiTitle: 'दूध, चीनी और छानना',
        action: 'pour_stream',
        ingredientIdsUsed: ['chai-milk', 'chai-sugar'],
        imageKey: 'masala-chai',
        parentIngredientKey: 'masala-chai',
        imageSearchQuery: 'Masala chai',
        visualCue: {
          label: 'Warm biscuit-caramel color after two gentle rises',
          hindiLabel: 'दो उफान और बिस्कुट जैसा सुनहरा रंग',
          checkpointText: 'Strain from slight height for natural top froth.',
          kind: 'foam_thickness',
        },
        panRubric: {
          moistureTarget: 'frothy',
          targetColorRgb: [176, 118, 72],
          readyVerdict: 'Kadak Masala Chai ready—strain and serve steaming hot!',
          waitVerdict: 'Let rise once more for deeper biscuit-tan strength.',
          readyHindi: 'कड़क मसाला चाय तैयार है — छानकर परोसें!',
          waitHindi: 'एक उबाल और आने दें।',
        },
        voice: {
          audioAssetKey: 'masala-chai/scene-2-step-2.mp3',
          devanagari: 'दूध और चीनी डालकर दो उफान आने दें और गरमागरम छानकर पिएं।',
          hinglish: 'Doodh aur cheeni daalkar do ufaan aane dein aur chhaan lein!',
          englishMeaning: 'Add milk and sugar, let it rise twice, and strain hot.',
        },
        durationMs: 7500,
      },
    ],
  };
}

function matchSeedRecipe(query) {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  const seedHit = seedRecipes.find((r) => {
    if (r.id === q || r.name.toLowerCase() === q) return true;
    if ((q.includes('gajar') || q.includes('carrot halwa')) && r.id === 'gajar-ka-halwa') return true;
    if ((q.includes('chole') || q.includes('bhature') || q.includes('chana')) && r.id === 'chole-bhature') return true;
    if ((q.includes('cold coffee') || q.includes('iced coffee') || (q.includes('coffee') && !q.includes('cake'))) && r.id === 'cold-coffee') return true;
    if ((q.includes('khichdi') || q.includes('moong dal khichdi')) && r.id === 'moong-dal-khichdi') return true;
    return false;
  });
  if (seedHit) return seedHit;

  if (q === 'masala chai' || q === 'chai' || q === 'tea' || q.includes('masala chai') || q.includes('adrak chai')) {
    return getMasalaChaiSeed();
  }

  const classicHit = matchClassicRecipe(q);
  if (classicHit) return classicHit;

  return null;
}

/* -------------------------------------------------------------------------- */
/* Tier 2B — Free Public TheMealDB Online Fallback                            */
/* -------------------------------------------------------------------------- */

function parseMealDbMeasure(rawMeasure, ingName) {
  const m = String(rawMeasure || '').trim().toLowerCase();
  const numMatch = m.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)/);
  let num = 1;
  if (numMatch) {
    num = numMatch[1] && numMatch[2]
      ? Number(numMatch[1]) / Number(numMatch[2])
      : Number(numMatch[3] || 1);
  }
  if (!Number.isFinite(num) || num <= 0) num = 1;

  if (/ml/.test(m)) return { metricValue: Math.max(5, Math.round(num)), metricUnit: 'ml' };
  if (/kg/.test(m)) return { metricValue: Math.max(100, Math.round(num * 1000)), metricUnit: 'g' };
  if (/\bg\b|gram/.test(m)) return { metricValue: Math.max(5, Math.round(num)), metricUnit: 'g' };
  if (/tbsp|tablespoon/.test(m)) {
    const isLiq = /oil|milk|water|sauce|juice|cream|vinegar/.test(ingName.toLowerCase());
    return { metricValue: Math.round(num * 15), metricUnit: isLiq ? 'ml' : 'g' };
  }
  if (/tsp|teaspoon/.test(m)) {
    const isLiq = /oil|milk|water|sauce|juice|extract/.test(ingName.toLowerCase());
    return { metricValue: Math.max(2, Math.round(num * 5)), metricUnit: isLiq ? 'ml' : 'g' };
  }
  if (/cup/.test(m)) {
    const isLiq = /oil|milk|water|broth|stock|cream|juice/.test(ingName.toLowerCase());
    return { metricValue: Math.round(num * (isLiq ? 240 : 160)), metricUnit: isLiq ? 'ml' : 'g' };
  }
  if (/pinch|dash/.test(m)) return { metricValue: 2, metricUnit: 'g' };
  return { metricValue: Math.max(1, Math.round(num)), metricUnit: 'count' };
}

async function fetchFromTheMealDb(query) {
  const clean = query.trim();
  if (clean.length < 3) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  try {
    const res = await fetch(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(clean)}`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const meal = json?.meals?.[0];
    if (!meal?.strMeal) return null;

    // Guard against loose unrelated matches
    const tokens = clean.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    const mealTitle = meal.strMeal.toLowerCase();
    if (!tokens.some((t) => mealTitle.includes(t))) return null;

    const rawIngs = [];
    for (let i = 1; i <= 14; i++) {
      const name = String(meal[`strIngredient${i}`] || '').trim();
      const measure = String(meal[`strMeasure${i}`] || '').trim();
      if (name) rawIngs.push({ name, measure });
      if (rawIngs.length >= 6) break;
    }
    if (rawIngs.length < 2) return null;

    const slug = slugify(meal.strMeal);
    const instructions = String(meal.strInstructions || '')
      .split(/(?:\r?\n)+|(?<=\.)\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 20)
      .slice(0, 4);
    if (instructions.length < 2) return null;

    const ingredients = rawIngs.map((item, idx) => {
      const parsed = parseMealDbMeasure(item.measure, item.name);
      const stepIdx = Math.min(instructions.length - 1, Math.floor((idx / rawIngs.length) * instructions.length));
      return {
        id: `${slug}-ing-${idx}`,
        name: titleCase(item.name),
        hindiName: titleCase(item.name),
        metricValue: parsed.metricValue,
        metricUnit: parsed.metricUnit,
        densityGPerMl: 0.85,
        countUnit: parsed.metricUnit === 'count' ? 'pcs' : undefined,
        linkedStepId: `${slug}-step-${stepIdx + 1}`,
        imageKey: slugify(item.name),
        imageSearchQuery: item.name,
        alternatives: [
          {
            id: `${slug}-alt-${idx}`,
            title: `Pantry substitute for ${titleCase(item.name)}`,
            hindiTitle: `${titleCase(item.name)} का आसान विकल्प`,
            metricValue: parsed.metricValue,
            metricUnit: parsed.metricUnit,
            densityGPerMl: 0.85,
            stepAdaptation: `Use a similar fresh or dried pantry equivalent if ${item.name} is unavailable.`,
            hindiAdaptation: `${item.name} न हो तो मिलता-जुलता घरेलू विकल्प इस्तेमाल करें।`,
            voiceDevanagari: `${item.name} न हो तो इसके बराबर मात्रा में घर में उपलब्ध विकल्प लें।`,
            voiceHinglish: `${item.name} na ho to iske barabar matra mein ghar ka option lein.`,
            imageKey: slugify(item.name),
            imageSearchQuery: item.name,
          },
        ],
      };
    });

    const prepMinutes = 25;
    return {
      id: slug,
      cuisine: meal.strArea === 'Indian' ? 'Indian' : 'International',
      name: meal.strMeal,
      hindiName: meal.strMeal,
      tagline: `${meal.strArea || 'Classic'} kitchen recipe with exact paired measurements`,
      prepMinutes,
      prepTime: `${prepMinutes} mins`,
      baseServings: 2,
      heroImageKey: slug,
      imageSearchQuery: meal.strMeal,
      sareeTheme: { base: '#C96448', shade: '#9F4630', border: '#E8BE6E', blouse: '#48543F' },
      sourceType: 'themealdb',
      introVoice: {
        audioAssetKey: '',
        devanagari: `नमस्ते! आज हम बनाएंगे ${meal.strMeal}। बाईं तरफ़ हर सामान का सटीक नाप और दाईं तरफ़ विकल्प देखिए।`,
        hinglish: `Namaste! Aaj hum banayenge ${meal.strMeal}. Left side mein exact naap aur right side mein substitutes dekhiye.`,
        englishMeaning: `Welcome! Today we are cooking ${meal.strMeal}.`,
      },
      ingredients,
      steps: instructions.map((text, idx) => ({
        id: `${slug}-step-${idx + 1}`,
        stepNumber: idx + 1,
        title: `Step ${idx + 1}: ${text.split(/\s+/).slice(0, 5).join(' ').replace(/[.,;:]+$/, '')}`,
        hindiTitle: `चरण ${idx + 1}`,
        action: idx === 0 ? 'measure_two_spoons' : idx === instructions.length - 1 ? 'taste_finish' : 'stir_simmer',
        ingredientIdsUsed: ingredients
          .filter((ig) => ig.linkedStepId === `${slug}-step-${idx + 1}`)
          .map((ig) => ig.id),
        imageKey: slug,
        parentIngredientKey: ingredients[Math.min(idx, ingredients.length - 1)]?.imageKey,
        imageSearchQuery: idx === instructions.length - 1 ? meal.strMeal : ingredients[Math.min(idx, ingredients.length - 1)]?.imageSearchQuery || meal.strMeal,
        visualCue: {
          label: text.slice(0, 72) + (text.length > 72 ? '…' : ''),
          hindiLabel: 'रंग, खुशबू और टेक्सचर देखकर अगले चरण पर बढ़ें',
          checkpointText: text,
          kind: idx === 0 ? 'roast_golden' : 'simmer_color',
        },
        panRubric: {
          moistureTarget: idx === instructions.length - 1 ? 'golden' : 'simmering',
          targetColorRgb: [168, 108, 62],
          readyVerdict: `Looks great! Move cleanly to {NEXT}.`,
          waitVerdict: 'Give it 1–2 mins more until aroma and color deepen evenly.',
          readyHindi: 'बढ़िया! अब अगले चरण पर बढ़ें।',
          waitHindi: '1–2 मिनट और पकाएं।',
        },
        voice: {
          audioAssetKey: '',
          devanagari: text,
          hinglish: text,
          englishMeaning: text,
        },
        durationMs: 8500,
      })),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/* Tier 3 — Smart Local Ingredient & Method Composer (Zero-Config Never-Fail) */
/* -------------------------------------------------------------------------- */

const INGREDIENT_DICT = [
  {
    keys: ['potato', 'potatoes', 'aloo', 'alu', 'batata'],
    id: 'potato',
    name: 'Potatoes (Aloo, Cubed / Sliced)',
    hindiName: 'आलू (कटे हुए)',
    metricValue: 300,
    metricUnit: 'g',
    densityGPerMl: 0.72,
    imageKey: 'ing-potato',
    imageSearchQuery: 'Potato',
    alt: {
      title: 'Sweet Potato / Raw Banana (Kaccha Kela)',
      hindiTitle: 'शकरकंद या कच्चा केला',
      metricValue: 300,
      metricUnit: 'g',
      densityGPerMl: 0.7,
      stepAdaptation: 'Cut into even thin wedges so edges crisp up quickly.',
      hindiAdaptation: 'एक बराबर पतले टुकड़े काटें ताकि जल्दी सुनहरे हों।',
      imageSearchQuery: 'Sweet potato',
    },
  },
  {
    keys: ['onion', 'onions', 'pyaaz', 'pyaz', 'kanda', 'shallot'],
    id: 'onion',
    name: 'Red Onions (Pyaaz, Sliced)',
    hindiName: 'लाल प्याज़ (पतले कटे)',
    metricValue: 180,
    metricUnit: 'g',
    densityGPerMl: 0.65,
    imageKey: 'ing-onion',
    imageSearchQuery: 'Red onion',
    alt: {
      title: 'Shallots / Spring Onion Bulbs',
      hindiTitle: 'छोटे प्याज़ या हरा प्याज़',
      metricValue: 160,
      metricUnit: 'g',
      densityGPerMl: 0.65,
      stepAdaptation: 'Sauté on medium flame 1 min less as shallots caramelize faster.',
      hindiAdaptation: 'छोटे प्याज़ जल्दी सुनहरे होते हैं — 1 मिनट कम भूनें।',
      imageKey: 'ing-onion',
      imageSearchQuery: 'Shallot',
    },
  },
  {
    keys: ['tomato', 'tomatoes', 'tamatar'],
    id: 'tomato',
    name: 'Ripe Tomatoes (Chopped)',
    hindiName: 'पके टमाटर',
    metricValue: 180,
    metricUnit: 'g',
    densityGPerMl: 0.88,
    imageKey: 'ing-tomato',
    imageSearchQuery: 'Tomato',
    alt: {
      title: 'Tomato Puree / Whisked Curd',
      hindiTitle: 'टमाटर प्यूरी या दही',
      metricValue: 120,
      metricUnit: 'ml',
      densityGPerMl: 1.0,
      stepAdaptation: 'Add on low flame so masala stays smooth and tangy.',
      hindiAdaptation: 'धीमी आंच पर डालें ताकि मसाला स्मूद रहे।',
      imageKey: 'ing-tomato',
      imageSearchQuery: 'Tomato paste',
    },
  },
  {
    keys: ['paneer', 'cottage cheese'],
    id: 'paneer',
    name: 'Fresh Paneer Cubes',
    hindiName: 'ताज़ा पनीर',
    metricValue: 200,
    metricUnit: 'g',
    densityGPerMl: 0.9,
    imageKey: 'ing-paneer',
    imageSearchQuery: 'Paneer',
    alt: {
      title: 'Firm Tofu Cubes',
      hindiTitle: 'टोफ़ू',
      metricValue: 200,
      metricUnit: 'g',
      densityGPerMl: 0.9,
      stepAdaptation: 'Pat dry before pan-searing so tofu browns cleanly.',
      hindiAdaptation: 'भूनने से पहले हल्का पोंछ लें।',
      imageSearchQuery: 'Tofu',
    },
  },
  {
    keys: ['egg', 'eggs', 'anda', 'omelette', 'bhurji'],
    id: 'egg',
    name: 'Fresh Eggs',
    hindiName: 'अंडे',
    metricValue: 3,
    metricUnit: 'count',
    countUnit: 'eggs',
    imageKey: 'ing-egg',
    imageSearchQuery: 'Egg',
    alt: {
      title: 'Crumbled Paneer / Besan Batter',
      hindiTitle: 'पनीर भुर्जी या बेसन',
      metricValue: 150,
      metricUnit: 'g',
      densityGPerMl: 0.78,
      stepAdaptation: 'Add a pinch of turmeric and kala namak for savory richness.',
      hindiAdaptation: 'हल्दी और काला नमक मिलाएं।',
      imageSearchQuery: 'Paneer',
    },
  },
  {
    keys: ['rice', 'chawal', 'pulao', 'biryani'],
    id: 'rice',
    name: 'Basmati Rice (Rinsed & Soaked)',
    hindiName: 'बासमती चावल',
    metricValue: 200,
    metricUnit: 'g',
    densityGPerMl: 0.85,
    imageKey: 'ing-rice',
    imageSearchQuery: 'Basmati rice',
    alt: {
      title: 'Regular Short-Grain Rice / Poha',
      hindiTitle: 'सामान्य चावल',
      metricValue: 200,
      metricUnit: 'g',
      densityGPerMl: 0.85,
      stepAdaptation: 'Reduce water slightly by 30 ml if grains are already soft.',
      hindiAdaptation: 'पानी थोड़ा कम (30 ml) रखें।',
      imageKey: 'ing-rice',
      imageSearchQuery: 'White rice',
    },
  },
  {
    keys: ['dal', 'lentil', 'moong', 'toor', 'masoor', 'urad'],
    id: 'dal',
    name: 'Split Yellow Dal (Washed)',
    hindiName: 'धुली दाल',
    metricValue: 150,
    metricUnit: 'g',
    densityGPerMl: 0.8,
    imageKey: 'ing-moong-dal',
    imageSearchQuery: 'Dal',
    alt: {
      title: 'Split Red Masoor Dal',
      hindiTitle: 'लाल मसूर दाल',
      metricValue: 150,
      metricUnit: 'g',
      densityGPerMl: 0.8,
      stepAdaptation: 'Cooks 5 mins faster — watch water level carefully.',
      hindiAdaptation: '5 मिनट जल्दी पकती है — पानी चेक करते रहें।',
      imageKey: 'ing-moong-dal',
      imageSearchQuery: 'Lentil',
    },
  },
  {
    keys: ['chicken', 'murgh'],
    id: 'chicken',
    name: 'Boneless / Curry-Cut Chicken',
    hindiName: 'चिकन पीस',
    metricValue: 350,
    metricUnit: 'g',
    densityGPerMl: 0.95,
    imageKey: 'ing-chicken',
    imageSearchQuery: 'Chicken meat',
    alt: {
      title: 'Paneer / Soya Chunks (Veg Swap)',
      hindiTitle: 'पनीर या सोया चंक्स',
      metricValue: 250,
      metricUnit: 'g',
      densityGPerMl: 0.85,
      stepAdaptation: 'Simmer 8 mins less once soaked soya or paneer goes in.',
      hindiAdaptation: '8 मिनट कम पकाएं।',
      imageSearchQuery: 'Tofu',
    },
  },
  {
    keys: ['capsicum', 'bell pepper', 'shimla', 'pepper'],
    id: 'capsicum',
    name: 'Green Capsicum (Sliced)',
    hindiName: 'शिमला मिर्च',
    metricValue: 120,
    metricUnit: 'g',
    densityGPerMl: 0.55,
    imageKey: 'ing-capsicum',
    imageSearchQuery: 'Bell pepper',
    alt: {
      title: 'Cabbage Strips / Zucchini',
      hindiTitle: 'पत्ता गोभी',
      metricValue: 120,
      metricUnit: 'g',
      densityGPerMl: 0.55,
      stepAdaptation: 'Toss on high flame for 2 mins to preserve crunch.',
      hindiAdaptation: 'तेज़ आंच पर 2 मिनट भूनें ताकि क्रंच रहे।',
      imageSearchQuery: 'Cabbage',
    },
  },
  {
    keys: ['noodles', 'noodle', 'maggi', 'chowmein', 'hakka'],
    id: 'noodles',
    name: 'Instant / Hakka Noodles',
    hindiName: 'नूडल्स / मैगी',
    metricValue: 140,
    metricUnit: 'g',
    densityGPerMl: 0.55,
    imageKey: 'ing-noodles',
    imageSearchQuery: 'Noodle',
    alt: {
      title: 'Whole-Wheat Vermicelli (Seviyan)',
      hindiTitle: 'सेवइयां',
      metricValue: 140,
      metricUnit: 'g',
      densityGPerMl: 0.55,
      stepAdaptation: 'Roast seviyan 2 mins dry before adding hot water.',
      hindiAdaptation: 'पानी डालने से पहले 2 मिनट भूनें।',
      imageSearchQuery: 'Vermicelli',
    },
  },
  {
    keys: ['pasta', 'macaroni', 'penne', 'spaghetti'],
    id: 'pasta',
    name: 'Dry Pasta (Penne / Macaroni)',
    hindiName: 'पास्ता / मैकरोनी',
    metricValue: 180,
    metricUnit: 'g',
    densityGPerMl: 0.6,
    imageKey: 'ing-pasta',
    imageSearchQuery: 'Pasta',
    alt: {
      title: 'Whole-Wheat Fusilli / Macaroni',
      hindiTitle: 'होल-व्हीट पास्ता',
      metricValue: 180,
      metricUnit: 'g',
      densityGPerMl: 0.6,
      stepAdaptation: 'Save 60 ml pasta water to bind sauce glossy.',
      hindiAdaptation: '60 ml उबला पानी बचाकर सॉस में मिलाएं।',
      imageSearchQuery: 'Penne',
    },
  },
  {
    keys: ['bread', 'toast', 'sandwich', 'garlic bread'],
    id: 'bread',
    name: 'Thick Bread Slices',
    hindiName: 'ब्रेड स्लाइस',
    metricValue: 4,
    metricUnit: 'count',
    countUnit: 'slices',
    imageKey: 'ing-bread',
    imageSearchQuery: 'Bread',
    alt: {
      title: 'Pav / Whole-Wheat Roti',
      hindiTitle: 'पाव या ब्राउन ब्रेड',
      metricValue: 4,
      metricUnit: 'count',
      countUnit: 'pcs',
      stepAdaptation: 'Toast lightly on low-medium tawa with butter until crisp.',
      hindiAdaptation: 'तवे पर मक्खन लगाकर सुनहरा सेंक लें।',
      imageSearchQuery: 'Toast',
    },
  },
  {
    keys: ['garlic', 'lahsun', 'lehsun'],
    id: 'garlic',
    name: 'Fresh Garlic (Finely Minced)',
    hindiName: 'बारीक कटा लहसुन',
    metricValue: 15,
    metricUnit: 'g',
    densityGPerMl: 0.6,
    imageKey: 'ing-garlic',
    imageSearchQuery: 'Garlic',
    alt: {
      title: 'Garlic Powder + Hing Pinch',
      hindiTitle: 'लहसुन पाउडर या हींग',
      metricValue: 5,
      metricUnit: 'g',
      densityGPerMl: 0.55,
      stepAdaptation: 'Add directly into warm oil/butter without burning.',
      hindiAdaptation: 'धीमी आंच पर डालें।',
      imageSearchQuery: 'Garlic powder',
    },
  },
  {
    keys: ['spinach', 'palak', 'saag'],
    id: 'spinach',
    name: 'Fresh Spinach Leaves (Palak)',
    hindiName: 'ताज़ा पालक',
    metricValue: 250,
    metricUnit: 'g',
    densityGPerMl: 0.35,
    imageKey: 'ing-spinach',
    imageSearchQuery: 'Spinach',
    alt: {
      title: 'Methi / Kale Leaves',
      hindiTitle: 'मेथी पत्ते',
      metricValue: 200,
      metricUnit: 'g',
      densityGPerMl: 0.35,
      stepAdaptation: 'Blanch lightly in salted water for vibrant green finish.',
      hindiAdaptation: 'हल्के गरम पानी में 1 मिनट डुबोएं।',
      imageSearchQuery: 'Spinach',
    },
  },
  {
    keys: ['peas', 'matar'],
    id: 'peas',
    name: 'Green Peas (Matar)',
    hindiName: 'हरी मटर',
    metricValue: 120,
    metricUnit: 'g',
    densityGPerMl: 0.65,
    imageKey: 'ing-peas',
    imageSearchQuery: 'Pea',
    alt: {
      title: 'Frozen Peas (Rinsed)',
      hindiTitle: 'फ्रोज़न मटर',
      metricValue: 120,
      metricUnit: 'g',
      densityGPerMl: 0.65,
      stepAdaptation: 'Toss straight into the masala for 3–4 mins.',
      hindiAdaptation: 'सीधे मसाले में 3–4 मिनट पकाएं।',
      imageSearchQuery: 'Pea',
    },
  },
  {
    keys: ['cauliflower', 'gobi', 'gobhi'],
    id: 'cauliflower',
    name: 'Cauliflower Florets (Gobhi)',
    hindiName: 'फूलगोभी',
    metricValue: 250,
    metricUnit: 'g',
    densityGPerMl: 0.55,
    imageKey: 'ing-gobi',
    imageSearchQuery: 'Cauliflower',
    alt: {
      title: 'Broccoli Florets',
      hindiTitle: 'ब्रोकली',
      metricValue: 250,
      metricUnit: 'g',
      densityGPerMl: 0.55,
      stepAdaptation: 'Sear cut-side down so edges turn nutty golden.',
      hindiAdaptation: 'तेज़ आंच पर हल्का सुनहरा करें।',
      imageSearchQuery: 'Broccoli',
    },
  },
  {
    keys: ['okra', 'bhindi'],
    id: 'bhindi',
    name: 'Fresh Okra (Bhindi, Dry & Sliced)',
    hindiName: 'भिंडी',
    metricValue: 250,
    metricUnit: 'g',
    densityGPerMl: 0.55,
    imageKey: 'ing-bhindi',
    imageSearchQuery: 'Okra',
    alt: {
      title: 'French Beans (Chopped)',
      hindiTitle: 'फ्रेंच बीन्स',
      metricValue: 250,
      metricUnit: 'g',
      densityGPerMl: 0.55,
      stepAdaptation: 'Cook uncovered without salt until crisp-tender.',
      hindiAdaptation: 'नमक आख़िर में डालें ताकि चिपचिपी न हो।',
      imageSearchQuery: 'Green bean',
    },
  },
  {
    keys: ['carrot', 'carrots', 'gajar'],
    id: 'carrot',
    name: 'Fresh Carrots',
    hindiName: 'गाजर',
    metricValue: 200,
    metricUnit: 'g',
    densityGPerMl: 0.55,
    imageKey: 'ing-carrots',
    imageSearchQuery: 'Carrot',
    alt: {
      title: 'Bell Pepper / Beans',
      hindiTitle: 'शिमला मिर्च या बीन्स',
      metricValue: 180,
      metricUnit: 'g',
      densityGPerMl: 0.55,
      stepAdaptation: 'Cut thin matchsticks for quick even sautéing.',
      hindiAdaptation: 'पतले टुकड़ों में काटें।',
      imageKey: 'ing-carrots',
      imageSearchQuery: 'Carrot',
    },
  },
  {
    keys: ['mushroom', 'mushrooms'],
    id: 'mushroom',
    name: 'Button Mushrooms (Sliced)',
    hindiName: 'मशरूम',
    metricValue: 200,
    metricUnit: 'g',
    densityGPerMl: 0.5,
    imageKey: 'ing-mushroom',
    imageSearchQuery: 'Mushroom',
    alt: {
      title: 'Paneer Strips',
      hindiTitle: 'पनीर स्ट्रिप्स',
      metricValue: 180,
      metricUnit: 'g',
      densityGPerMl: 0.85,
      stepAdaptation: 'Cook mushrooms on high flame so moisture evaporates cleanly.',
      hindiAdaptation: 'तेज़ आंच पर पानी सुखाते हुए भूनें।',
      imageSearchQuery: 'Mushroom',
    },
  },
  {
    keys: ['corn', 'bhutta'],
    id: 'corn',
    name: 'Sweet Corn Kernels',
    hindiName: 'स्वीट कॉर्न',
    metricValue: 150,
    metricUnit: 'g',
    densityGPerMl: 0.72,
    imageKey: 'ing-corn',
    imageSearchQuery: 'Sweet corn',
    alt: {
      title: 'Boiled Green Peas',
      hindiTitle: 'उबली मटर',
      metricValue: 150,
      metricUnit: 'g',
      densityGPerMl: 0.65,
      stepAdaptation: 'Toss in warm butter with black pepper and lemon juice.',
      hindiAdaptation: 'मक्खन और काली मिर्च में हल्का टॉस करें।',
      imageSearchQuery: 'Sweet corn',
    },
  },
  {
    keys: ['milk', 'doodh'],
    id: 'milk',
    name: 'Full-Cream Milk',
    hindiName: 'दूध',
    metricValue: 300,
    metricUnit: 'ml',
    densityGPerMl: 1.0,
    imageKey: 'ing-milk',
    imageSearchQuery: 'Milk',
    alt: {
      title: 'Milk Powder + Warm Water',
      hindiTitle: 'मिल्क पाउडर',
      metricValue: 40,
      metricUnit: 'g',
      densityGPerMl: 0.5,
      stepAdaptation: 'Whisk smooth before pouring.',
      hindiAdaptation: 'गुनगुने पानी में घोलकर डालें।',
      imageKey: 'ing-milk',
      imageSearchQuery: 'Milk',
    },
  },
  {
    keys: ['coffee'],
    id: 'coffee',
    name: 'Instant Coffee',
    hindiName: 'कॉफ़ी पाउडर',
    metricValue: 10,
    metricUnit: 'g',
    densityGPerMl: 0.45,
    imageKey: 'ing-coffee',
    imageSearchQuery: 'Instant coffee',
    alt: {
      title: 'Fresh Espresso / Brewed Shot',
      hindiTitle: 'एस्प्रेसो शॉट',
      metricValue: 60,
      metricUnit: 'ml',
      densityGPerMl: 1.0,
      stepAdaptation: 'Skip warm-water whisking step.',
      hindiAdaptation: 'सीधे दूध में मिलाएं।',
      imageKey: 'ing-coffee',
      imageSearchQuery: 'Espresso',
    },
  },
  {
    keys: ['curd', 'dahi', 'yogurt', 'raita', 'lassi'],
    id: 'curd',
    name: 'Fresh Curd (Dahi)',
    hindiName: 'ताज़ा दही',
    metricValue: 200,
    metricUnit: 'g',
    densityGPerMl: 1.0,
    imageKey: 'ing-yogurt',
    imageSearchQuery: 'Yogurt',
    alt: {
      title: 'Greek Yogurt / Hung Curd',
      hindiTitle: 'गाढ़ा दही',
      metricValue: 180,
      metricUnit: 'g',
      densityGPerMl: 1.0,
      stepAdaptation: 'Whisk with 20 ml chilled water for silky consistency.',
      hindiAdaptation: 'थोड़ा ठंडा पानी मिलाकर फेंट लें।',
      imageKey: 'ing-yogurt',
      imageSearchQuery: 'Yogurt',
    },
  },
  {
    keys: ['poha', 'flattened rice'],
    id: 'poha',
    name: 'Thick Poha (Rinsed & Drained)',
    hindiName: 'पोहा',
    metricValue: 180,
    metricUnit: 'g',
    densityGPerMl: 0.45,
    imageKey: 'ing-rice',
    imageSearchQuery: 'Flattened rice',
    alt: {
      title: 'Sooji / Upma Rava',
      hindiTitle: 'सूजी',
      metricValue: 160,
      metricUnit: 'g',
      densityGPerMl: 0.72,
      stepAdaptation: 'Dry-roast sooji 3 mins before adding warm water.',
      hindiAdaptation: 'पहले हल्का सूखा भून लें।',
      imageKey: 'ing-semolina',
      imageSearchQuery: 'Semolina',
    },
  },
  {
    keys: ['cheese', 'mozzarella', 'cheddar'],
    id: 'cheese',
    name: 'Grated Cheese',
    hindiName: 'कद्दूकस चीज़',
    metricValue: 60,
    metricUnit: 'g',
    densityGPerMl: 0.55,
    imageKey: 'ing-cheese',
    imageSearchQuery: 'Cheese',
    alt: {
      title: 'Salted Butter + Paneer Crumble',
      hindiTitle: 'मक्खन और पनीर',
      metricValue: 50,
      metricUnit: 'g',
      densityGPerMl: 0.75,
      stepAdaptation: 'Cover pan 1 min on low flame to soften.',
      hindiAdaptation: 'धीमी आंच पर 1 मिनट ढककर पकाएं।',
      imageSearchQuery: 'Butter',
    },
  },
];

function detectMethod(q) {
  if (/mixed fried|\bfried\b|\bfry\b|bhujia|crispy|tadka fry/.test(q)) {
    return {
      key: 'fry',
      label: 'Crispy Fry / Bhujia',
      hindiLabel: 'फ्राई / भुजिया',
      prepMinutes: 20,
      sareeTheme: { base: '#C96448', shade: '#9A432C', border: '#E8BE6E', blouse: '#45513E' },
    };
  }
  if (/roast|roasted|bhuna|grill/.test(q)) {
    return {
      key: 'roast',
      label: 'Roasted / Bhuna',
      hindiLabel: 'भुना हुआ',
      prepMinutes: 22,
      sareeTheme: { base: '#B95A3A', shade: '#8C3F25', border: '#E5BC68', blouse: '#3F4B3B' },
    };
  }
  if (/curry|gravy|masala|korma|kadhai|makhani/.test(q)) {
    return {
      key: 'curry',
      label: 'Masala Curry',
      hindiLabel: 'मसाला करी / ग्रेवी',
      prepMinutes: 28,
      sareeTheme: { base: '#CC6A3D', shade: '#9C4B28', border: '#EAC472', blouse: '#483226' },
    };
  }
  if (/soup|broth|shorba/.test(q)) {
    return {
      key: 'soup',
      label: 'Warm Homestyle Soup',
      hindiLabel: 'गरमागरम सूप',
      prepMinutes: 20,
      sareeTheme: { base: '#5E7C5C', shade: '#435C41', border: '#E5C072', blouse: '#4C3329' },
    };
  }
  if (/shake|smoothie|lassi|juice|drink|soda|shikanji|mojito|lemonade|cooler|nimbu\s*pani|sharbat/.test(q)) {
    return {
      key: 'shake',
      label: /soda|shikanji|mojito|lemonade|cooler|nimbu/.test(q) ? 'Chilled Refresher' : 'Chilled Blend',
      hindiLabel: /soda|shikanji|mojito|lemonade|cooler|nimbu/.test(q) ? 'ठंडा रिफ्रेशिंग ड्रिंक' : 'ठंडा शेक / ड्रिंक',
      prepMinutes: 6,
      sareeTheme: { base: '#5E7C5C', shade: '#435C41', border: '#E5C072', blouse: '#4C3329' },
    };
  }
  if (/sandwich|toast|garlic bread|bread/.test(q)) {
    return {
      key: 'toast',
      label: 'Golden Tawa Toast',
      hindiLabel: 'क्रिस्पी टोस्ट / सैंडविच',
      prepMinutes: 12,
      sareeTheme: { base: '#D48A42', shade: '#A36529', border: '#8A2F26', blouse: '#44503E' },
    };
  }
  if (/noodle|maggi|pasta|macaroni/.test(q)) {
    return {
      key: 'noodles',
      label: 'Street-Style Toss',
      hindiLabel: 'तड़का नूडल्स / पास्ता',
      prepMinutes: 15,
      sareeTheme: { base: '#C85E3D', shade: '#9A4126', border: '#EAC472', blouse: '#3D483A' },
    };
  }
  if (/pulao|biryani|fried rice/.test(q)) {
    return {
      key: 'rice',
      label: 'Aromatic Pulao / Rice',
      hindiLabel: 'मसाला पुलाव / राइस',
      prepMinutes: 25,
      sareeTheme: { base: '#C98A3A', shade: '#9C6825', border: '#8A2F26', blouse: '#4A5745' },
    };
  }
  if (/boil|boiled|steam|steamed/.test(q)) {
    return {
      key: 'boil',
      label: 'Light Homestyle Boil',
      hindiLabel: 'उबला / हल्का तड़का',
      prepMinutes: 15,
      sareeTheme: { base: '#627B5A', shade: '#485E41', border: '#E5BF70', blouse: '#4C3329' },
    };
  }
  return {
    key: 'sabzi',
    label: 'Homestyle Tawa / Kadhai Sabzi',
    hindiLabel: 'घर जैसी सब्ज़ी',
    prepMinutes: 22,
    sareeTheme: { base: '#C96448', shade: '#9F4630', border: '#E8BE6E', blouse: '#48543F' },
  };
}

function buildSmartLocalRecipe(rawQuery) {
  const cleanQuery = rawQuery.trim();
  const q = cleanQuery.toLowerCase();
  const method = detectMethod(q);
  const slug = slugify(cleanQuery);

  // Detect matching dictionary ingredients in order of mention
  const matched = [];
  for (const entry of INGREDIENT_DICT) {
    if (entry.keys.some((k) => new RegExp(`\\b${k}\\b`, 'i').test(q) || (k.length >= 4 && q.includes(k)))) {
      matched.push(entry);
    }
  }

  // Extract fallback real noun token if user typed an unusual item not in dictionary
  if (matched.length === 0) {
    const words = q
      .replace(/\b(mixed|fried|fry|crispy|spicy|homemade|indian|quick|easy|simple|with|and|ka|ki|ke|style|bowl|dish)\b/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const primaryNoun = titleCase(words[0] || cleanQuery);
    matched.push({
      keys: [primaryNoun.toLowerCase()],
      id: slugify(primaryNoun),
      name: primaryNoun,
      hindiName: primaryNoun,
      metricValue: 250,
      metricUnit: 'g',
      densityGPerMl: 0.72,
      imageKey: slugify(primaryNoun),
      imageSearchQuery: primaryNoun,
      alt: {
        title: `Seasonal Fresh Swap for ${primaryNoun}`,
        hindiTitle: `${primaryNoun} का ताज़ा विकल्प`,
        metricValue: 250,
        metricUnit: 'g',
        densityGPerMl: 0.72,
        stepAdaptation: 'Cut into even bite-sized pieces so everything cooks uniformly.',
        hindiAdaptation: 'एक बराबर टुकड़ों में काटकर पकाएं।',
        imageSearchQuery: primaryNoun,
      },
    });
  }

  // Build authentic friendly dish title (e.g. "mixed fried potato and onion" -> "Crispy Aloo Pyaaz Fry (Bhujia)")
  const hasPotato = matched.some((m) => m.id === 'potato');
  const hasOnion = matched.some((m) => m.id === 'onion');
  let dishTitle = titleCase(cleanQuery);
  let dishHindi = titleCase(cleanQuery);
  if (hasPotato && hasOnion && method.key === 'fry') {
    dishTitle = 'Crispy Aloo Pyaaz Fry (Bhujia)';
    dishHindi = 'आलू प्याज़ फ्राई / भुजिया';
  } else if (hasPotato && hasOnion && method.key === 'curry') {
    dishTitle = 'Aloo Pyaaz Masala Curry';
    dishHindi = 'आलू प्याज़ मसाला सब्ज़ी';
  } else if (matched.length >= 2) {
    dishTitle = `${titleCase(cleanQuery)}`;
    dishHindi = `${matched.slice(0, 2).map((m) => m.hindiName.split('(')[0].trim()).join(' ')} · ${method.hindiLabel}`;
  }

  // Assemble authentic core ingredients + matching fat/tadka/spices
  const coreIngredients = matched.slice(0, 4).map((m, idx) => ({
    id: `${slug}-${m.id}-${idx}`,
    name: m.name,
    hindiName: m.hindiName,
    metricValue: m.metricValue,
    metricUnit: m.metricUnit,
    densityGPerMl: m.densityGPerMl,
    countUnit: m.countUnit,
    linkedStepId: `${slug}-step-${idx === 0 ? 2 : 3}`,
    imageKey: m.imageKey,
    imageSearchQuery: m.imageSearchQuery,
    alternatives: [
      {
        id: `${slug}-alt-${m.id}`,
        title: m.alt.title,
        hindiTitle: m.alt.hindiTitle,
        metricValue: m.alt.metricValue,
        metricUnit: m.alt.metricUnit,
        densityGPerMl: m.alt.densityGPerMl,
        stepAdaptation: m.alt.stepAdaptation,
        hindiAdaptation: m.alt.hindiAdaptation,
        voiceDevanagari: `${m.hindiName} न हो तो ${m.alt.hindiTitle} इस्तेमाल करें।`,
        voiceHinglish: `${m.name.split('(')[0].trim()} na ho to ${m.alt.title} use karein.`,
        imageKey: m.alt.imageKey || m.imageKey,
        imageSearchQuery: m.alt.imageSearchQuery || m.imageSearchQuery,
      },
    ],
  }));

  const isDrink = method.key === 'shake';
  const isCitrusDrink = isDrink && /soda|shikanji|mojito|lemonade|cooler|nimbu|lime|sharbat/.test(q);
  const isToast = method.key === 'toast';
  const isNoodles = method.key === 'noodles';
  const extras = isCitrusDrink
    ? [
        {
          id: `${slug}-soda`,
          name: 'Chilled Club Soda / Sparkling Water',
          hindiName: 'ठंडा सोडा या पानी',
          metricValue: 400,
          metricUnit: 'ml',
          densityGPerMl: 1.0,
          linkedStepId: `${slug}-step-2`,
          imageKey: 'vessel-glass',
          imageSearchQuery: 'Sparkling water',
          alternatives: [
            {
              id: `${slug}-alt-water`,
              title: 'Chilled Filtered Water',
              hindiTitle: 'ठंडा पानी',
              metricValue: 400,
              metricUnit: 'ml',
              densityGPerMl: 1.0,
              stepAdaptation: 'Pour chilled water for classic non-fizzy shikanji.',
              hindiAdaptation: 'बिना गैस के क्लासिक शिकंजी के लिए ठंडा पानी डालें।',
              voiceDevanagari: 'सोडा न हो तो ठंडा सादा पानी डालें।',
              voiceHinglish: 'Soda na ho to thanda paani daalein.',
              imageKey: 'vessel-glass',
              imageSearchQuery: 'Water',
            },
          ],
        },
        {
          id: `${slug}-mint`,
          name: 'Fresh Mint Leaves (Lightly Muddled)',
          hindiName: 'ताज़ा पुदीना पत्ते',
          metricValue: 15,
          metricUnit: 'g',
          densityGPerMl: 0.4,
          linkedStepId: `${slug}-step-1`,
          imageKey: 'sarson-ka-saag',
          imageSearchQuery: 'Mint leaves',
          alternatives: [
            {
              id: `${slug}-alt-basil`,
              title: 'Sweet Basil / Coriander Hint',
              hindiTitle: 'तुलसी या धनिया पत्ते',
              metricValue: 10,
              metricUnit: 'g',
              densityGPerMl: 0.4,
              stepAdaptation: 'Crush lightly to release fresh herbal aroma.',
              hindiAdaptation: 'हल्का मसल कर खुशबू निकालें।',
              voiceDevanagari: 'पुदीना न हो तो हल्की तुलसी के पत्ते लें।',
              voiceHinglish: 'Pudina na ho to tulsi ke patte use karein.',
              imageKey: 'sarson-ka-saag',
              imageSearchQuery: 'Mint',
            },
          ],
        },
        {
          id: `${slug}-sugar-salt`,
          name: 'Sugar & Black Salt (Kala Namak)',
          hindiName: 'चीनी व काला नमक',
          metricValue: 25,
          metricUnit: 'g',
          densityGPerMl: 0.85,
          linkedStepId: `${slug}-step-1`,
          imageKey: 'ing-sugar',
          imageSearchQuery: 'Sugar',
          alternatives: [
            {
              id: `${slug}-alt-honey`,
              title: 'Honey + Roasted Jeera Pinch',
              hindiTitle: 'शहद व भुना जीरा',
              metricValue: 25,
              metricUnit: 'ml',
              densityGPerMl: 1.3,
              stepAdaptation: 'Stir honey in 30 ml room-temp water first so it dissolves smoothly.',
              hindiAdaptation: 'पहले थोड़े गुनगुने पानी में घोल लें।',
              voiceDevanagari: 'चीनी की जगह शहद और चुटकी भुना जीरा डालें।',
              voiceHinglish: 'Cheeni ki jagah honey aur bhuna jeera daalein.',
              imageKey: 'ing-sugar',
              imageSearchQuery: 'Honey',
            },
          ],
        },
      ]
    : isDrink
    ? [
        {
          id: `${slug}-milk`,
          name: 'Chilled Milk',
          hindiName: 'ठंडा दूध',
          metricValue: 350,
          metricUnit: 'ml',
          densityGPerMl: 1.0,
          linkedStepId: `${slug}-step-2`,
          imageKey: 'ing-milk',
          imageSearchQuery: 'Milk',
          alternatives: [
            {
              id: `${slug}-alt-oat`,
              title: 'Oat / Almond Milk',
              hindiTitle: 'बादाम या ओट दूध',
              metricValue: 350,
              metricUnit: 'ml',
              densityGPerMl: 1.0,
              stepAdaptation: 'Blend cold for creamy froth without ice dilution.',
              hindiAdaptation: 'बिना ज़्यादा बर्फ़ के ठंडा ब्लेंड करें।',
              voiceDevanagari: 'दूध न हो तो बादाम या ओट मिल्क लें।',
              voiceHinglish: 'Doodh na ho to almond ya oat milk lein.',
              imageKey: 'ing-milk',
              imageSearchQuery: 'Almond milk',
            },
          ],
        },
        {
          id: `${slug}-sugar`,
          name: 'Sugar / Honey',
          hindiName: 'चीनी या शहद',
          metricValue: 25,
          metricUnit: 'g',
          densityGPerMl: 0.85,
          linkedStepId: `${slug}-step-2`,
          imageKey: 'ing-sugar',
          imageSearchQuery: 'Sugar',
          alternatives: [
            {
              id: `${slug}-alt-jaggery`,
              title: 'Jaggery Powder (Shakkar)',
              hindiTitle: 'गुड़ पाउडर / शक्कर',
              metricValue: 25,
              metricUnit: 'g',
              densityGPerMl: 0.78,
              stepAdaptation: 'Dissolve with 2 tbsp warm water first for smooth sweetness.',
              hindiAdaptation: 'पहले थोड़े गुनगुने पानी में घोल लें।',
              voiceDevanagari: 'चीनी की जगह गुड़ पाउडर भी डाल सकते हैं।',
              voiceHinglish: 'Cheeni ki jagah gud powder bhi daal sakte hain.',
              imageKey: 'ing-sugar',
              imageSearchQuery: 'Jaggery',
            },
          ],
        },
      ]
    : isToast
    ? [
        {
          id: `${slug}-butter`,
          name: 'Salted Butter',
          hindiName: 'मक्खन',
          metricValue: 30,
          metricUnit: 'g',
          densityGPerMl: 0.91,
          linkedStepId: `${slug}-step-1`,
          imageKey: 'ing-ghee',
          imageSearchQuery: 'Butter',
          alternatives: [
            {
              id: `${slug}-alt-olive`,
              title: 'Olive Oil / Desi Ghee',
              hindiTitle: 'ऑलिव ऑयल या घी',
              metricValue: 25,
              metricUnit: 'ml',
              densityGPerMl: 0.91,
              stepAdaptation: 'Brush evenly across bread slices and toast on low-medium flame.',
              hindiAdaptation: 'ब्रेड पर हल्का ब्रश कर धीमी आंच पर सेंकें।',
              voiceDevanagari: 'मक्खन न हो तो ऑलिव ऑयल या देसी घी लगाएं।',
              voiceHinglish: 'Butter na ho to olive oil ya desi ghee lagayein.',
              imageKey: 'ing-ghee',
              imageSearchQuery: 'Olive oil',
            },
          ],
        },
        {
          id: `${slug}-herbs`,
          name: 'Oregano & Chilli Flakes',
          hindiName: 'ऑरेगैनो व चिली फ्लेक्स',
          metricValue: 5,
          metricUnit: 'g',
          densityGPerMl: 0.45,
          linkedStepId: `${slug}-step-4`,
          imageKey: 'ing-oregano',
          imageSearchQuery: 'Oregano',
          alternatives: [
            {
              id: `${slug}-alt-pepper`,
              title: 'Crushed Black Pepper + Coriander',
              hindiTitle: 'काली मिर्च व हरा धनिया',
              metricValue: 4,
              metricUnit: 'g',
              densityGPerMl: 0.45,
              stepAdaptation: 'Sprinkle right off the tawa so aroma stays fresh.',
              hindiAdaptation: 'गरम तवे से उतारते ही ऊपर से छिड़कें।',
              voiceDevanagari: 'ऑरेगैनो न हो तो काली मिर्च और हरा धनिया डालें।',
              voiceHinglish: 'Oregano na ho to kaali mirch aur hara dhaniya daalein.',
              imageSearchQuery: 'Black pepper',
            },
          ],
        },
        {
          id: `${slug}-cheese-opt`,
          name: 'Grated Cheese & Salt Pinch',
          hindiName: 'कद्दूकस चीज़ व चुटकी नमक',
          metricValue: 50,
          metricUnit: 'g',
          densityGPerMl: 0.55,
          linkedStepId: `${slug}-step-3`,
          imageKey: 'ing-cheese',
          imageSearchQuery: 'Cheese',
          alternatives: [
            {
              id: `${slug}-alt-paneer-spread`,
              title: 'Crumbled Paneer + Milk Splash',
              hindiTitle: 'मसलकर पनीर स्प्रेड',
              metricValue: 50,
              metricUnit: 'g',
              densityGPerMl: 0.75,
              stepAdaptation: 'Cover pan 1 minute on low flame until warm and soft.',
              hindiAdaptation: 'धीमी आंच पर 1 मिनट ढककर पकाएं।',
              voiceDevanagari: 'चीज़ न हो तो मसला पनीर लगा दें।',
              voiceHinglish: 'Cheese na ho to masla hua paneer laga dein.',
              imageSearchQuery: 'Paneer',
            },
          ],
        },
      ]
    : isNoodles
    ? [
        {
          id: `${slug}-oil`,
          name: 'Cooking Oil / Butter',
          hindiName: 'तेल या मक्खन',
          metricValue: 15,
          metricUnit: 'ml',
          densityGPerMl: 0.91,
          linkedStepId: `${slug}-step-1`,
          imageKey: 'ing-ghee',
          imageSearchQuery: 'Butter',
          alternatives: [
            {
              id: `${slug}-alt-ghee-n`,
              title: 'Desi Ghee / Olive Oil',
              hindiTitle: 'देसी घी या ऑलिव ऑयल',
              metricValue: 15,
              metricUnit: 'ml',
              densityGPerMl: 0.91,
              stepAdaptation: 'Sauté aromatics gently without scorching.',
              hindiAdaptation: 'मध्यम आंच पर हल्का भूनें।',
              voiceDevanagari: 'मक्खन न हो तो 1 बड़ा चम्मच तेल या घी डालें।',
              voiceHinglish: 'Butter na ho to 1 bada chamach tel ya ghee daalein.',
              imageKey: 'ing-ghee',
              imageSearchQuery: 'Ghee',
            },
          ],
        },
        {
          id: `${slug}-water-n`,
          name: 'Warm Water (Simmering)',
          hindiName: 'गुनगुना पानी',
          metricValue: 300,
          metricUnit: 'ml',
          densityGPerMl: 1.0,
          linkedStepId: `${slug}-step-3`,
          imageKey: 'masala-chai',
          imageSearchQuery: 'Boiling water',
          alternatives: [
            {
              id: `${slug}-alt-milk-n`,
              title: 'Half Milk + Half Water (Creamy)',
              hindiTitle: 'आधा दूध + आधा पानी',
              metricValue: 300,
              metricUnit: 'ml',
              densityGPerMl: 1.0,
              stepAdaptation: 'Keep flame low so noodles turn silky creamy.',
              hindiAdaptation: 'धीमी आंच रखें ताकि क्रीमी टेक्सचर बने।',
              voiceDevanagari: 'क्रीमी चाहिए तो आधा दूध और आधा पानी मिलाएं।',
              voiceHinglish: 'Creamy chahiye to aadha doodh aur aadha paani milayein.',
              imageKey: 'ing-milk',
              imageSearchQuery: 'Milk',
            },
          ],
        },
        {
          id: `${slug}-tastemaker`,
          name: 'Noodle Masala / Chilli Flakes & Salt',
          hindiName: 'नूडल मसाला, चिली फ्लेक्स व नमक',
          metricValue: 10,
          metricUnit: 'g',
          densityGPerMl: 0.6,
          linkedStepId: `${slug}-step-4`,
          imageKey: 'ing-turmeric',
          imageSearchQuery: 'Garam masala',
          alternatives: [
            {
              id: `${slug}-alt-peri`,
              title: 'Chaat Masala + Black Pepper',
              hindiTitle: 'चाट मसाला + काली मिर्च',
              metricValue: 8,
              metricUnit: 'g',
              densityGPerMl: 0.6,
              stepAdaptation: 'Add on medium flame and toss until glossy.',
              hindiAdaptation: 'चटपटे स्वाद के लिए आख़िर में डालें।',
              voiceDevanagari: 'मसाला न हो तो चाट मसाला और काली मिर्च मिलाएं।',
              voiceHinglish: 'Masala na ho to chaat masala aur kaali mirch milayein.',
              imageSearchQuery: 'Chaat masala',
            },
          ],
        },
      ]
    : [
        {
          id: `${slug}-oil`,
          name: method.key === 'toast' ? 'Salted Butter / Ghee' : 'Cooking Oil / Mustard Oil',
          hindiName: method.key === 'toast' ? 'मक्खन या घी' : 'सरसों / कुकिंग तेल',
          metricValue: method.key === 'fry' ? 30 : 20,
          metricUnit: 'ml',
          densityGPerMl: 0.91,
          linkedStepId: `${slug}-step-1`,
          imageKey: 'ing-ghee',
          imageSearchQuery: method.key === 'toast' ? 'Butter' : 'Cooking oil',
          alternatives: [
            {
              id: `${slug}-alt-ghee`,
              title: 'Desi Ghee / Olive Oil',
              hindiTitle: 'देसी घी या ऑलिव ऑयल',
              metricValue: method.key === 'fry' ? 30 : 20,
              metricUnit: 'ml',
              densityGPerMl: 0.91,
              stepAdaptation: 'Keep flame medium so aromatics turn fragrant without smoking.',
              hindiAdaptation: 'मध्यम आंच रखें ताकि तड़का जले नहीं।',
              voiceDevanagari: 'सरसों का तेल नहीं है तो देसी घी या कोई भी रिफाइंड तेल इस्तेमाल करें।',
              voiceHinglish: 'Mustard oil nahi hai to desi ghee ya koi bhi cooking oil use karein.',
              imageKey: 'ing-ghee',
              imageSearchQuery: 'Ghee',
            },
          ],
        },
        {
          id: `${slug}-jeera`,
          name: 'Cumin Seeds (Jeera)',
          hindiName: 'जीरा',
          metricValue: 5,
          metricUnit: 'g',
          densityGPerMl: 0.55,
          linkedStepId: `${slug}-step-1`,
          imageKey: 'ing-cumin',
          imageSearchQuery: 'Cumin',
          alternatives: [
            {
              id: `${slug}-alt-ajwain`,
              title: 'Carom Seeds (Ajwain) / Rai',
              hindiTitle: 'अजवाइन या राई',
              metricValue: 4,
              metricUnit: 'g',
              densityGPerMl: 0.55,
              stepAdaptation: 'Crackle gently for 10 seconds before adding main items.',
              hindiAdaptation: '10 सेकंड हल्का चटकने दें।',
              voiceDevanagari: 'जीरा न हो तो आधा छोटा चम्मच अजवाइन या राई चटकाएं।',
              voiceHinglish: 'Jeera na ho to aadha chhota chamach ajwain ya rai chatkayein.',
              imageSearchQuery: 'Ajwain',
            },
          ],
        },
        {
          id: `${slug}-spices`,
          name: 'Turmeric, Red Chilli & Salt',
          hindiName: 'हल्दी, लाल मिर्च व नमक',
          metricValue: 8,
          metricUnit: 'g',
          densityGPerMl: 0.6,
          linkedStepId: `${slug}-step-4`,
          imageKey: 'ing-turmeric',
          imageSearchQuery: 'Turmeric',
          alternatives: [
            {
              id: `${slug}-alt-chaat`,
              title: 'Black Pepper + Chaat Masala',
              hindiTitle: 'काली मिर्च + चाट मसाला',
              metricValue: 7,
              metricUnit: 'g',
              densityGPerMl: 0.6,
              stepAdaptation: 'Sprinkle right at the finish with a squeeze of lemon.',
              hindiAdaptation: 'आखिर में नींबू के साथ ऊपर से छिड़कें।',
              voiceDevanagari: 'तीखा हल्का चाहिए तो चाट मसाला और काली मिर्च मिलाएं।',
              voiceHinglish: 'Teekha halka chahiye to chaat masala aur kaali mirch milayein.',
              imageSearchQuery: 'Chaat masala',
            },
          ],
        },
      ];

  const allIngredients = [...coreIngredients, ...extras];
  const mainItem = coreIngredients[0];
  const secondItem = coreIngredients[1] || coreIngredients[0];
  const fatItem = extras[0];
  const tadkaItem = extras[1];
  const spiceItem = extras[2] || extras[1];

  const steps = isDrink
    ? [
        {
          id: `${slug}-step-1`,
          stepNumber: 1,
          title: `Prep ${mainItem.name.split('(')[0].trim()}`,
          hindiTitle: `${mainItem.hindiName.split('(')[0].trim()} तैयार करें`,
          action: 'measure_one_spoon',
          ingredientIdsUsed: [mainItem.id],
          imageKey: mainItem.imageKey,
          parentIngredientKey: mainItem.imageKey,
          imageSearchQuery: mainItem.imageSearchQuery,
          visualCue: {
            label: 'Chilled clean ingredients ready before blending',
            hindiLabel: 'ब्लेंड करने से पहले ठंडा सामान तैयार',
            checkpointText: 'Keep milk and base nicely chilled for thick texture.',
            kind: 'foam_thickness',
          },
          panRubric: {
            moistureTarget: 'creamy',
            targetColorRgb: [195, 165, 132],
            readyVerdict: 'Ready! Add {NEXT} to the jar and blend smooth.',
            waitVerdict: 'Chill the glass 2 mins for extra café-style froth.',
            readyHindi: 'बिल्कुल तैयार! अब दूध डालकर ब्लेंड करें।',
            waitHindi: '2 मिनट ठंडा होने दें।',
          },
          voice: {
            audioAssetKey: '',
            devanagari: `जार में ${mainItem.hindiName.split('(')[0].trim()} डालकर तैयार रखें।`,
            hinglish: `Jar mein ${mainItem.name.split('(')[0].trim()} daalkar taiyaar rakhein.`,
            englishMeaning: `Place ${mainItem.name} into the blender jar.`,
          },
          durationMs: 7000,
        },
        {
          id: `${slug}-step-2`,
          stepNumber: 2,
          title: 'Blend Smooth, Froth & Serve Chilled',
          hindiTitle: 'ब्लेंड कर ठंडा परोसें',
          action: 'froth_whisk',
          ingredientIdsUsed: [fatItem.id, tadkaItem.id],
          imageKey: slug,
          parentIngredientKey: mainItem.imageKey,
          imageSearchQuery: cleanQuery,
          visualCue: {
            label: 'Thick velvety foam crown on top',
            hindiLabel: 'ऊपर गाढ़ा झाग और क्रीमी टेक्सचर',
            checkpointText: 'Pulse 30–40 seconds until smooth and airy.',
            kind: 'foam_thickness',
          },
          panRubric: {
            moistureTarget: 'frothy',
            targetColorRgb: [210, 180, 148],
            readyVerdict: 'Ready! Pour chilled and enjoy.',
            waitVerdict: 'Blend 15 seconds more for finer froth.',
            readyHindi: 'शानदार! ठंडा-ठंडा सर्व करें।',
            waitHindi: '15 सेकंड और ब्लेंड करें।',
          },
          voice: {
            audioAssetKey: '',
            devanagari: 'ठंडा दूध और चीनी डालकर 40 सेकंड ब्लेंड करें और गरमागरम नहीं, ठंडा सर्व करें!',
            hinglish: 'Thanda doodh aur cheeni daalkar 40 sec blend karein aur thanda serve karein!',
            englishMeaning: 'Add chilled milk and sweetener, blend smooth, and serve cold.',
          },
          durationMs: 7500,
        },
      ]
    : [
        {
          id: `${slug}-step-1`,
          stepNumber: 1,
          title: isToast
            ? 'Warm Butter & Lightly Toast Base'
            : isNoodles
            ? 'Warm Butter/Oil & Sauté Aromatics'
            : `Heat ${method.key === 'toast' ? 'Butter' : 'Oil'} & Crackle Jeera`,
          hindiTitle: isToast
            ? 'मक्खन पिघलाकर ब्रेड सेंकें'
            : isNoodles
            ? 'तेल/मक्खन गरम कर तड़का लगाएं'
            : 'तेल गरम कर जीरा चटकाएं',
          action: 'measure_two_spoons',
          ingredientIdsUsed: isToast ? [fatItem.id] : [fatItem.id, tadkaItem.id],
          imageKey: isToast ? fatItem.imageKey : tadkaItem.imageKey,
          parentIngredientKey: 'ing-ghee',
          imageSearchQuery: isToast ? 'Butter' : tadkaItem.imageSearchQuery,
          visualCue: {
            label: isToast
              ? 'Soft melted butter ready to brush evenly'
              : isNoodles
              ? 'Oil shimmering gently with fragrant aromatics'
              : 'Cumin seeds sizzle gently to warm golden-brown',
            hindiLabel: isToast
              ? 'नरम पिघला हुआ मक्खन'
              : 'खुशबूदार हल्का सुनहरा तड़का',
            checkpointText: isToast
              ? 'Keep flame low so garlic and butter never burn.'
              : 'Avoid smoking oil — keep flame medium so aromatics stay fragrant.',
            kind: 'tadka_crackle',
          },
          panRubric: {
            moistureTarget: 'golden',
            targetColorRgb: [168, 122, 62],
            readyVerdict: `Ready! Add {NEXT} now.`,
            waitVerdict: 'Wait 15–20 seconds until pan warms evenly.',
            readyHindi: 'बढ़िया तैयार! अब मुख्य सामग्री डालें।',
            waitHindi: '15 सेकंड रुकें।',
          },
          voice: {
            audioAssetKey: '',
            devanagari: isToast
              ? 'तवे पर मक्खन हल्का पिघलाकर तैयार रखें — आंच धीमी रखें।'
              : isNoodles
              ? 'कड़ाही में 1 बड़ा चम्मच मक्खन या तेल गरम करें।'
              : 'कड़ाही में 2 बड़े चम्मच तेल गरम करें और जीरा हल्का सुनहरा चटकने दें।',
            hinglish: isToast
              ? 'Tave par makhan halka pighlakar dheemi aanch par rakhein.'
              : isNoodles
              ? 'Kadhaai mein 1 bada chamach butter ya oil garam karein.'
              : 'Kadhaai mein 2 bade chamach tel garam karein aur jeera halka sunehra chatakne dein.',
            englishMeaning: isToast
              ? 'Melt butter gently on low heat.'
              : 'Heat oil/butter in a heavy kadhai before adding main ingredients.',
          },
          durationMs: 7200,
        },
        {
          id: `${slug}-step-2`,
          stepNumber: 2,
          title: `Sear ${mainItem.name.split('(')[0].trim()} Until Crisp-Golden`,
          hindiTitle: `${mainItem.hindiName.split('(')[0].trim()} सुनहरा भूनें`,
          action: 'saute_toss',
          ingredientIdsUsed: [mainItem.id],
          imageKey: mainItem.imageKey,
          parentIngredientKey: mainItem.imageKey,
          imageSearchQuery: mainItem.imageSearchQuery,
          visualCue: {
            label: 'Light golden crisp edges, tender inside',
            hindiLabel: 'हल्के सुनहरे किनारे और क्रिस्पी टेक्सचर',
            checkpointText: `Spread ${mainItem.name.split('(')[0].trim()} in an even layer and toss every 2 mins so edges crisp cleanly.`,
            kind: 'roast_golden',
          },
          panRubric: {
            moistureTarget: 'golden',
            targetColorRgb: [198, 138, 68],
            readyVerdict: `Perfect golden edges! Now fold in {NEXT}.`,
            waitVerdict: 'Wait 2–3 mins: let raw moisture cook off before adding the next layer.',
            readyHindi: 'बढ़िया सुनहरे किनारे! अब अगली सामग्री मिलाएं।',
            waitHindi: '2–3 मिनट और भूनें।',
          },
          voice: {
            audioAssetKey: '',
            devanagari: `अब कड़ाही में ${mainItem.hindiName.split('(')[0].trim()} फैलाकर मध्यम तेज़ आंच पर 6 से 8 मिनट तक सुनहरा और हल्का क्रिस्पी होने तक भूनें।`,
            hinglish: `Ab ${mainItem.name.split('(')[0].trim()} daalkar 6 se 8 min tak sunehra aur crisp hone tak bhoonein.`,
            englishMeaning: `Spread ${mainItem.name} in a single layer and cook until edges turn crisp golden.`,
          },
          durationMs: 8200,
        },
        {
          id: `${slug}-step-3`,
          stepNumber: 3,
          title:
            secondItem.id !== mainItem.id
              ? `Add ${secondItem.name.split('(')[0].trim()} & Sauté Evenly`
              : 'Cover Briefly & Steam Tender',
          hindiTitle:
            secondItem.id !== mainItem.id
              ? `${secondItem.hindiName.split('(')[0].trim()} डालकर मिलाएं`
              : 'हल्का ढककर नरम पकाएं',
          action: 'stir_simmer',
          ingredientIdsUsed: [secondItem.id],
          imageKey: secondItem.imageKey,
          parentIngredientKey: mainItem.imageKey,
          imageSearchQuery: secondItem.imageSearchQuery,
          visualCue: {
            label:
              secondItem.id !== mainItem.id
                ? 'Onions/aromatics turn translucent & caramelized brown'
                : 'Fork glides cleanly through tender pieces',
            hindiLabel: 'खुशबूदार और हल्का गुलाबी-सुनहरा रंग',
            checkpointText: 'Keep tossing gently on medium flame without covering tightly so crispness stays locked.',
            kind: 'simmer_color',
          },
          panRubric: {
            moistureTarget: 'dry',
            targetColorRgb: [184, 118, 66],
            readyVerdict: 'Aromatic and evenly browned! Add {NEXT} now.',
            waitVerdict: 'Toss 2 mins more until raw edges turn glossy translucent.',
            readyHindi: 'लाजवाब रंग आ गया! अब मसाले डालें।',
            waitHindi: '2 मिनट और चलाएं।',
          },
          voice: {
            audioAssetKey: '',
            devanagari:
              secondItem.id !== mainItem.id
                ? `अब ${secondItem.hindiName.split('(')[0].trim()} डालें और लगातार चलाते हुए गुलाबी-सुनहरा और हल्का क्रिस्पी होने तक भूनें।`
                : 'धीमी-मध्यम आंच पर हल्का चलाकर पूरी तरह नरम और सुनहरा होने तक पकाएं।',
            hinglish:
              secondItem.id !== mainItem.id
                ? `Ab ${secondItem.name.split('(')[0].trim()} daalein aur sunehra bhunein.`
                : 'Dheemi-madhyam aanch par pakakar naram aur sunehra karein.',
            englishMeaning: `Add ${secondItem.name} and sauté until nicely browned and aromatic.`,
          },
          durationMs: 7800,
        },
        {
          id: `${slug}-step-4`,
          stepNumber: 4,
          title: isToast
            ? 'Finish with Oregano & Chilli Flakes — Serve Crispy!'
            : isNoodles
            ? 'Toss with Noodle Masala & Serve Steaming!'
            : 'Season with Turmeric, Chilli & Salt — Serve Crisp!',
          hindiTitle: isToast
            ? 'ऑरेगैनो व चिली फ्लेक्स छिड़ककर परोसें'
            : isNoodles
            ? 'नूडल मसाला मिलाकर गरमागरम परोसें'
            : 'हल्दी, मिर्च व नमक मिलाकर परोसें',
          action: 'taste_finish',
          ingredientIdsUsed: isToast ? [tadkaItem.id] : [spiceItem.id],
          imageKey: hasPotato && hasOnion ? mainItem.imageKey : slug,
          parentIngredientKey: mainItem.imageKey,
          imageSearchQuery: hasPotato && hasOnion ? 'Aloo fry' : cleanQuery,
          visualCue: {
            label: isToast
              ? 'Golden crisp edges with fragrant herb dusting'
              : isNoodles
              ? 'Glossy coated noodles with zero excess water'
              : 'Even golden spice coat & crisp sizzling texture',
            hindiLabel: isToast
              ? 'सुनहरे क्रिस्पी किनारे और हर्ब्स की खुशबू'
              : 'मसालों की चमकदार परत और गरमागरम क्रंच',
            checkpointText: isToast
              ? 'Sprinkle oregano & chilli flakes off-flame so flavor stays vibrant.'
              : 'Toss dry spices 60–90 seconds at the end so salt never draws excess water early.',
            kind: 'roast_golden',
          },
          panRubric: {
            moistureTarget: 'golden',
            targetColorRgb: [194, 114, 48],
            readyVerdict: `${dishTitle} is ready—serve hot!`,
            waitVerdict: 'Give 1 quick high-flame toss to finish evenly.',
            readyHindi: `गरमागरम ${dishHindi} तैयार है — तुरंत सर्व करें!`,
            waitHindi: '1 मिनट और तेज़ चलाएं।',
          },
          voice: {
            audioAssetKey: '',
            devanagari: isToast
              ? `ऊपर से ऑरेगैनो और चिली फ्लेक्स छिड़कें। गरमागरम ${dishHindi} तैयार है!`
              : isNoodles
              ? `नूडल मसाला और चिली फ्लेक्स डालकर 1 मिनट चलाएं। गरमागरम ${dishHindi} तैयार है!`
              : `आखिर में हल्दी, लाल मिर्च और नमक डालकर 1 मिनट तेज़ चलाएं। गरमागरम ${dishHindi} तैयार है!`,
            hinglish: isToast
              ? `Upar se oregano aur chilli flakes daalein. Garmagaram ${dishTitle} taiyaar hai!`
              : isNoodles
              ? `Noodle masala daalkar 1 min toss karein. Garmagaram ${dishTitle} taiyaar hai!`
              : `Aakhir mein haldi, laal mirch aur namak daalkar 1 min toss karein. Garmagaram ${dishTitle} taiyaar hai!`,
            englishMeaning: `Season, toss briefly, and serve ${dishTitle} steaming hot!`,
          },
          durationMs: 7200,
        },
      ];

  return {
    id: slug,
    cuisine: 'Indian',
    name: dishTitle,
    hindiName: dishHindi,
    tagline: `${method.label} · real ingredients, exact metric + Mera Bartan & culinary-safe swaps`,
    prepMinutes: method.prepMinutes,
    prepTime: `${method.prepMinutes} mins`,
    baseServings: 2,
    heroImageKey: mainItem.imageKey,
    imageSearchQuery: mainItem.imageSearchQuery,
    sareeTheme: method.sareeTheme,
    sourceType: 'smart_local',
    introVoice: {
      audioAssetKey: '',
      devanagari: `नमस्ते! आज हम बनाएंगे ${dishHindi}। बाईं तरफ़ हर सामान का सटीक नाप और दाईं तरफ़ आसान विकल्प देखिए।`,
      hinglish: `Namaste! Aaj hum banayenge ${dishTitle}. Left side mein exact naap aur right side mein smart Indian substitutes dekhiye.`,
      englishMeaning: `Welcome! Today we are cooking ${dishTitle} with exact metric + household measurements.`,
    },
    ingredients: allIngredients,
    steps,
  };
}

/**
 * 3-Tier Never-Fail Recipe Resolver — ALWAYS returns a genuine, playable recipe with zero error screens!
 */
export async function fetchOrGenerateRecipe(query, recipeApiUrl = '') {
  const clean = String(query || '').trim();
  if (!clean) {
    return { recipe: seedRecipes[0], error: null };
  }

  // Tier 1: Verified Seed Library (instant)
  const seedHit = matchSeedRecipe(clean);
  if (seedHit) return { recipe: seedHit, error: null };

  // Tier 2A: Live AWS Lambda / AI Endpoint (when configured in Kiro settings)
  if (recipeApiUrl && recipeApiUrl.trim()) {
    try {
      const res = await fetch(recipeApiUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishPrompt: clean, strictSchema: true }),
      });
      if (res.ok) {
        const json = await res.json();
        const candidate = json?.recipe || json;
        if (validateRecipeSchema(candidate)) {
          return {
            recipe: { ...candidate, sourceType: 'aws_lambda' },
            error: null,
          };
        }
      }
    } catch {
      // Fall through silently to Tier 2B / Tier 3
    }
  }

  // Tier 2B: Free public TheMealDB API for standard dishes (when online & matching)
  const mealDbHit = await fetchFromTheMealDb(clean);
  if (mealDbHit) {
    return { recipe: mealDbHit, error: null };
  }

  // Tier 3: Smart Local Ingredient & Method Composer (zero-config, NEVER fails!)
  return {
    recipe: buildSmartLocalRecipe(clean),
    error: null,
  };
}
