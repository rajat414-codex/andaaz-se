import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Bell,
  BellOff,
  Camera,
  ChevronLeft,
  ChevronRight,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AwsConfigState,
  CookingStep,
  DishRecipe,
  IngredientAlternative,
  MediaAsset,
  VisemeType,
} from '../../types/cooking';
import { getVaultPhotoSync, resolveRealMedia } from '../../services/mediaResolver';
import {
  BartanVessel,
  formatPairedMeasure,
  VesselId,
} from '../../utils/measurements';
import { HostCharacter } from '../HostCharacter';
import { DualPovCookingStage } from '../scene/DualPovCookingStage';
import { RealPhotoPiP } from '../media/RealPhotoPiP';
import { buildStepActionSequence } from '../../utils/actionSequence';
import { MeraBartanBar } from './MeraBartanBar';
import { CheckMyPanOverlay } from './CheckMyPanOverlay';

export interface AndaazVideoPlayerProps {
  isTheaterMode: boolean;
  recipe: DishRecipe;
  scenePhase: 'idle' | 'scene1_intro' | 'scene2_cooking';
  stepIndex: number;
  currentStep: CookingStep;
  selectedVessel: BartanVessel;
  servings: number;
  awsConfig: AwsConfigState;
  isPlaying: boolean;
  isMuted: boolean;
  sfxMuted?: boolean;
  audioBlocked?: boolean;
  audioProgress: number;
  speechAmplitude: number;
  visemeRef: React.MutableRefObject<VisemeType>;
  emphasizeRef: React.MutableRefObject<boolean>;
  amplitudeRef: React.MutableRefObject<number>;
  activeVoiceName: string;
  captionMode: 'both' | 'hindi' | 'hinglish';
  selectedIngredientId: string;
  appliedAlternatives: Record<string, IngredientAlternative>;
  activeMissingSwapId: string | null;
  isDishComplete?: boolean;
  customHostPoses?: Record<string, string>;
  gestureOverride?: 'auto' | 'point_left' | 'point_right' | 'cook';
  idlePreviewMeta?: {
    name: string;
    hindiName: string;
    prepMinutes: number;
    heroImageKey: string;
  };
  onSelectVessel: (id: VesselId) => void;
  onChangeServings: (next: number) => void;
  onTogglePlay: () => void;
  onReplayScene: () => void;
  onToggleMute: () => void;
  onToggleSfxMute?: () => void;
  onPlayChime?: (kind?: 'step_done' | 'verdict_ready' | 'verdict_wait' | 'dish_ready') => void;
  onToggleCaptionMode: () => void;
  onJumpToIntro: () => void;
  onJumpToStep: (idx: number) => void;
  onPrevScene: () => void;
  onNextScene: () => void;
  onFinishDish?: () => void;
  onRestartDish?: () => void;
  onSelectIngredient: (ingId: string) => void;
  onApplyAlternative: (ingId: string, alt: IngredientAlternative) => void;
  onOpenMissingSwap: (ingId: string) => void;
  onCloseMissingSwap: () => void;
  onOpenAudioModal: () => void;
  onExitTheater: () => void;
  onIdleStartDefault: () => void;
}

/**
 * Returns subtle appetizing tint scrim matching the active dish so real photography stays
 * rich and warm while unboxed ivory floating text remains effortlessly legible.
 */
function getStageScrimClass(dishId: string): string {
  if (dishId === 'gajar-ka-halwa') {
    return 'from-[#1B0F0B]/88 via-[#2A1610]/46 to-[#1B0F0B]/74';
  }
  if (dishId === 'chole-bhature' || dishId === 'masala-chai') {
    return 'from-[#1D120C]/88 via-[#2F1C12]/44 to-[#1D120C]/74';
  }
  if (dishId === 'cold-coffee') {
    return 'from-[#18120F]/88 via-[#2B201A]/42 to-[#18120F]/72';
  }
  return 'from-[#111A14]/88 via-[#1D2B22]/44 to-[#111A14]/74';
}

