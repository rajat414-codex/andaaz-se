import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSeedRecipes, fetchOrGenerateRecipe } from './services/recipeApi';
import { getDefaultAwsConfig } from './services/awsConfig';
import { useSceneAudio } from './hooks/useSceneAudio';
import {
  AwsConfigState,
  DishRecipe,
  IngredientAlternative,
} from './types/cooking';
import { MERA_BARTAN_VESSELS, VesselId } from './utils/measurements';
import { SiteNavbar, AppView } from './components/app/SiteNavbar';
import { SiteFooter } from './components/app/SiteFooter';
import { HomeView } from './components/app/HomeView';
import { CookModeView } from './components/app/CookModeView';
import { DecodeRawRecipeView } from './components/app/DecodeRawRecipeView';
import { AudioAssetsModal } from './components/ui/AudioAssetsModal';

function normalizeSeedList(raw: DishRecipe[]): DishRecipe[] {
  return raw.map((r) => ({
    ...r,
    sourceType: r.sourceType || 'verified_seed',
  }));
}

export function App() {
  const [recipes, setRecipes] = useState<DishRecipe[]>(() =>
    normalizeSeedList(getSeedRecipes() as DishRecipe[])
  );
  const [activeDishId, setActiveDishId] = useState<string>(
    () => (getSeedRecipes()[0] as DishRecipe | undefined)?.id || ''
  );
  const [view, setView] = useState<AppView>('home');
  const [cookStage, setCookStage] = useState<'ingredients' | 'cooking'>('ingredients');
  const [stepIndex, setStepIndex] = useState<number>(0);

  const [selectedVesselId, setSelectedVesselId] = useState<VesselId>('steel_glass');
  const [servings, setServings] = useState<number>(
    () => (getSeedRecipes()[0] as DishRecipe | undefined)?.baseServings || 2
  );
  const [appliedAlternatives, setAppliedAlternatives] = useState<
    Record<string, IngredientAlternative>
  >({});

  const [awsConfig, setAwsConfig] = useState<AwsConfigState>(() => getDefaultAwsConfig());
  const [customAudioMap, setCustomAudioMap] = useState<Record<string, string>>({});
  const [customHostPoses, setCustomHostPoses] = useState<Record<string, string>>({});
  const [isAudioModalOpen, setIsAudioModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const sceneAudio = useSceneAudio();

  // Preload verified 5th hero dish (Masala Chai) cleanly from Tier 1 seed library
  useEffect(() => {
    let active = true;
    const loadFifthSeed = async () => {
      const { recipe } = await fetchOrGenerateRecipe('masala chai', '');
      if (!active || !recipe) return;
      const chai = { ...(recipe as DishRecipe), sourceType: 'verified_seed' as const };
      setRecipes((prev) => (prev.some((r) => r.id === chai.id) ? prev : [...prev, chai]));
    };
    void loadFifthSeed();
    return () => {
      active = false;
    };
  }, []);

  const verifiedDishes = useMemo(
    () => recipes.filter((r) => r.sourceType === 'verified_seed'),
    [recipes]
  );

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.id === activeDishId) || recipes[0],
    [activeDishId, recipes]
  );

  const selectedVessel = useMemo(
    () =>
      MERA_BARTAN_VESSELS.find((v) => v.id === selectedVesselId) || MERA_BARTAN_VESSELS[2],
    [selectedVesselId]
  );

  const scrollToSection = useCallback(
    (sectionId: string) => {
      if (view !== 'home') {
        sceneAudio.stop();
        setView('home');
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
        return;
      }
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    },
    [sceneAudio, view]
  );

  const activateRecipe = useCallback(
    (dish: DishRecipe, startStage: 'ingredients' | 'cooking' = 'ingredients') => {
      sceneAudio.unlockSpeechAndAudio();
      sceneAudio.stop();
      setRecipes((prev) => (prev.some((r) => r.id === dish.id) ? prev : [dish, ...prev]));
      setActiveDishId(dish.id);
      setAppliedAlternatives({});
      setStepIndex(0);
      setServings(dish.baseServings || 2);
      setCookStage(startStage);
      setView('cook');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [sceneAudio]
  );

  const handleStartDish = useCallback(
    async (query: string) => {
      const clean = query.trim();
      if (!clean) return;
      sceneAudio.unlockSpeechAndAudio();
      setIsGenerating(true);
      try {
        const { recipe } = await fetchOrGenerateRecipe(clean, awsConfig.recipeApiUrl);
        if (recipe) {
          activateRecipe(recipe as DishRecipe, 'ingredients');
        }
      } finally {
        setIsGenerating(false);
      }
    },
    [activateRecipe, awsConfig.recipeApiUrl, sceneAudio]
  );

  const handleOpenDish = useCallback(
    (dish: DishRecipe) => {
      activateRecipe(dish, 'ingredients');
    },
    [activateRecipe]
  );

  const handleGoHome = useCallback(() => {
    sceneAudio.stop();
    setView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [sceneAudio]);

  const handleGoCook = useCallback(() => {
    sceneAudio.unlockSpeechAndAudio();
    setView('cook');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [sceneAudio]);

  const handleGoDecode = useCallback(() => {
    sceneAudio.stop();
    setView('decode');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [sceneAudio]);

  const handlePlayCurrentVoice = useCallback(
    (devanagari: string, hinglish: string, key: string) => {
      if (!activeRecipe) return;
      sceneAudio.unlockSpeechAndAudio();
      const isIntro = key.endsWith(':intro');
      const stepMatch = !isIntro
        ? activeRecipe.steps.find((s) => key.endsWith(`:${s.id}`))
        : undefined;
      const assetKey = isIntro
        ? activeRecipe.introVoice.audioAssetKey
        : stepMatch?.voice.audioAssetKey || '';
      const durationMs = isIntro ? 10000 : stepMatch?.durationMs || 9000;

      void sceneAudio.loadAndPlayScene({
        sceneKey: key,
        audioAssetKey: assetKey,
        textDevanagari: devanagari,
        textHinglish: hinglish,
        customAudioUrl: customAudioMap[key],
        fallbackDurationMs: durationMs,
        awsConfig,
      });
    },
    [activeRecipe, awsConfig, customAudioMap, sceneAudio]
  );

  const handleApplyAlternative = useCallback(
    (ingId: string, alt: IngredientAlternative) => {
      if (!activeRecipe) return;
      sceneAudio.unlockSpeechAndAudio();
      setAppliedAlternatives((prev) => ({ ...prev, [ingId]: alt }));
      const key = `${activeRecipe.id}:alt:${alt.id}`;
      void sceneAudio.loadAndPlayScene({
        sceneKey: key,
        audioAssetKey: '',
        textDevanagari: alt.voiceDevanagari,
        textHinglish: alt.voiceHinglish,
        customAudioUrl: customAudioMap[key],
        fallbackDurationMs: 7000,
        awsConfig,
      });
    },
    [activeRecipe, awsConfig, customAudioMap, sceneAudio]
  );

  const handleAttachAudioUrl = useCallback((sceneKey: string, url: string) => {
    setCustomAudioMap((prev) => ({ ...prev, [sceneKey]: url }));
  }, []);

  const handleUploadHostPose = useCallback((poseKey: string, url: string) => {
    setCustomHostPoses((prev) => ({ ...prev, [poseKey]: url }));
  }, []);

  const activeStep = activeRecipe?.steps[stepIndex] || activeRecipe?.steps[0];
  const activeSceneKey = activeRecipe
    ? cookStage === 'ingredients'
      ? `${activeRecipe.id}:intro`
      : `${activeRecipe.id}:${activeStep?.id || 'step-1'}`
    : '';
  const activeScriptText = activeRecipe
    ? cookStage === 'ingredients'
      ? activeRecipe.introVoice.devanagari
      : activeStep?.voice.devanagari || ''
    : '';

  const handleTestActiveVoice = useCallback(() => {
    if (!activeRecipe) return;
    if (cookStage === 'ingredients') {
      handlePlayCurrentVoice(
        activeRecipe.introVoice.devanagari,
        activeRecipe.introVoice.hinglish,
        `${activeRecipe.id}:intro`
      );
    } else if (activeStep) {
      handlePlayCurrentVoice(
        activeStep.voice.devanagari,
        activeStep.voice.hinglish,
        `${activeRecipe.id}:${activeStep.id}`
      );
    }
  }, [activeRecipe, activeStep, cookStage, handlePlayCurrentVoice]);

  return (
    <>
      {view === 'cook' && activeRecipe ? (
        <CookModeView
          recipe={activeRecipe}
          stage={cookStage}
          stepIndex={stepIndex}
          selectedVessel={selectedVessel}
          servings={servings}
          awsConfig={awsConfig}
          appliedAlternatives={appliedAlternatives}
          isPlaying={sceneAudio.isPlaying}
          isMuted={sceneAudio.isMuted}
          audioBlocked={sceneAudio.audioBlocked}
          speechAmplitude={sceneAudio.amplitude}
          activeVoiceName={sceneAudio.activeVoiceName}
          visemeRef={sceneAudio.visemeRef}
          amplitudeRef={sceneAudio.amplitudeRef}
          customHostPoses={customHostPoses}
          onChangeStage={(next) => {
            sceneAudio.stop();
            setCookStage(next);
          }}
          onChangeStepIndex={setStepIndex}
          onSelectVessel={setSelectedVesselId}
          onChangeServings={setServings}
          onApplyAlternative={handleApplyAlternative}
          onPlayCurrentVoice={handlePlayCurrentVoice}
          onStopVoice={sceneAudio.stop}
          onToggleMute={sceneAudio.toggleMute}
          onPlayChime={sceneAudio.playKitchenChime}
          onOpenAudioModal={() => setIsAudioModalOpen(true)}
          onExit={handleGoHome}
        />
      ) : (
        <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#201612]">
          <SiteNavbar
            view={view}
            selectedVesselName={selectedVessel.name}
            onGoHome={handleGoHome}
            onGoCook={handleGoCook}
            onGoDecode={handleGoDecode}
            onScrollHowItWorks={() => scrollToSection('how-it-works')}
            onScrollDishes={() => scrollToSection('verified-dishes')}
            onOpenAudioSettings={() => setIsAudioModalOpen(true)}
          />

          <main className="flex-1">
            {view === 'home' && (
              <HomeView
                verifiedDishes={verifiedDishes}
                awsConfig={awsConfig}
                isGenerating={isGenerating}
                onStartDish={handleStartDish}
                onOpenDish={handleOpenDish}
                onScrollDishes={() => scrollToSection('verified-dishes')}
              />
            )}

            {view === 'decode' && (
              <DecodeRawRecipeView
                onBackHome={handleGoHome}
                onDecodedDish={handleStartDish}
              />
            )}
          </main>

          <SiteFooter
            onGoHome={handleGoHome}
            onScrollDishes={() => scrollToSection('verified-dishes')}
            onGoDecode={handleGoDecode}
            onGoCook={handleGoCook}
            onOpenAudioSettings={() => setIsAudioModalOpen(true)}
          />
        </div>
      )}

      {activeRecipe && (
        <AudioAssetsModal
          isOpen={isAudioModalOpen}
          onClose={() => setIsAudioModalOpen(false)}
          recipe={activeRecipe}
          activeSceneKey={activeSceneKey}
          activeScriptText={activeScriptText}
          activeVoiceName={sceneAudio.activeVoiceName}
          availableVoices={sceneAudio.availableVoices}
          awsConfig={awsConfig}
          onChangeAwsConfig={setAwsConfig}
          onAttachAudioUrl={handleAttachAudioUrl}
          onTestActiveVoice={handleTestActiveVoice}
          customAudioMap={customAudioMap}
          customHostPoses={customHostPoses}
          onUploadHostPose={handleUploadHostPose}
        />
      )}
    </>
  );
}

export default App;
