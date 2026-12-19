import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { HEIRLOOM_RECIPES, INITIAL_DEMO_STATS } from './data/heirloomRecipes';
import { fetchOrGenerateRecipe } from './services/recipeApi';
import { getVaultPhotoSync } from './services/mediaResolver';
import { AppRoute, HeirloomRecipe } from './types/heirloom';
import { Navbar } from './components/heirloom/Navbar';
import { Footer } from './components/heirloom/Footer';
import { HomePage } from './components/heirloom/HomePage';
import { DashboardPage } from './components/heirloom/DashboardPage';
import { ExplorePage } from './components/heirloom/ExplorePage';
import { RecordPage } from './components/heirloom/RecordPage';
import { RecipeDetailPage } from './components/heirloom/RecipeDetailPage';
import { CookingModePage } from './components/heirloom/CookingModePage';

function adaptGeneratedRecipeToHeirloom(raw: Record<string, unknown>, spokenBy = 'AndaaZ Se Kitchen AI'): HeirloomRecipe {
  const id = String(raw.id || `custom-${Date.now()}`);
  const name = String(raw.name || 'Family Recipe');
  const rawIngs = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const heroKey = String(raw.heroImageKey || '');
  const vaultHit = heroKey ? getVaultPhotoSync(heroKey, '') : null;
  const safePhoto = vaultHit?.url || '/photos/indian-cuisine.jpg';

  return {
    id,
    title: name,
    shortTitle: name,
    categoryEyebrow: 'STRUCTURED CUSTOM RECIPE',
    categoryLabel: 'Main Course',
    regionalStyle: String(raw.cuisine || 'Indian Home Style'),
    sourceLabel: 'Smart Capture',
    recordedBy: 'Anjali Sharma',
    spokenBy,
    description: String(raw.tagline || 'Real ingredients paired with exact and household measurements.'),
    prepTime: '10 mins',
    cookTime: String(raw.prepTime || '20 mins'),
    totalTimeLabel: String(raw.prepTime || '25 mins'),
    baseServings: Number(raw.baseServings || 2),
    servingsRangeLabel: `${Number(raw.baseServings || 2)} servings`,
    familyStyle: 'Home Kitchen • Paired Measures',
    heroPhoto: safePhoto,
    cookingPhoto: safePhoto,
    saved: true,
    ingredients: rawIngs.map((ing: Record<string, unknown>, idx: number) => {
      const val = Number(ing.metricValue || 1);
      const rawUnit = String(ing.metricUnit || 'g');
      const unit: 'g' | 'ml' | 'tbsp' | 'tsp' | 'pcs' =
        rawUnit === 'ml' || rawUnit === 'g' || rawUnit === 'tbsp' || rawUnit === 'tsp'
          ? rawUnit
          : 'pcs';
      const label = String(ing.name || `Ingredient ${idx + 1}`);
      const isOilOrSpice = /oil|ghee|butter|cumin|jeera|turmeric|salt|sugar|masala|oregano/i.test(label);
      const household =
        rawUnit === 'ml' && val >= 100
          ? `${Math.max(1, Math.round(val / 250))} steel glass`
          : isOilOrSpice
          ? `${Math.max(1, Math.round(val / (val <= 12 ? 5 : 15)))} ${val <= 12 ? 'chhote chamach' : 'bade chamach'}`
          : `${Math.max(1, Math.round(val / 160))} katori`;
      return {
        id: String(ing.id || `${id}-i-${idx}`),
        label,
        metricQty: val,
        metricUnit: unit,
        householdNote: household,
        displayText: `${val}${rawUnit === 'count' ? '' : rawUnit} ${label}`,
        shortText: `${val}${rawUnit === 'count' ? '' : rawUnit} ${label.split('(')[0].trim()}`,
      };
    }),
    steps: rawSteps.map((st: Record<string, unknown>, idx: number) => {
      const cue = (st.visualCue || {}) as Record<string, unknown>;
      const voice = (st.voice || {}) as Record<string, unknown>;
      return {
        id: String(st.id || `${id}-s-${idx}`),
        stepNumber: idx + 1,
        title: String(st.title || `Step ${idx + 1}`),
        instruction: String(cue.checkpointText || voice.englishMeaning || cue.label || ''),
        hindiVoice: String(voice.devanagari || ''),
        hinglishVoice: String(voice.hinglish || ''),
        timerSeconds: 300,
        photo: safePhoto,
        importantCue: String(cue.label || 'Watch aroma, texture, and golden edge color before advancing.'),
        familyTip: String(cue.hindiLabel || 'Taste and adjust seasoning right at the end.'),
        ingredientIds: Array.isArray(st.ingredientIdsUsed) ? (st.ingredientIdsUsed as string[]) : [],
        summaryLabel: String(st.title || `Step ${idx + 1}`),
      };
    }),
    aiCues: {
      technique: 'Balanced heat with exact metric and household spoon/katori ratios.',
      visualCue: 'Follow golden-brown color and moisture sheen milestones before advancing.',
      texture: 'Cooked evenly without excess oil or mushiness.',
      familyTip: 'Keep dry spices crisp and aromatic by adding them on gentle heat.',
    },
    familyNotes:
      'Captured through AndaaZ Se smart structuring—pairing exact grams and milliliters with familiar home vessels.',
  };
}