export const AndaazVideoPlayer: React.FC<AndaazVideoPlayerProps> = ({
  isTheaterMode,
  recipe,
  scenePhase,
  stepIndex,
  currentStep,
  selectedVessel,
  servings,
  awsConfig,
  isPlaying,
  isMuted,
  sfxMuted = false,
  audioBlocked = false,
  audioProgress,
  speechAmplitude,
  visemeRef,
  amplitudeRef,
  activeVoiceName,
  captionMode,
  selectedIngredientId,
  appliedAlternatives,
  activeMissingSwapId,
  isDishComplete = false,
  customHostPoses = {},
  gestureOverride = 'auto',
  idlePreviewMeta,
  onSelectVessel,
  onChangeServings,
  onTogglePlay,
  onReplayScene,
  onToggleMute,
  onToggleSfxMute,
  onPlayChime,
  onToggleCaptionMode,
  onJumpToIntro,
  onJumpToStep,
  onPrevScene,
  onNextScene,
  onFinishDish,
  onRestartDish,
  onSelectIngredient,
  onApplyAlternative,
  onOpenMissingSwap,
  onCloseMissingSwap,
  onOpenAudioModal,
  onExitTheater,
  onIdleStartDefault,
}) => {
  const isIdle = scenePhase === 'idle';
  const isScene1 = scenePhase === 'scene1_intro';
  const isScene2 = scenePhase === 'scene2_cooking';

  const [isCheckPanOpen, setIsCheckPanOpen] = useState(false);
  const [hoverGesture, setHoverGesture] = useState<'auto' | 'point_left' | 'point_right'>('auto');
  const [isForegroundDemo, setIsForegroundDemo] = useState(false);
  const [stagePhotoUrl, setStagePhotoUrl] = useState<string | null>(() => {
    const sync = getVaultPhotoSync(recipe.heroImageKey, awsConfig.cloudFrontMediaUrl);
    return sync?.url || null;
  });

  const scaleFactor = servings / Math.max(1, recipe.baseServings || 2);
  const isColdDrink = recipe.id === 'cold-coffee' || recipe.tagline.toLowerCase().includes('chilled');

  const stepActionSequence = useMemo(
    () =>
      isScene2
        ? buildStepActionSequence(recipe, currentStep, selectedVessel, scaleFactor, appliedAlternatives)
        : [],
    [appliedAlternatives, currentStep, isScene2, recipe, scaleFactor, selectedVessel]
  );

  const handleActiveActionChange = useCallback((_active: unknown, isDemo: boolean) => {
    setIsForegroundDemo(isDemo);
  }, []);

  // Resolve full-bleed real photography dynamically for active Scene 1 hero or Scene 2 cooking step
  const stageImageKey = isScene2 ? currentStep.imageKey : recipe.heroImageKey;
  const stageSearchQuery = isScene2 ? currentStep.imageSearchQuery : recipe.imageSearchQuery;
  const stageFallbackKey = isScene2
    ? currentStep.parentIngredientKey || recipe.heroImageKey
    : recipe.heroImageKey;

  useEffect(() => {
    let active = true;
    const sync =
      getVaultPhotoSync(stageImageKey, awsConfig.cloudFrontMediaUrl) ||
      getVaultPhotoSync(stageFallbackKey, '');
    if (sync?.url && !awsConfig.cloudFrontMediaUrl) {
      setStagePhotoUrl(sync.url);
    }

    void resolveRealMedia({
      imageKey: stageImageKey,
      searchQuery: stageSearchQuery,
      parentIngredientKey: stageFallbackKey,
      config: awsConfig,
    }).then((resolved) => {
      const asset = resolved as MediaAsset | null;
      if (active && asset?.url) setStagePhotoUrl(asset.url);
    });
    return () => {
      active = false;
    };
  }, [stageImageKey, stageSearchQuery, stageFallbackKey, awsConfig]);

  useEffect(() => {
    setIsCheckPanOpen(false);
  }, [stepIndex, scenePhase, recipe.id]);

  const focusedIngredient =
    recipe.ingredients.find((i) => i.id === (activeMissingSwapId || selectedIngredientId)) ||
    recipe.ingredients[0];

  const stepUsedIngredients = currentStep.ingredientIdsUsed
    .map((id) => recipe.ingredients.find((i) => i.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const nextStep = recipe.steps[stepIndex + 1];
  const nextIng = nextStep
    ? recipe.ingredients.find((i) => nextStep.ingredientIdsUsed.includes(i.id))
    : undefined;
  const nextMeasureText = nextIng
    ? `${formatPairedMeasure(nextIng, selectedVessel, scaleFactor).paired} ${nextIng.name}`
    : 'the next step';

  const subtitleDevanagari = activeMissingSwapId
    ? focusedIngredient?.alternatives[0]?.voiceDevanagari || ''
    : isScene1
    ? recipe.introVoice.devanagari
    : currentStep.voice.devanagari;

  const subtitleHinglish = activeMissingSwapId
    ? focusedIngredient?.alternatives[0]?.voiceHinglish || ''
    : isScene1
    ? recipe.introVoice.hinglish
    : currentStep.voice.hinglish;

  const heroPreview = idlePreviewMeta || {
    name: recipe.name,
    hindiName: recipe.hindiName,
    prepMinutes: recipe.prepMinutes || parseInt(recipe.prepTime, 10) || 20,
    heroImageKey: recipe.heroImageKey,
  };
  const heroPhotoAsset = getVaultPhotoSync(heroPreview.heroImageKey, awsConfig.cloudFrontMediaUrl);
  const isLastStep = isScene2 && stepIndex === recipe.steps.length - 1;
  const scrimClass = getStageScrimClass(recipe.id);
  const effectiveGestureMode =
    hoverGesture !== 'auto'
      ? hoverGesture
      : gestureOverride !== 'auto'
      ? gestureOverride
      : activeMissingSwapId
      ? 'point_right'
      : 'auto';

  const sourceTag =
    recipe.sourceType === 'smart_local'
      ? 'Smart Local Mode · Connect AWS for cloud sync'
      : recipe.sourceType === 'themealdb'
      ? 'Live Recipe · TheMealDB'
      : recipe.sourceType === 'aws_lambda'
      ? 'AWS Lambda Live'
      : null;

  return (
    <motion.div
      layout
      transition={{ type: 'spring', stiffness: 210, damping: 28, mass: 0.9 }}
      className={`relative mx-auto w-full overflow-hidden border border-[#C8A886]/45 bg-[#1D130E] shadow-[0_28px_70px_-24px_rgba(32,18,12,0.52)] ${
        isTheaterMode
          ? 'max-w-[1260px] max-h-[calc(100vh-84px)] aspect-video rounded-[24px]'
          : 'max-w-[840px] aspect-video rounded-[22px]'
      }`}
    >
      {/* MAIN 16:9 REAL-FOOD-FIRST STAGE (Ken Burns real photography, ZERO fake SVG human body) */}
      <div className="absolute inset-0 overflow-hidden">
        {!isIdle && stagePhotoUrl && (
          <motion.img
            key={`${recipe.id}-${isScene1 ? 'intro' : currentStep.id}-${stagePhotoUrl}`}
            src={stagePhotoUrl}
            alt={isScene2 ? currentStep.title : recipe.name}
            initial={{ opacity: 0.45, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute inset-0 h-full w-full object-cover ${
              isPlaying && !isDishComplete ? 'animate-ken-burns' : ''
            }`}
          />
        )}

        {/* Dish-tuned warm editorial scrim keeping unboxed ivory text razor-sharp */}
        <div className={`absolute inset-0 bg-gradient-to-t ${scrimClass}`} />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,transparent_18%,rgba(16,9,6,0.52)_88%)]" />
        {/* Edge-darkening gradient scrim strictly behind left & right text safe lanes */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-[30%] bg-gradient-to-r from-[#130A07]/82 via-[#130A07]/48 to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-[30%] bg-gradient-to-l from-[#130A07]/82 via-[#130A07]/48 to-transparent" />

        {/* Subtle warm rising steam shimmer on hot cooking dishes */}
        {!isIdle && !isColdDrink && (
          <div className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center gap-14 overflow-hidden">
            {[0, 1.5, 3.0].map((delaySec, idx) => (
              <span
                key={idx}
                style={{ animationDelay: `${delaySec}s` }}
                className="animate-steam-shimmer h-32 w-16 rounded-full bg-[#FFF5E4]/16 blur-2xl"
              />
            ))}
          </div>
        )}
      </div>

      {/* IRRESISTIBLE IDLE HERO HOOK (REAL FOOD KEN BURNS + UNIFIED prepMinutes) */}
      <AnimatePresence>
        {isIdle && (
          <motion.div
            key="idle-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="absolute inset-0 z-20 overflow-hidden"
          >
            {heroPhotoAsset?.url && (
              <motion.img
                key={heroPreview.heroImageKey}
                src={heroPhotoAsset.url}
                alt={heroPreview.name}
                initial={{ opacity: 0.55 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45 }}
                className="animate-ken-burns absolute inset-0 h-full w-full object-cover"
              />
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-[#160D09]/82 via-[#1E130D]/28 to-[#160D09]/52" />

            <div className="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center gap-12 overflow-hidden">
              {[0, 1.4, 2.8].map((delaySec, idx) => (
                <span
                  key={idx}
                  style={{ animationDelay: `${delaySec}s` }}
                  className="animate-steam-shimmer h-28 w-14 rounded-full bg-white/18 blur-xl"
                />
              ))}
            </div>

            <div className="relative flex h-full flex-col justify-between p-5 sm:p-6">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#FFF8EE]/92 [text-shadow:0_1px_10px_rgba(14,8,5,0.68)]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1C120D]/42 px-2.5 py-1 backdrop-blur-xs">
                  <Sparkles className="h-3 w-3 text-[#E3A02E]" />
                  <span>100% Real Photos · Exact ml / g</span>
                </span>
                <span className="rounded-full bg-[#1C120D]/42 px-2.5 py-1 backdrop-blur-xs">
                  {heroPreview.name} · {heroPreview.prepMinutes} mins
                </span>
              </div>

              <div className="flex flex-col items-center justify-center text-center">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onIdleStartDefault}
                  className="flex h-18 w-18 items-center justify-center rounded-full bg-[#C8552E] text-[#FFF8EE] shadow-[0_14px_34px_-8px_rgba(20,10,6,0.68)] ring-4 ring-[#FFF8EE]/25 transition hover:bg-[#E3A02E] hover:text-[#241914]"
                  aria-label={`Cook ${heroPreview.name}`}
                >
                  <Play className="ml-0.5 h-8 w-8 fill-current" />
                </motion.button>
                <div className="mt-4 [text-shadow:0_2px_16px_rgba(14,8,5,0.78)]">
                  <h1 className="font-editorial text-2xl font-bold tracking-tight text-[#FFF8EE] sm:text-3xl">
                    Aaj kya banane ka mann hai?
                  </h1>
                  <p className="font-hindi mt-1 text-xs font-medium text-[#FCE0A6] sm:text-sm">
                    घर के बर्तन, असली फ़ोटो और साफ़ हिन्दी आवाज़ के साथ खाना बनाना सीखें
                  </p>
                </div>
              </div>

              <div className="flex items-end justify-between text-[11px] font-medium text-[#FFF8EE]/85 [text-shadow:0_1px_8px_rgba(14,8,5,0.65)]">
                <span>Tap Play to cook {heroPreview.name} or type any dish below</span>
                <span className="font-hindi text-[#FCE0A6]">{heroPreview.hindiName}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ACTIVE PLAYER TOP BAR + MERA BARTAN + NON-BLOCKING MODE TAG */}
      {!isIdle && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#160D09]/76 via-[#160D09]/34 to-transparent px-5 pt-3 pb-7 text-[#FFF8EE]">
          <div className="pointer-events-auto flex flex-wrap items-baseline gap-2.5 [text-shadow:0_1px_8px_rgba(12,7,4,0.65)]">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#FAD89B]">
              {isScene1
                ? 'Scene 1 · Ingredients'
                : `Scene 2 · Step ${currentStep.stepNumber}/${recipe.steps.length}`}
            </span>
            <span className="font-editorial text-sm font-bold sm:text-base">{recipe.name}</span>
            {sourceTag && (
              <span className="hidden rounded-full border border-[#FAD89B]/30 bg-[#1B110C]/55 px-2 py-0.5 text-[9.5px] font-semibold text-[#FCE0A6]/92 backdrop-blur-xs lg:inline-block">
                {sourceTag}
              </span>
            )}
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <MeraBartanBar
              selectedVessel={selectedVessel}
              servings={servings}
              baseServings={recipe.baseServings}
              awsConfig={awsConfig}
              onSelectVessel={onSelectVessel}
              onChangeServings={onChangeServings}
            />

            {isScene2 && (
              <button
                type="button"
                onClick={() => setIsCheckPanOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#C8552E] px-3 py-1 text-[10.5px] font-bold text-white shadow-sm transition hover:scale-[1.03] hover:bg-[#AE4725]"
              >
                <Camera className="h-3 w-3" />
                <span>Check My Pan</span>
              </button>
            )}

            {isScene1 ? (
              <button
                type="button"
                onClick={() => onJumpToStep(0)}
                className="inline-flex items-center gap-1 rounded-full bg-[#FFF8EE]/18 px-3 py-1 text-[10.5px] font-semibold backdrop-blur-xs hover:bg-[#FFF8EE]/30"
              >
                <span>Cooking Steps</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onJumpToIntro}
                className="rounded-full bg-[#FFF8EE]/16 px-2.5 py-1 text-[10.5px] font-semibold backdrop-blur-xs hover:bg-[#FFF8EE]/28"
              >
                ← Items
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAudioModal}
              className="rounded-full bg-[#FFF8EE]/16 p-1.5 backdrop-blur-xs hover:bg-[#FFF8EE]/28"
              title="Hindi Audio & AWS Endpoints"
            >
              <Mic className="h-3.5 w-3.5 text-[#E3A02E]" />
            </button>

            <button
              type="button"
              onClick={onExitTheater}
              className="rounded-full bg-[#FFF8EE]/16 p-1.5 backdrop-blur-xs hover:bg-[#FFF8EE]/28"
              title="Change Dish"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* SCENE 1: STRICT SAFE ZONES — LEFT (3%, 24%) | CENTER HOST (29%, 42%) | RIGHT (3%, 24%) */}
      <AnimatePresence mode="wait">
        {isScene1 && (
          <motion.div
            key={`scene1-${recipe.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.38 }}
            className="pointer-events-none absolute inset-0 z-20"
          >
            {/* LEFT SAFE LANE */}
            <div
              onMouseEnter={() => setHoverGesture('point_left')}
              onMouseLeave={() => setHoverGesture('auto')}
              className="pointer-events-auto absolute top-[56px] bottom-[108px] left-[3%] w-[24%] overflow-hidden [text-shadow:0_2px_14px_rgba(14,8,5,0.88)]"
            >
              <div className="border-b border-[#FFF8EE]/28 pb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#FAD89B]">
                  Required Ingredients ({servings} servings · {recipe.prepMinutes || parseInt(recipe.prepTime, 10) || 20}m)
                </p>
                <p className="font-hindi text-[11.5px] font-semibold text-[#FFF8EE]/94">
                  सटीक ml/g और सही घरेलू माप
                </p>
              </div>

              <ul className="mt-2 space-y-2">
                {recipe.ingredients.map((ing, idx) => {
                  const selected = ing.id === selectedIngredientId;
                  const applied = appliedAlternatives[ing.id];
                  const calc = applied
                    ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                    : formatPairedMeasure(ing, selectedVessel, scaleFactor);

                  return (
                    <motion.li
                      key={ing.id}
                      initial={{ opacity: 0, x: -16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.36, delay: idx * 0.12 }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectIngredient(ing.id)}
                        className="group flex w-full items-center gap-3 text-left"
                      >
                        <RealPhotoPiP
                          imageKey={applied?.imageKey || ing.imageKey}
                          searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                          parentIngredientKey={recipe.heroImageKey}
                          alt={ing.name}
                          awsConfig={awsConfig}
                          className={`h-11 w-11 shrink-0 rounded-xl transition ${
                            selected ? 'ring-2 ring-[#E3A02E]' : 'opacity-95 group-hover:scale-105'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-[13px] leading-snug ${
                              selected
                                ? 'font-bold text-[#FFF8EE] underline decoration-[#E3A02E] decoration-2 underline-offset-4'
                                : 'font-semibold text-[#FFF8EE]/95'
                            }`}
                          >
                            {applied ? applied.title : ing.name}
                          </p>
                          <p className="text-[11.5px] font-extrabold text-[#FCE0A6]">
                            {applied ? `${calc.paired} · Swapped` : calc.paired}
                          </p>
                        </div>
                      </button>
                    </motion.li>
                  );
                })}
              </ul>
            </div>

            {/* RIGHT SAFE LANE */}
            <div
              onMouseEnter={() => setHoverGesture('point_right')}
              onMouseLeave={() => setHoverGesture('auto')}
              className="pointer-events-auto absolute top-[56px] right-[3%] bottom-[108px] w-[24%] overflow-hidden text-right [text-shadow:0_2px_14px_rgba(14,8,5,0.88)]"
            >
              <div className="border-b border-[#FFF8EE]/28 pb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#DCEFD3]">
                  If Missing · Substitutes
                </p>
                <p className="font-hindi text-[11.5px] font-semibold text-[#FFF8EE]/94">
                  सामान न हो तो घरेलू विकल्प
                </p>
              </div>

              <div className="mt-3 space-y-3">
                {focusedIngredient?.alternatives.map((alt) => {
                  const isApplied = appliedAlternatives[focusedIngredient.id]?.id === alt.id;
                  const altCalc = formatPairedMeasure(
                    { ...alt, name: alt.title },
                    selectedVessel,
                    scaleFactor
                  );
                  return (
                    <div key={`${focusedIngredient.id}-${alt.id}`}>
                      <div className="flex items-center justify-end gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F7E5C8]/88">
                            No {focusedIngredient.name.split('(')[0].trim()}? Use:
                          </p>
                          <p className="text-[13.5px] font-bold text-[#FFF8EE]">{alt.title}</p>
                          <p className="text-[12px] font-extrabold text-[#CFEBC4]">
                            {altCalc.paired}
                          </p>
                        </div>
                        <RealPhotoPiP
                          imageKey={alt.imageKey || focusedIngredient.imageKey}
                          searchQuery={alt.imageSearchQuery}
                          parentIngredientKey={focusedIngredient.imageKey}
                          alt={alt.title}
                          awsConfig={awsConfig}
                          className="h-12 w-12 shrink-0 rounded-xl"
                        />
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#FFF8EE]/92">
                        {alt.stepAdaptation}
                      </p>
                      <button
                        type="button"
                        onClick={() => onApplyAlternative(focusedIngredient.id, alt)}
                        className="mt-1 text-[11px] font-bold text-[#FAD89B] underline decoration-[#FAD89B]/80 underline-offset-4 hover:text-white"
                      >
                        {isApplied ? 'Alternative applied ✓' : 'Use this substitute →'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {/* SCENE 2: STRICT SAFE ZONES — LEFT (3%, 24%) | DUAL-POV CENTER (29%, 42%) | RIGHT (3%, 24%) */}
        {isScene2 && (
          <motion.div
            key={`scene2-${recipe.id}-${currentStep.id}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.36 }}
            className="pointer-events-none absolute inset-0 z-20"
          >
            {/* LEFT SAFE LANE */}
            <div
              onMouseEnter={() => setHoverGesture('point_left')}
              onMouseLeave={() => setHoverGesture('auto')}
              className="pointer-events-auto absolute top-[56px] bottom-[108px] left-[3%] w-[24%] overflow-hidden [text-shadow:0_2px_14px_rgba(14,8,5,0.88)]"
            >
              <div className="border-b border-[#FFF8EE]/28 pb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#FAD89B]">
                  Step {currentStep.stepNumber} · {currentStep.title}
                </p>
                <p className="font-hindi text-[11.5px] font-semibold text-[#FFF8EE]/94">
                  {currentStep.hindiTitle}
                </p>
              </div>

              <ul className="mt-3 space-y-3">
                {stepUsedIngredients.map((ing) => {
                  const applied = appliedAlternatives[ing.id];
                  const calc = applied
                    ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                    : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                  return (
                    <li key={ing.id} className="flex items-center gap-3">
                      <RealPhotoPiP
                        imageKey={applied?.imageKey || ing.imageKey}
                        searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                        parentIngredientKey={recipe.heroImageKey}
                        alt={ing.name}
                        awsConfig={awsConfig}
                        className="h-12 w-12 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-bold leading-snug text-[#FFF8EE]">
                          {applied ? applied.title : ing.name}
                        </p>
                        <p className="text-[12px] font-extrabold text-[#FCE0A6]">
                          {calc.paired}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-4 border-t border-[#FFF8EE]/20 pt-2">
                <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[#FFF8EE]/76">
                  Missing an item? Tap to swap:
                </p>
                <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-1">
                  {recipe.ingredients.map((ing) => (
                    <button
                      key={ing.id}
                      type="button"
                      onClick={() => onOpenMissingSwap(ing.id)}
                      className={`text-[10.5px] font-semibold underline underline-offset-3 ${
                        activeMissingSwapId === ing.id
                          ? 'text-[#FAD89B]'
                          : appliedAlternatives[ing.id]
                          ? 'text-[#CFEBC4]'
                          : 'text-[#FFF8EE]/88 decoration-[#FFF8EE]/40 hover:text-[#FAD89B]'
                      }`}
                    >
                      {ing.name.split('(')[0].trim()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT SAFE LANE */}
            <div
              onMouseEnter={() => setHoverGesture('point_right')}
              onMouseLeave={() => setHoverGesture('auto')}
              className="pointer-events-auto absolute top-[56px] right-[3%] bottom-[108px] w-[24%] overflow-hidden text-right [text-shadow:0_2px_14px_rgba(14,8,5,0.88)]"
            >
              <div className="border-b border-[#FFF8EE]/28 pb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#DCEFD3]">
                  Visual Checkpoint
                </p>
              </div>

              <div className="mt-2.5 flex justify-end">
                <RealPhotoPiP
                  imageKey={currentStep.imageKey}
                  searchQuery={currentStep.imageSearchQuery}
                  parentIngredientKey={currentStep.parentIngredientKey}
                  alt={currentStep.title}
                  awsConfig={awsConfig}
                  className="aspect-[16/10] w-full max-w-[220px] rounded-xl"
                  showAttribution={true}
                />
              </div>

              <p className="mt-2 text-[12px] font-bold leading-snug text-[#FFF8EE]">
                {currentStep.visualCue.label}
              </p>
              <p className="font-hindi mt-0.5 text-[11px] leading-snug text-[#FCE0A6]">
                {currentStep.visualCue.hindiLabel}
              </p>

              <button
                type="button"
                onClick={() => setIsCheckPanOpen(true)}
                className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#FAD89B] underline decoration-[#FAD89B]/85 underline-offset-4 hover:text-white"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Check My Pan →</span>
              </button>

              {isLastStep && onFinishDish && (
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={onFinishDish}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E3A02E] to-[#C8552E] px-3 py-1 text-[11px] font-bold text-[#FFF8EE] shadow-md transition hover:scale-[1.04] active:scale-[0.97]"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Finish &amp; Serve</span>
                  </button>
                </div>
              )}

              {activeMissingSwapId && focusedIngredient && (
                <motion.div
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="mt-3 border-t border-[#FAD89B]/40 pt-2"
                >
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#FAD89B]">
                      Swap: {focusedIngredient.name.split('(')[0]}
                    </span>
                    <button
                      type="button"
                      onClick={onCloseMissingSwap}
                      className="text-[10px] text-[#FFF8EE]/75 underline"
                    >
                      Hide
                    </button>
                  </div>
                  {focusedIngredient.alternatives.map((alt) => (
                    <div key={alt.id} className="mt-1">
                      <p className="text-[11.5px] font-bold text-[#FFF8EE]">{alt.title}</p>
                      <p className="text-[11px] font-extrabold text-[#CFEBC4]">
                        {formatPairedMeasure({ ...alt, name: alt.title }, selectedVessel, scaleFactor).paired}
                      </p>
                      <button
                        type="button"
                        onClick={() => onApplyAlternative(focusedIngredient.id, alt)}
                        className="text-[10.5px] font-bold text-[#FAD89B] underline underline-offset-4"
                      >
                        Apply swap →
                      </button>
                    </div>
                  ))}
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CENTER STAGE SAFE ZONE (left: 29%, width: 42%, cleared above bottom subtitles) */}
      {!isIdle && !isDishComplete && (
        <div className="pointer-events-none absolute top-[48px] bottom-[104px] left-[29%] z-10 w-[42%] overflow-hidden">
          {/* Upper Layer: Calm Illustrated Indian Host (Eye-Level 3/4 POV — exact 55% split) */}
          <div
            className={`absolute inset-x-0 top-0 flex items-end justify-center transition-all duration-300 ease-out ${
              isScene2 ? 'h-[55%]' : 'h-full'
            }`}
          >
            <HostCharacter
              scenePhase={scenePhase}
              isPlaying={isPlaying}
              isMuted={isMuted}
              gestureMode={effectiveGestureMode}
              dimForAction={isScene2 && isForegroundDemo}
              amplitudeRef={amplitudeRef}
              visemeRef={visemeRef}
              customPoseUrls={customHostPoses}
              onUploadClick={onOpenAudioModal}
            />
          </div>

          {/* Lower Layer (Scene 2): 45° Elevated Hand-POV Vessel & Exact Quantity Action Engine (exact 45% split) */}
          {isScene2 && stepActionSequence.length > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-[45%]">
              <DualPovCookingStage
                actionSequence={stepActionSequence}
                stepKey={`${recipe.id}:${currentStep.id}:${selectedVessel.id}:${servings}`}
                isPlaying={isPlaying}
                awsConfig={awsConfig}
                onActiveActionChange={handleActiveActionChange}
              />
            </div>
          )}
        </div>
      )}

      {/* REAL-VS-REAL "CHECK MY PAN" OVERLAY */}
      {isCheckPanOpen && (
        <CheckMyPanOverlay
          step={currentStep}
          nextMeasureText={nextMeasureText}
          awsConfig={awsConfig}
          onVerdictChime={(status) =>
            onPlayChime?.(status === 'ready' ? 'verdict_ready' : 'verdict_wait')
          }
          onClose={() => setIsCheckPanOpen(false)}
        />
      )}

      {/* JOYFUL COMPLETION OVERLAY */}
      <AnimatePresence>
        {!isIdle && isDishComplete && (
          <motion.div
            key="dish-complete"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 250, damping: 24 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#180F0A]/68 p-5 backdrop-blur-sm"
          >
            <div className="w-full max-w-[460px] overflow-hidden rounded-[26px] border border-[#E3A02E]/65 bg-[#FFF8EE] text-[#241914] shadow-[0_24px_60px_-18px_rgba(0,0,0,0.62)]">
              <div className="relative h-44 w-full overflow-hidden">
                <RealPhotoPiP
                  imageKey={recipe.heroImageKey}
                  searchQuery={recipe.imageSearchQuery}
                  alt={recipe.name}
                  awsConfig={awsConfig}
                  className="h-full w-full rounded-none border-0 shadow-none"
                  showAttribution={false}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#241914]/72 via-transparent to-transparent" />
                <span className="absolute bottom-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-[#E3A02E] px-3 py-0.5 text-[10.5px] font-bold text-[#241914]">
                  <Sparkles className="h-3 w-3" />
                  <span>{recipe.name} · Ready</span>
                </span>
              </div>
              <div className="p-5 text-center">
                <h2 className="font-editorial text-2xl font-bold tracking-tight text-[#241914]">
                  Garma-garam taiyaar!
                </h2>
                <p className="mt-1 text-sm font-semibold text-[#C8552E]">
                  Serve &amp; enjoy with zero guesswork.
                </p>
                <p className="font-hindi mt-1 text-xs text-[#6B503E]">
                  गरमा-गरम परोसिए और स्वाद लीजिए!
                </p>
                <div className="mt-4 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onRestartDish || onJumpToIntro}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8552E] px-4 py-2 text-xs font-bold text-[#FFF8EE] transition hover:scale-[1.03] hover:bg-[#AE4725]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Cook Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExitTheater}
                    className="rounded-xl border border-[#DFC6AD] bg-[#FBF2E6] px-4 py-2 text-xs font-bold text-[#4D3628] transition hover:bg-[#F2E3CE]"
                  >
                    Pick Another Dish
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* YOUTUBE-STYLE BOTTOM SUBTITLE & SCRUBBER BAR */}
      {!isIdle && (
        <div className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-[#160E0A]/96 via-[#160E0A]/78 to-transparent px-5 pt-6 pb-2.5 text-[#FFF8EE]">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FAD89B]/35 bg-[#1C120D]/80 px-2.5 py-0.5 text-[9.5px] font-bold tracking-[0.12em] text-[#FCE0A6] uppercase">
              <span className={`h-1.5 w-1.5 rounded-full ${isPlaying && !isMuted ? 'bg-[#E3A02E]' : 'bg-[#FFF8EE]/45'}`} />
              <span>{isScene1 ? 'HOST INTRO' : `STEP ${currentStep.stepNumber} GUIDE`}</span>
            </span>
            <span
              className="hidden max-w-[230px] truncate text-[9.5px] font-semibold text-[#F5DFC0]/82 sm:inline-block"
              title={activeVoiceName}
            >
              {activeVoiceName}
            </span>
          </div>

          <div className="mb-2 flex items-center justify-between gap-3 [text-shadow:0_1px_6px_rgba(0,0,0,0.55)]">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="relative flex h-5 w-5 items-center justify-center">
                  {isPlaying && !isMuted && !audioBlocked && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FAD89B]/35" />
                  )}
                  {isMuted ? (
                    <VolumeX className="relative h-3.5 w-3.5 text-[#F39F7B]" />
                  ) : (
                    <Volume2
                      className={`relative h-3.5 w-3.5 ${
                        audioBlocked
                          ? 'text-[#F5B06C]'
                          : isPlaying
                          ? 'text-[#FAD89B]'
                          : 'text-[#FFF8EE]/65'
                      }`}
                    />
                  )}
                </span>
                <div className="flex h-4 w-4 shrink-0 items-center justify-center gap-[2px]">
                  {[0.55, 1, 0.72].map((mult, i) => (
                    <span
                      key={i}
                      className="w-[2.5px] rounded-full bg-[#FAD89B] transition-all duration-75"
                      style={{
                        height: `${
                          isPlaying && !isMuted && !audioBlocked
                            ? Math.max(24, Math.min(95, speechAmplitude * mult * 100))
                            : 24
                        }%`,
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                {captionMode !== 'hinglish' && (
                  <p className="font-hindi truncate text-[12px] font-medium text-[#FFF8EE]">
                    &ldquo;{subtitleDevanagari}&rdquo;
                  </p>
                )}
                {captionMode !== 'hindi' && (
                  <p className="truncate text-[10.5px] text-[#F5DFC0]/85">{subtitleHinglish}</p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onReplayScene}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                  audioBlocked
                    ? 'animate-pulse bg-[#C8552E] text-white shadow-sm ring-1 ring-[#E3A02E]/70 hover:bg-[#AE4725]'
                    : 'border border-white/22 bg-white/10 text-[#FAD89B] hover:bg-white/20'
                }`}
                title="Replay Audio for this step"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{audioBlocked ? 'Replay Audio' : 'Replay Step'}</span>
              </button>
            </div>
          </div>

          <div className="mb-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onJumpToIntro}
              title="Scene 1: Intro, Ingredients & Alternatives"
              className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/30"
            >
              <div
                className="h-full bg-gradient-to-r from-[#E3A02E] to-[#C8552E] transition-all duration-100"
                style={{ width: isScene1 ? `${Math.round(audioProgress * 100)}%` : '100%' }}
              />
            </button>
            {recipe.steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onJumpToStep(idx)}
                title={`Step ${s.stepNumber}: ${s.title}`}
                className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <div
                  className="h-full bg-gradient-to-r from-[#E3A02E] to-[#C8552E] transition-all duration-100"
                  style={{
                    width:
                      isScene2 && (idx < stepIndex || isDishComplete)
                        ? '100%'
                        : isScene2 && stepIndex === idx
                        ? `${Math.round(audioProgress * 100)}%`
                        : '0%',
                  }}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlay}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={onPrevScene}
                className="rounded-lg p-1.5 hover:bg-white/15"
                title="Previous Step"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onNextScene}
                className="rounded-lg p-1.5 hover:bg-white/15"
                title="Next Step"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onReplayScene}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium hover:bg-white/15"
                title="Replay Scene"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Replay</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="rounded-lg p-1.5 hover:bg-white/15"
                title={isMuted ? 'Unmute Voice' : 'Mute Voice'}
              >
                {isMuted ? <VolumeX className="h-4 w-4 text-[#F39F7B]" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {onToggleSfxMute && (
                <button
                  type="button"
                  onClick={onToggleSfxMute}
                  className="rounded-lg p-1.5 hover:bg-white/15"
                  title={sfxMuted ? 'Enable Kitchen Chimes' : 'Mute Kitchen Chimes'}
                >
                  {sfxMuted ? (
                    <BellOff className="h-3.5 w-3.5 text-[#FFF8EE]/55" />
                  ) : (
                    <Bell className="h-3.5 w-3.5 text-[#E3A02E]" />
                  )}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleCaptionMode}
              className="rounded-lg border border-white/25 px-2 py-0.5 text-[10.5px] font-semibold hover:bg-white/15"
            >
              {captionMode === 'both' ? 'HI + EN' : captionMode === 'hindi' ? 'हिन्दी' : 'Hinglish'}
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};
