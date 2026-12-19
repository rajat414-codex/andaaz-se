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
import { TutorialVideoPlayer } from './components/app/TutorialVideoPlayer';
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
  const [lastSceneMeta, setLastSceneMeta] = useState<{
    key: string;
    assetKey: string;
    devanagari: string;
    hinglish: string;
    durationMs: number;
  } | null>(null);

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
    (dish: DishRecipe) => {
      sceneAudio.unlockSpeechAndAudio();
      sceneAudio.stop();
      setRecipes((prev) => (prev.some((r) => r.id === dish.id) ? prev : [dish, ...prev]));
      setActiveDishId(dish.id);
      setAppliedAlternatives({});
      setServings(dish.baseServings || 2);
      setLastSceneMeta(null);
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
          activateRecipe(recipe as DishRecipe);
        }
      } finally {
        setIsGenerating(false);
      }
    },
    [activateRecipe, awsConfig.recipeApiUrl, sceneAudio]
  );

  const handleOpenDish = useCallback(
    (dish: DishRecipe) => {
      activateRecipe(dish);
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

  const handlePlaySceneNarration = useCallback(
    (req: {
      key: string;
      assetKey: string;
      devanagari: string;
      hinglish: string;
      durationMs: number;
      onFinished?: () => void;
    }) => {
      sceneAudio.unlockSpeechAndAudio();
      setLastSceneMeta({
        key: req.key,
        assetKey: req.assetKey,
        devanagari: req.devanagari,
        hinglish: req.hinglish,
        durationMs: req.durationMs,
      });
      void sceneAudio.loadAndPlayScene({
        sceneKey: req.key,
        audioAssetKey: req.assetKey,
        textDevanagari: req.devanagari,
        textHinglish: req.hinglish,
        customAudioUrl: customAudioMap[req.key],
        fallbackDurationMs: req.durationMs,
        awsConfig,
        onSceneFinished: req.onFinished,
      });
    },
    [awsConfig, customAudioMap, sceneAudio]
  );

  const handleApplyAlternative = useCallback(
    (ingId: string, alt: IngredientAlternative, speak = true) => {
      if (!activeRecipe) return;
      setAppliedAlternatives((prev) => ({ ...prev, [ingId]: alt }));
      if (!speak) return;
      sceneAudio.unlockSpeechAndAudio();
      const key = `${activeRecipe.id}:alt:${alt.id}`;
      void sceneAudio.loadAndPlayScene({
        sceneKey: key,
        audioAssetKey: '',
        textDevanagari: alt.voiceDevanagari,
        textHinglish: alt.voiceHinglish,
        customAudioUrl: customAudioMap[key],
        fallbackDurationMs: 6500,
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

  const activeSceneKey = lastSceneMeta?.key || (activeRecipe ? `${activeRecipe.id}:intro` : '');
  const activeScriptText =
    lastSceneMeta?.devanagari || (activeRecipe ? activeRecipe.introVoice.devanagari : '');

  const handleTestActiveVoice = useCallback(() => {
    if (!activeRecipe) return;
    if (lastSceneMeta) {
      handlePlaySceneNarration(lastSceneMeta);
      return;
    }
    handlePlaySceneNarration({
      key: `${activeRecipe.id}:intro`,
      assetKey: activeRecipe.introVoice.audioAssetKey,
      devanagari: activeRecipe.introVoice.devanagari,
      hinglish: activeRecipe.introVoice.hinglish,
      durationMs: 10000,
    });
  }, [activeRecipe, handlePlaySceneNarration, lastSceneMeta]);

  return (
    <>
      {view === 'cook' && activeRecipe ? (
        <TutorialVideoPlayer
          recipe={activeRecipe}
          selectedVessel={selectedVessel}
          servings={servings}
          awsConfig={awsConfig}
          appliedAlternatives={appliedAlternatives}
          isAudioPlaying={sceneAudio.isPlaying}
          isMuted={sceneAudio.isMuted}
          audioBlocked={sceneAudio.audioBlocked}
          audioProgress={sceneAudio.progress}
          speechAmplitude={sceneAudio.amplitude}
          activeVoiceName={sceneAudio.activeVoiceName}
          onSelectVessel={setSelectedVesselId}
          onChangeServings={setServings}
          onApplyAlternative={handleApplyAlternative}
          onPlaySceneNarration={handlePlaySceneNarration}
          onPauseAudio={sceneAudio.pause}
          onResumeAudio={sceneAudio.resume}
          onStopAudio={sceneAudio.stop}
          onToggleMute={sceneAudio.toggleMute}
          onSetPlaybackSpeed={sceneAudio.setPlaybackSpeed}
          onPlayChime={sceneAudio.playKitchenChime}
          onOpenAudioModal={() => setIsAudioModalOpen(true)}
          onExit={handleGoHome}
          onCookAnother={() => scrollToSection('verified-dishes')}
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