export function App() {
  const [recipes, setRecipes] = useState<HeirloomRecipe[]>(HEIRLOOM_RECIPES);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(HEIRLOOM_RECIPES.filter((r) => r.saved).map((r) => [r.id, true]))
  );
  const [stats, setStats] = useState(INITIAL_DEMO_STATS);
  const [route, setRoute] = useState<AppRoute>({ view: 'home' });
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const navigate = (next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleScrollHowItWorks = () => {
    if (route.view !== 'home') {
      setRoute({ view: 'home' });
      window.setTimeout(() => {
        document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
      return;
    }
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  const activeRecipe = useMemo(() => {
    if (route.view === 'recipe' || route.view === 'cook') {
      return recipes.find((r) => r.id === route.recipeId) || recipes[0];
    }
    return recipes[0];
  }, [recipes, route]);

  const handleToggleSave = (recipeId: string) => {
    setSavedIds((prev) => {
      const next = !prev[recipeId];
      setStats((s) => ({
        ...s,
        totalRecipesSaved: Math.max(0, s.totalRecipesSaved + (next ? 1 : -1)),
      }));
      return { ...prev, [recipeId]: next };
    });
  };

  const handleUpdateRecipe = (updated: HeirloomRecipe) => {
    setRecipes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  };

  const handleFinishCapture = (meta: { titleHint: string; language: string }) => {
    const match =
      recipes.find((r) =>
        meta.titleHint.toLowerCase().includes(r.shortTitle.toLowerCase())
      ) || recipes[0];
    setStats((s) => ({
      ...s,
      recentlyAdded: s.recentlyAdded + 1,
    }));
    setIsSignedIn(true);
    navigate({ view: 'recipe', recipeId: match.id, justGenerated: true });
  };

  const handleGenerateCustomDish = async (query: string) => {
    const existing = recipes.find(
      (r) =>
        r.title.toLowerCase() === query.toLowerCase() ||
        r.shortTitle.toLowerCase() === query.toLowerCase()
    );
    if (existing) {
      navigate({ view: 'recipe', recipeId: existing.id });
      return;
    }

    setIsGenerating(true);
    try {
      const { recipe: raw } = await fetchOrGenerateRecipe(query, '');
      if (raw) {
        const adapted = adaptGeneratedRecipeToHeirloom(raw as Record<string, unknown>);
        setRecipes((prev) => (prev.some((r) => r.id === adapted.id) ? prev : [adapted, ...prev]));
        setSavedIds((prev) => ({ ...prev, [adapted.id]: true }));
        setStats((s) => ({
          ...s,
          totalRecipesSaved: s.totalRecipesSaved + 1,
          recentlyAdded: s.recentlyAdded + 1,
        }));
        navigate({ view: 'recipe', recipeId: adapted.id, justGenerated: true });
      }
    } finally {
      setIsGenerating(false);
    }
  };

  // Dedicated distraction-free View 5: Interactive Cooking Mode
  if (route.view === 'cook') {
    return <CookingModePage recipe={activeRecipe} onNavigate={navigate} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#201612]">
      <Navbar
        route={route}
        isSignedIn={isSignedIn}
        onNavigate={navigate}
        onOpenSignIn={() => setShowSignInModal(true)}
        onScrollHowItWorks={handleScrollHowItWorks}
      />

      <main className="flex-1">
        {route.view === 'home' && <HomePage recipes={recipes} onNavigate={navigate} />}
        {route.view === 'dashboard' && (
          <DashboardPage recipes={recipes} stats={stats} onNavigate={navigate} />
        )}
        {route.view === 'explore' && (
          <ExplorePage
            recipes={recipes}
            isGenerating={isGenerating}
            onNavigate={navigate}
            onGenerateCustomDish={handleGenerateCustomDish}
          />
        )}
        {route.view === 'record' && (
          <RecordPage
            initialTab={route.initialTab}
            onNavigate={navigate}
            onFinishCapture={handleFinishCapture}
          />
        )}
        {route.view === 'recipe' && (
          <RecipeDetailPage
            recipe={activeRecipe}
            justGenerated={route.justGenerated}
            isSaved={Boolean(savedIds[activeRecipe.id])}
            onToggleSave={handleToggleSave}
            onUpdateRecipe={handleUpdateRecipe}
            onNavigate={navigate}
          />
        )}
      </main>

      <Footer onNavigate={navigate} onScrollHowItWorks={handleScrollHowItWorks} />

      {/* Clean Editorial Sign-In Modal */}
      {showSignInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#201612]/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-[400px] rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom-hover">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10.5px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
                  DEMO ACCOUNT
                </p>
                <h2 className="font-editorial mt-1 text-[24px] font-semibold text-[#201612]">
                  Welcome to AndaaZ Se
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSignInModal(false)}
                className="rounded-lg p-1 text-[#7A6B60] hover:bg-[#F4ECE2]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#5F534C]">
              Continue as <strong>Anjali Sharma</strong> to explore your family cookbook, record
              new recipes, and launch interactive Cooking Mode.
            </p>
            <button
              type="button"
              onClick={() => {
                setIsSignedIn(true);
                setShowSignInModal(false);
                navigate({ view: 'dashboard' });
              }}
              className="mt-5 w-full rounded-xl bg-[#264222] py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1C3119]"
            >
              Continue as Anjali Sharma
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
