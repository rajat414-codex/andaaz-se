import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChefHat, Mic, Send } from 'lucide-react';
import { getSeedRecipes, fetchOrGenerateRecipe } from './services/recipeApi';
import { getDefaultAwsConfig } from './services/awsConfig';
import { getVaultPhotoSync } from './services/mediaResolver';
import { useSceneAudio } from './hooks/useSceneAudio';
import { AwsConfigState, DishRecipe, IngredientAlternative } from './types/cooking';
import { MERA_BARTAN_VESSELS, VesselId } from './utils/measurements';
import { AndaazVideoPlayer } from './components/player/AndaazVideoPlayer';
import { AudioAssetsModal } from './components/ui/AudioAssetsModal';

const HERO_QUICK_DISHES = [
  { name: 'Gajar ka Halwa', hindiName: 'गाजर का हलवा', prepMinutes: 30, imageKey: 'gajar-ka-halwa' },
  { name: 'Cold Coffee', hindiName: 'कोल्ड कॉफ़ी', prepMinutes: 5, imageKey: 'cold-coffee' },
  { name: 'Chole Bhature', hindiName: 'छोले भटूरे', prepMinutes: 35, imageKey: 'chole-bhature' },
  { name: 'Moong Dal Khichdi', hindiName: 'मूंग दाल खिचड़ी', prepMinutes: 18, imageKey: 'moong-dal-khichdi' },
  { name: 'Masala Chai', hindiName: 'मसाला चाय', prepMinutes: 7, imageKey: 'masala-chai' },
];

