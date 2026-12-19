import { useCallback, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { getAllCuratedRecipes, fetchOrGenerateRecipe } from './services/recipeApi';
import { getDefaultAwsConfig } from './services/awsConfig';
import { useMasterClock } from './hooks/useMasterClock';
import { buildCueQueue } from './utils/cueTimeline';
import {
  AwsConfigState,
  DishRecipe,
  IngredientAlternative,
  VisemeType,
} from './types/cooking';
import { MERA_BARTAN_VESSELS, VesselId } from './utils/measurements';
import { CookingPlayer } from './components/player/CookingPlayer';
import { AudioAssetsModal } from './components/ui/AudioAssetsModal';
import { EditorialGrain } from './components/motion/MotionPrimitives';

export function App() {
  const [recipes, setRecipes] = useState<DishRecipe[]>(() => getAllCuratedRecipes() as DishRecipe[]);
  const [activeDishId, setActiveDishId] = useState<string>(
    () => (getAllCuratedRecipes()[0] as DishRecipe | undefined)?.id || 'gajar-ka-halwa'
  );
  const [playerMode, setPlayerMode] = useState<'idle' | 'active'>('idle');

  const [selectedVesselId, setSelectedVesselId] = useState<VesselId>('steel_glass');
  const [servings, setServings] = useState<number>(
    () => (getAllCuratedRecipes()[0] as DishRecipe | undefined)?.baseServings || 2
  );
  const [appliedAlternatives, setAppliedAlternatives] = useState<
    Record<string, IngredientAlternative>
  >({});

  const [awsConfig, setAwsConfig] = useState<AwsConfigState>(() => getDefaultAwsConfig());
  const [customAudioMap, setCustomAudioMap] = useState<Record<string, string>>({});
  const [customHostPoses, setCustomHostPoses] = useState<Record<string, string>>({});
  const [customHostVideos, setCustomHostVideos] = useState<Record<string, string>>({});
  const [isAudioModalOpen, setIsAudioModalOpen] = useState(false);
  const [showSyncMonitor, setShowSyncMonitor] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activationNonce, setActivationNonce] = useState(0);
  const [introAdvanceNonce, setIntroAdvanceNonce] = useState(0);
  const [lastSceneMeta, setLastSceneMeta] = useState<{
    key: string;
    assetKey: string;
    sceneIndex: number;
    sceneKind: 'welcome' | 'ingredients' | 'step' | 'serve';
    devanagari: string;
    hinglish: string;
    durationMs: number;
  } | null>(null);

  const master = useMasterClock();

  // Quick-pick chips for all 10 curated dishes (exact single-source prepMinutes)
  const quickPickDishes = useMemo(() => recipes.slice(0, 10), [recipes]);

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.id === activeDishId) || recipes[0],
    [activeDishId, recipes]
  );

  const selectedVessel = useMemo(
    () => MERA_BARTAN_VESSELS.find((v) => v.id === selectedVesselId) || MERA_BARTAN_VESSELS[2],
    [selectedVesselId]
  );

  const activateRecipe = useCallback(
    (dish: DishRecipe) => {
      // Unlock audio & speak Scene 0 SYNCHRONOUSLY inside the user's click gesture!
      master.unlockSpeechAndAudio();
      setRecipes((prev) => (prev.some((r) => r.id === dish.id) ? prev : [dish, ...prev]));
      setActiveDishId(dish.id);
      setAppliedAlternatives({});
      setServings(dish.baseServings || 2);
      setLastSceneMeta(null);
      setActivationNonce((n) => n + 1);
      setPlayerMode('active');

      const introCue = buildCueQueue(dish, 0, {}, selectedVessel, 1, 1)[0];
      if (introCue) {
        const introKey = `${dish.id}:${introCue.audioKey}`;
        setLastSceneMeta({
          key: introKey,
          assetKey: `${dish.id}/${introCue.audioKey}.mp3`,
          sceneIndex: 0,
          sceneKind: 'welcome',
          devanagari: introCue.spokenText,
          hinglish: introCue.subtitleEn,
          durationMs: introCue.estDurationMs,
        });
        master.playSceneSync({
          sceneKey: introKey,
          sceneKind: 'welcome',
          audioAssetKey: `${dish.id}/${introCue.audioKey}.mp3`,
          textDevanagari: introCue.spokenText,
          textHinglish: introCue.subtitleEn,
          customAudioUrl: customAudioMap[introKey],
          fallbackDurationMs: introCue.estDurationMs,
          awsConfig,
          onSceneFinished: () => {
            setIntroAdvanceNonce((n) => n + 1);
          },
        });
      }
    },
    [awsConfig, customAudioMap, master, selectedVessel]
  );

  const handleStartDish = useCallback(
    async (query: string) => {
      const clean = query.trim();
      if (!clean) return;
      master.unlockSpeechAndAudio();
      setIsGenerating(true);
      try {
        const { recipe } = await fetchOrGenerateRecipe(clean, awsConfig.recipeApiUrl);
        if (recipe) activateRecipe(recipe as DishRecipe);
      } finally {
        setIsGenerating(false);
      }
    },
    [activateRecipe, awsConfig.recipeApiUrl, master]
  );

  const handleExitToIdle = useCallback(() => {
    master.stop(true);
    setPlayerMode('idle');
  }, [master]);

  const handlePlaySceneNarration = useCallback(
    (
      req: {
        key: string;
        assetKey: string;
        sceneIndex: number;
        sceneKind: 'welcome' | 'ingredients' | 'step' | 'serve';
        devanagari: string;
        hinglish: string;
        durationMs: number;
        onFinished?: () => void;
      },
      _withSeekBuffer = false
    ) => {
      master.unlockSpeechAndAudio();
      setLastSceneMeta({
        key: req.key,
        assetKey: req.assetKey,
        sceneIndex: req.sceneIndex,
        sceneKind: req.sceneKind,
        devanagari: req.devanagari,
        hinglish: req.hinglish,
        durationMs: req.durationMs,
      });
      master.playSceneSync({
        sceneKey: req.key,
        sceneKind: req.sceneKind,
        audioAssetKey: req.assetKey,
        textDevanagari: req.devanagari,
        textHinglish: req.hinglish,
        customAudioUrl: customAudioMap[req.key],
        fallbackDurationMs: req.durationMs,
        awsConfig,
        onSceneFinished: req.onFinished,
      });
    },
    [awsConfig, customAudioMap, master]
  );

  const handleApplyAlternative = useCallback(
    (ingId: string, alt: IngredientAlternative, speak = true) => {
      if (!activeRecipe) return;
      setAppliedAlternatives((prev) => ({ ...prev, [ingId]: alt }));
      if (!speak) return;
      master.unlockSpeechAndAudio();
      const key = `${activeRecipe.id}:alt:${alt.id}`;
      master.playSceneSync({
        sceneKey: key,
        sceneKind: 'ingredients',
        audioAssetKey: '',
        textDevanagari: alt.voiceDevanagari,
        textHinglish: alt.voiceHinglish,
        customAudioUrl: customAudioMap[key],
        fallbackDurationMs: 5500,
        awsConfig,
      });
    },
    [activeRecipe, awsConfig, customAudioMap, master]
  );

  const handleChangeAwsConfig = useCallback((next: AwsConfigState) => {
    setAwsConfig(next);
    try {
      if (next.preferredBrowserVoiceURI) {
        localStorage.setItem('andaaz_preferred_voice_uri', next.preferredBrowserVoiceURI);
      } else {
        localStorage.removeItem('andaaz_preferred_voice_uri');
      }
      if (next.voiceStyle) {
        localStorage.setItem('andaaz_voice_style', next.voiceStyle);
      }
      if (next.cloudTtsProxyUrl) {
        localStorage.setItem('andaaz_cloud_tts_proxy', next.cloudTtsProxyUrl);
      } else {
        localStorage.removeItem('andaaz_cloud_tts_proxy');
      }
      if (next.cloudTtsProvider) {
        localStorage.setItem('andaaz_cloud_tts_provider', next.cloudTtsProvider);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleTestActiveVoice = useCallback(() => {
    if (!activeRecipe) return;
    if (lastSceneMeta) {
      handlePlaySceneNarration(lastSceneMeta, false);
      return;
    }
    const cue = buildCueQueue(activeRecipe, 1, appliedAlternatives, selectedVessel, 1, 1)[0];
    handlePlaySceneNarration(
      {
        key: `${activeRecipe.id}:intro`,
        assetKey: activeRecipe.introVoice.audioAssetKey,
        sceneIndex: 1,
        sceneKind: 'ingredients',
        devanagari: cue?.spokenText || activeRecipe.introVoice.devanagari,
        hinglish: cue?.subtitleEn || activeRecipe.introVoice.hinglish,
        durationMs: cue?.estDurationMs || 5000,
      },
      false
    );
  }, [activeRecipe, appliedAlternatives, handlePlaySceneNarration, lastSceneMeta, selectedVessel]);

  const handleTestGreeting = useCallback(() => {
    master.testVoice(awsConfig.preferredBrowserVoiceURI, awsConfig.voiceStyle || 'warm_creator');
  }, [awsConfig.preferredBrowserVoiceURI, awsConfig.voiceStyle, master]);

  const activeSceneKey = lastSceneMeta?.key || (activeRecipe ? `${activeRecipe.id}:intro` : '');
  const activeScriptText =
    lastSceneMeta?.devanagari || (activeRecipe ? activeRecipe.introVoice.devanagari : '');

  return (
    <MotionConfig reducedMotion="user">
      <EditorialGrain />
      {activeRecipe && (
        <CookingPlayer
          mode={playerMode}
          activationNonce={activationNonce}
          introAdvanceNonce={introAdvanceNonce}
          recipe={activeRecipe}
          quickPickDishes={quickPickDishes}
          isGenerating={isGenerating}
          selectedVessel={selectedVessel}
          servings={servings}
          awsConfig={awsConfig}
          appliedAlternatives={appliedAlternatives}
          isAudioPlaying={master.isPlaying}
          isMuted={master.isMuted}
          audioBlocked={master.audioBlocked}
          audioProgress={master.progress}
          clockMs={master.clockMs}
          speechAmplitude={master.amplitude}
          playbackSpeed={master.playbackSpeed}
          activeVoiceName={master.activeVoiceName}
          voiceTierLabel={master.voiceTierLabel}
          voiceEngine={master.voiceEngine}
          voiceStatus={master.voiceStatus}
          voiceError={master.voiceError}
          showSyncMonitor={showSyncMonitor}
          visemeRef={master.visemeRef as React.MutableRefObject<VisemeType>}
          amplitudeRef={master.amplitudeRef}
          emphasizeRef={master.emphasizeRef}
          customHostPoses={customHostPoses}
          customHostVideos={customHostVideos}
          onStartDish={handleStartDish}
          onOpenDish={activateRecipe}
          onSelectVessel={setSelectedVesselId}
          onChangeServings={setServings}
          onApplyAlternative={handleApplyAlternative}
          onPlaySceneNarration={handlePlaySceneNarration}
          onPauseAudio={master.pause}
          onResumeAudio={master.resume}
          onStopAudio={() => master.stop(true)}
          onToggleMute={master.toggleMute}
          onSetPlaybackSpeed={master.setPlaybackSpeed}
          onPlayChime={master.playKitchenChime}
          onOpenAudioModal={() => setIsAudioModalOpen(true)}
          onExit={handleExitToIdle}
        />
      )}

      {activeRecipe && (
        <AudioAssetsModal
          isOpen={isAudioModalOpen}
          onClose={() => setIsAudioModalOpen(false)}
          recipe={activeRecipe}
          activeSceneKey={activeSceneKey}
          activeScriptText={activeScriptText}
          activeVoiceName={master.activeVoiceName}
          voiceTierLabel={master.voiceTierLabel}
          voiceEngine={master.voiceEngine}
          voiceStatus={master.voiceStatus}
          voiceError={master.voiceError}
          availableVoices={master.availableVoices}
          awsConfig={awsConfig}
          onChangeAwsConfig={handleChangeAwsConfig}
          onAttachAudioUrl={(k, u) => setCustomAudioMap((prev) => ({ ...prev, [k]: u }))}
          onTestActiveVoice={handleTestActiveVoice}
          onTestGreeting={handleTestGreeting}
          customAudioMap={customAudioMap}
          customHostPoses={customHostPoses}
          onUploadHostPose={(k, u) => setCustomHostPoses((prev) => ({ ...prev, [k]: u }))}
          onUploadHostVideo={(slot, u) => setCustomHostVideos((prev) => ({ ...prev, [slot]: u }))}
          showSyncMonitor={showSyncMonitor}
          onToggleSyncMonitor={() => setShowSyncMonitor((v) => !v)}
        />
      )}
    </MotionConfig>
  );
}

export default App;