export function App() {
  const initialSeeds = useMemo(() => getSeedRecipes() as DishRecipe[], []);
  const [recipes, setRecipes] = useState<DishRecipe[]>(initialSeeds);
  const [activeDishId, setActiveDishId] = useState<string>(initialSeeds[0].id);

  const [scenePhase, setScenePhase] = useState<'idle' | 'scene1_intro' | 'scene2_cooking'>('idle');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isDishComplete, setIsDishComplete] = useState<boolean>(false);
  const [hoveredDishName, setHoveredDishName] = useState<string | null>(null);

  const [dishInput, setDishInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [recipeNotice, setRecipeNotice] = useState<string | null>(null);

  // "Mera Bartan" live vessel calibration & servings count
  const [selectedVesselId, setSelectedVesselId] = useState<VesselId>('steel_glass');
  const [servings, setServings] = useState<number>(initialSeeds[0].baseServings);

  const [selectedIngredientId, setSelectedIngredientId] = useState<string>(
    initialSeeds[0].ingredients[0].id
  );
  const [appliedAlternatives, setAppliedAlternatives] = useState<
    Record<string, IngredientAlternative>
  >({});
  const [activeMissingSwapId, setActiveMissingSwapId] = useState<string | null>(null);

  const [captionMode, setCaptionMode] = useState<'both' | 'hindi' | 'hinglish'>('both');
  const [awsConfig, setAwsConfig] = useState<AwsConfigState>(() => getDefaultAwsConfig());
  const [customAudioMap, setCustomAudioMap] = useState<Record<string, string>>({});
  const [customHostPoses, setCustomHostPoses] = useState<Record<string, string>>({});
  const [hostGestureOverride, setHostGestureOverride] = useState<
    'auto' | 'point_left' | 'point_right' | 'cook'
  >('auto');
  const [isAudioModalOpen, setIsAudioModalOpen] = useState(false);

  const sceneAudio = useSceneAudio();

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.id === activeDishId) || recipes[0],
    [recipes, activeDishId]
  );

  const idlePreviewMeta = useMemo(() => {
    const hovered = hoveredDishName
      ? HERO_QUICK_DISHES.find((d) => d.name.toLowerCase() === hoveredDishName.toLowerCase())
      : null;
    if (hovered) {
      const seedMatch = recipes.find((r) => r.name.toLowerCase() === hovered.name.toLowerCase());
      return {
        name: hovered.name,
        hindiName: hovered.hindiName,
        prepMinutes:
          seedMatch?.prepMinutes ||
          (seedMatch ? parseInt(seedMatch.prepTime, 10) : 0) ||
          hovered.prepMinutes,
        heroImageKey: hovered.imageKey,
      };
    }
    return {
      name: activeRecipe.name,
      hindiName: activeRecipe.hindiName,
      prepMinutes: activeRecipe.prepMinutes || parseInt(activeRecipe.prepTime, 10) || 20,
      heroImageKey: activeRecipe.heroImageKey,
    };
  }, [activeRecipe, hoveredDishName, recipes]);

  const selectedVessel = useMemo(
    () => MERA_BARTAN_VESSELS.find((v) => v.id === selectedVesselId) || MERA_BARTAN_VESSELS[2],
    [selectedVesselId]
  );

  const currentStep = activeRecipe.steps[stepIndex] || activeRecipe.steps[0];
  const isTheaterMode = scenePhase !== 'idle';

  const activeSceneKey =
    scenePhase === 'scene1_intro'
      ? `${activeRecipe.id}:intro`
      : `${activeRecipe.id}:${currentStep.id}`;

  const activeScriptDevanagari =
    scenePhase === 'scene1_intro'
      ? activeRecipe.introVoice.devanagari
      : currentStep.voice.devanagari;

  const activeScriptHinglish =
    scenePhase === 'scene1_intro'
      ? activeRecipe.introVoice.hinglish
      : currentStep.voice.hinglish;

  useEffect(() => {
    if (scenePhase === 'idle') {
      sceneAudio.stop();
      return;
    }

    if (scenePhase === 'scene1_intro') {
      const key = `${activeRecipe.id}:intro`;
      void sceneAudio.loadAndPlayScene({
        sceneKey: key,
        audioAssetKey: activeRecipe.introVoice.audioAssetKey,
        textDevanagari: activeRecipe.introVoice.devanagari,
        textHinglish: activeRecipe.introVoice.hinglish,
        customAudioUrl: customAudioMap[key] || activeRecipe.introVoice.customAudioUrl,
        fallbackDurationMs: 9000,
        awsConfig,
        onSceneFinished: () => {
          sceneAudio.playKitchenChime('step_done');
          setStepIndex(0);
          setScenePhase('scene2_cooking');
        },
      });
      return;
    }

    const step = activeRecipe.steps[stepIndex] || activeRecipe.steps[0];
    const key = `${activeRecipe.id}:${step.id}`;
    void sceneAudio.loadAndPlayScene({
      sceneKey: key,
      audioAssetKey: step.voice.audioAssetKey,
      textDevanagari: step.voice.devanagari,
      textHinglish: step.voice.hinglish,
      customAudioUrl: customAudioMap[key] || step.voice.customAudioUrl,
      fallbackDurationMs: step.durationMs,
      awsConfig,
      onSceneFinished: () => {
        if (stepIndex < activeRecipe.steps.length - 1) {
          sceneAudio.playKitchenChime('step_done');
          setStepIndex((idx) => idx + 1);
        } else {
          sceneAudio.playKitchenChime('dish_ready');
          setIsDishComplete(true);
        }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenePhase, stepIndex, activeRecipe.id]);

  const handleStartDish = useCallback(
    async (rawDish: string) => {
      const query = rawDish.trim();
      if (!query) return;
      sceneAudio.unlockSpeechAndAudio();
      setRecipeNotice(null);
      setIsGenerating(true);
      try {
        const result = await fetchOrGenerateRecipe(query, awsConfig.recipeApiUrl);
        if (!result.recipe) {
          setRecipeNotice(result.error);
          return;
        }
        const nextRecipe = result.recipe as DishRecipe;
        setRecipes((prev) =>
          prev.some((r) => r.id === nextRecipe.id) ? prev : [...prev, nextRecipe]
        );
        setActiveDishId(nextRecipe.id);
        setServings(nextRecipe.baseServings || 4);
        setSelectedIngredientId(nextRecipe.ingredients[0]?.id || '');
        setAppliedAlternatives({});
        setActiveMissingSwapId(null);
        setIsDishComplete(false);
        setHoveredDishName(null);
        setStepIndex(0);
        setScenePhase('scene1_intro');
        setDishInput('');
      } finally {
        setIsGenerating(false);
      }
    },
    [awsConfig.recipeApiUrl, sceneAudio]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleStartDish(dishInput);
  };

  const handleExitTheater = () => {
    sceneAudio.stop();
    setActiveMissingSwapId(null);
    setIsDishComplete(false);
    setScenePhase('idle');
  };

  const handleTogglePlay = () => {
    sceneAudio.unlockSpeechAndAudio();
    if (sceneAudio.isPlaying) {
      sceneAudio.pause();
    } else if (sceneAudio.progress >= 0.99) {
      sceneAudio.replay();
    } else {
      sceneAudio.resume();
    }
  };

  const triggerTimedGesture = useCallback((mode: 'point_left' | 'point_right', ms = 2500) => {
    setHostGestureOverride(mode);
    window.setTimeout(() => {
      setHostGestureOverride((prev) => (prev === mode ? 'auto' : prev));
    }, ms);
  }, []);

  const handleApplyAlternative = (ingId: string, alt: IngredientAlternative) => {
    sceneAudio.unlockSpeechAndAudio();
    setSelectedIngredientId(ingId);
    setAppliedAlternatives((prev) => ({ ...prev, [ingId]: alt }));
    setActiveMissingSwapId(null);
    triggerTimedGesture('point_right', 3000);

    void sceneAudio.loadAndPlayScene({
      sceneKey: `${activeRecipe.id}:alt:${alt.id}`,
      audioAssetKey: '',
      textDevanagari: alt.voiceDevanagari,
      textHinglish: alt.voiceHinglish,
      fallbackDurationMs: 6500,
      awsConfig,
    });
  };

  const handleTestVoice = () => {
    sceneAudio.unlockSpeechAndAudio();
    void sceneAudio.loadAndPlayScene({
      sceneKey: `test:${activeSceneKey}`,
      audioAssetKey: '',
      textDevanagari: activeScriptDevanagari,
      textHinglish: activeScriptHinglish,
      customAudioUrl: customAudioMap[activeSceneKey],
      fallbackDurationMs: 8000,
      awsConfig,
    });
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[radial-gradient(circle_at_top,#FFF8EC_0%,#FBF6EE_54%,#F2E5D2_100%)] text-[#241914]">
      {/* Minimal Clean Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-[#E4CFB5]/80 bg-[#FBF6EE]/88 px-4 py-2.5 backdrop-blur-xs sm:px-6">
        <button
          type="button"
          onClick={handleExitTheater}
          className="flex items-center gap-2.5 text-left transition hover:opacity-90"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#D96537] to-[#B64823] text-[#FFF8EE] shadow-sm">
            <ChefHat className="h-4.5 w-4.5" />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-editorial text-lg font-bold tracking-tight text-[#241914]">
              Andaaz Se
            </span>
            <span className="font-hindi text-xs font-semibold text-[#C8552E]">अंदाज़ से</span>
          </div>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="hidden text-[11px] font-medium text-[#7A5D46] sm:inline">
            100% Real Photos · Exact ml/g + Mera Bartan
          </span>
          <button
            type="button"
            onClick={() => setIsAudioModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFC6A8] bg-[#FFFDF9] px-3 py-1.5 text-xs font-semibold text-[#3F2D21] shadow-xs transition hover:border-[#C8552E] hover:bg-[#FDF2E5]"
          >
            <Mic className="h-3.5 w-3.5 text-[#C8552E]" />
            <span>Audio &amp; AWS</span>
          </button>
        </div>
      </header>

      {/* SINGLE-SCREEN VIEWPORT WORKSPACE */}
      <main className="flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-3 sm:px-6">
        <AndaazVideoPlayer
          isTheaterMode={isTheaterMode}
          recipe={activeRecipe}
          scenePhase={scenePhase}
          stepIndex={stepIndex}
          currentStep={currentStep}
          selectedVessel={selectedVessel}
          servings={servings}
          awsConfig={awsConfig}
          isPlaying={sceneAudio.isPlaying}
          isMuted={sceneAudio.isMuted}
          sfxMuted={sceneAudio.sfxMuted}
          audioBlocked={sceneAudio.audioBlocked}
          audioProgress={sceneAudio.progress}
          speechAmplitude={sceneAudio.amplitude}
          visemeRef={sceneAudio.visemeRef}
          emphasizeRef={sceneAudio.emphasizeRef}
          amplitudeRef={sceneAudio.amplitudeRef}
          activeVoiceName={sceneAudio.activeVoiceName}
          captionMode={captionMode}
          selectedIngredientId={selectedIngredientId}
          appliedAlternatives={appliedAlternatives}
          activeMissingSwapId={activeMissingSwapId}
          isDishComplete={isDishComplete}
          customHostPoses={customHostPoses}
          gestureOverride={hostGestureOverride}
          idlePreviewMeta={idlePreviewMeta}
          onSelectVessel={setSelectedVesselId}
          onChangeServings={setServings}
          onTogglePlay={handleTogglePlay}
          onReplayScene={() => {
            sceneAudio.unlockSpeechAndAudio();
            setIsDishComplete(false);
            sceneAudio.replay();
          }}
          onToggleMute={() => {
            sceneAudio.unlockSpeechAndAudio();
            sceneAudio.toggleMute();
          }}
          onToggleSfxMute={() => sceneAudio.toggleSfxMute()}
          onPlayChime={(kind) => sceneAudio.playKitchenChime(kind)}
          onToggleCaptionMode={() =>
            setCaptionMode((m) => (m === 'both' ? 'hindi' : m === 'hindi' ? 'hinglish' : 'both'))
          }
          onJumpToIntro={() => {
            sceneAudio.unlockSpeechAndAudio();
            setActiveMissingSwapId(null);
            setIsDishComplete(false);
            setScenePhase('scene1_intro');
          }}
          onJumpToStep={(idx) => {
            sceneAudio.unlockSpeechAndAudio();
            setActiveMissingSwapId(null);
            setIsDishComplete(false);
            setStepIndex(idx);
            setScenePhase('scene2_cooking');
          }}
          onPrevScene={() => {
            sceneAudio.unlockSpeechAndAudio();
            setActiveMissingSwapId(null);
            setIsDishComplete(false);
            if (scenePhase === 'scene2_cooking') {
              if (stepIndex > 0) setStepIndex((i) => i - 1);
              else setScenePhase('scene1_intro');
            }
          }}
          onNextScene={() => {
            sceneAudio.unlockSpeechAndAudio();
            setActiveMissingSwapId(null);
            setIsDishComplete(false);
            if (scenePhase === 'scene1_intro') {
              sceneAudio.playKitchenChime('step_done');
              setStepIndex(0);
              setScenePhase('scene2_cooking');
            } else if (stepIndex < activeRecipe.steps.length - 1) {
              sceneAudio.playKitchenChime('step_done');
              setStepIndex((i) => i + 1);
            } else {
              sceneAudio.playKitchenChime('dish_ready');
              setIsDishComplete(true);
            }
          }}
          onFinishDish={() => {
            sceneAudio.stop();
            sceneAudio.playKitchenChime('dish_ready');
            setIsDishComplete(true);
          }}
          onRestartDish={() => {
            sceneAudio.unlockSpeechAndAudio();
            setActiveMissingSwapId(null);
            setIsDishComplete(false);
            setStepIndex(0);
            setScenePhase('scene1_intro');
          }}
          onSelectIngredient={(id) => {
            setSelectedIngredientId(id);
            triggerTimedGesture('point_left', 2200);
          }}
          onApplyAlternative={handleApplyAlternative}
          onOpenMissingSwap={(id) => setActiveMissingSwapId(id)}
          onCloseMissingSwap={() => setActiveMissingSwapId(null)}
          onOpenAudioModal={() => setIsAudioModalOpen(true)}
          onExitTheater={handleExitTheater}
          onIdleStartDefault={() => {
            if (hoveredDishName && hoveredDishName.toLowerCase() !== activeRecipe.name.toLowerCase()) {
              void handleStartDish(hoveredDishName);
              return;
            }
            sceneAudio.unlockSpeechAndAudio();
            setIsDishComplete(false);
            setScenePhase('scene1_intro');
          }}
        />

        {/* Single Clean Typing Bar + Appetizing Real-Photo Quick-Pick Pills */}
        {!isTheaterMode && (
          <div className="mt-3.5 w-full max-w-[840px]">
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 rounded-2xl border border-[#E2C8AA] bg-[#FFFDF9] p-2 shadow-[0_12px_30px_-14px_rgba(48,28,16,0.22)]"
            >
              <input
                type="text"
                value={dishInput}
                onChange={(e) => setDishInput(e.target.value)}
                placeholder='Aaj kya banayein? (e.g. "Gajar ka Halwa", "Cold Coffee", "Chole Bhature")'
                className="flex-1 bg-transparent px-3 py-1.5 text-sm text-[#241914] placeholder:text-[#9A7A61] focus:outline-none"
              />
              <motion.button
                type="submit"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                disabled={isGenerating}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C8552E] to-[#B64823] px-4 py-2 text-xs font-bold text-[#FFF8EE] shadow-sm transition hover:from-[#D46237] hover:to-[#C25028] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isGenerating ? 'Loading...' : 'Start / Generate'}</span>
              </motion.button>
            </form>

            {recipeNotice && (
              <p className="mt-2 rounded-xl border border-[#DFC6AD] bg-[#FFF8EE] px-3 py-1.5 text-center text-[11.5px] font-medium text-[#8C4828]">
                {recipeNotice}
              </p>
            )}

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
              {HERO_QUICK_DISHES.map((dish) => {
                const thumb = getVaultPhotoSync(dish.imageKey, awsConfig.cloudFrontMediaUrl);
                return (
                  <motion.button
                    key={dish.name}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    onMouseEnter={() => setHoveredDishName(dish.name)}
                    onMouseLeave={() => setHoveredDishName(null)}
                    onClick={() => void handleStartDish(dish.name)}
                    className="group inline-flex items-center gap-2 rounded-full border border-[#E4CEB2] bg-[#FFFDF9] py-1 pr-3 pl-1.5 text-[11.5px] font-semibold text-[#3C2B20] shadow-xs transition hover:border-[#C8552E] hover:bg-[#FFF5E7] hover:shadow-md"
                  >
                    {thumb?.url && (
                      <img
                        src={thumb.url}
                        alt={dish.name}
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-[#E3A02E]/45 transition group-hover:scale-105"
                      />
                    )}
                    <span>{dish.name}</span>
                    <span className="rounded-full bg-[#F5E7D2] px-1.5 py-0.5 text-[9.5px] font-bold text-[#9A4B2A]">
                      {(recipes.find((r) => r.name.toLowerCase() === dish.name.toLowerCase())
                        ?.prepMinutes || dish.prepMinutes)}
                      m
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <AudioAssetsModal
        isOpen={isAudioModalOpen}
        onClose={() => setIsAudioModalOpen(false)}
        recipe={activeRecipe}
        activeSceneKey={activeSceneKey}
        activeScriptText={activeScriptDevanagari}
        activeVoiceName={sceneAudio.activeVoiceName}
        availableVoices={sceneAudio.availableVoices}
        awsConfig={awsConfig}
        onChangeAwsConfig={setAwsConfig}
        onAttachAudioUrl={(key, url) =>
          setCustomAudioMap((prev) => ({ ...prev, [key]: url }))
        }
        onTestActiveVoice={handleTestVoice}
        customAudioMap={customAudioMap}
        customHostPoses={customHostPoses}
        onUploadHostPose={(poseKey, url) =>
          setCustomHostPoses((prev) => ({ ...prev, [poseKey]: url }))
        }
      />
    </div>
  );
}

export default App;
