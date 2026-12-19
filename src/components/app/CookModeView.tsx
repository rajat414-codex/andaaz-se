import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Eye,
  LogOut,
  Mic,
  Repeat2,
  RotateCcw,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AwsConfigState,
  DishRecipe,
  IngredientAlternative,
  VisemeType,
} from '../../types/cooking';
import { BartanVessel, formatPairedMeasure, VesselId } from '../../utils/measurements';
import { RealPhotoPiP } from '../media/RealPhotoPiP';
import { MeraBartanBar } from '../player/MeraBartanBar';
import { CheckMyPanOverlay } from '../player/CheckMyPanOverlay';
import { HostCharacter } from '../HostCharacter';
import { BrandMark } from './BrandMark';

interface CookModeViewProps {
  recipe: DishRecipe;
  stage: 'ingredients' | 'cooking';
  stepIndex: number;
  selectedVessel: BartanVessel;
  servings: number;
  awsConfig: AwsConfigState;
  appliedAlternatives: Record<string, IngredientAlternative>;
  isPlaying: boolean;
  isMuted: boolean;
  audioBlocked: boolean;
  speechAmplitude: number;
  activeVoiceName: string;
  visemeRef: React.MutableRefObject<VisemeType>;
  amplitudeRef: React.MutableRefObject<number>;
  customHostPoses: Record<string, string>;
  onChangeStage: (stage: 'ingredients' | 'cooking') => void;
  onChangeStepIndex: (idx: number) => void;
  onSelectVessel: (id: VesselId) => void;
  onChangeServings: (next: number) => void;
  onApplyAlternative: (ingId: string, alt: IngredientAlternative) => void;
  onPlayCurrentVoice: (devanagari: string, hinglish: string, key: string) => void;
  onStopVoice: () => void;
  onToggleMute: () => void;
  onPlayChime: (kind?: 'step_done' | 'verdict_ready' | 'verdict_wait' | 'dish_ready') => void;
  onOpenAudioModal: () => void;
  onExit: () => void;
}

export const CookModeView: React.FC<CookModeViewProps> = ({
  recipe,
  stage,
  stepIndex,
  selectedVessel,
  servings,
  awsConfig,
  appliedAlternatives,
  isPlaying,
  isMuted,
  audioBlocked,
  speechAmplitude,
  activeVoiceName,
  visemeRef,
  amplitudeRef,
  customHostPoses,
  onChangeStage,
  onChangeStepIndex,
  onSelectVessel,
  onChangeServings,
  onApplyAlternative,
  onPlayCurrentVoice,
  onStopVoice,
  onToggleMute,
  onPlayChime,
  onOpenAudioModal,
  onExit,
}) => {
  const [selectedIngId, setSelectedIngId] = useState<string>(recipe.ingredients[0]?.id || '');
  const [checkedIngs, setCheckedIngs] = useState<Record<string, boolean>>({});
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [isCheckPanOpen, setIsCheckPanOpen] = useState(false);
  const [showHostCutout, setShowHostCutout] = useState(false);
  const [hostAvailable, setHostAvailable] = useState(false);

  const step = recipe.steps[stepIndex] || recipe.steps[0];
  const nextStep = recipe.steps[stepIndex + 1];
  const scaleFactor = servings / Math.max(1, recipe.baseServings || 2);

  // Check if transparent cutout PNG exists before showing optional Host Cutout toggle
  useEffect(() => {
    let active = true;
    const probe = async () => {
      if (customHostPoses.idle) {
        if (active) setHostAvailable(true);
        return;
      }
      try {
        const res = await fetch('/host/host-idle.png', { method: 'HEAD' });
        const ct = res.headers.get('content-type') || '';
        if (active && res.ok && ct.startsWith('image/')) setHostAvailable(true);
      } catch {
        // Optional only
      }
    };
    void probe();
    return () => {
      active = false;
    };
  }, [customHostPoses.idle]);

  // Reset selected ingredient cleanly when switching dishes
  useEffect(() => {
    setSelectedIngId(recipe.ingredients[0]?.id || '');
    setIsCheckPanOpen(false);
  }, [recipe.id, recipe.ingredients]);

  // Step countdown timer derived from step.durationMs (sensible cooking mins display)
  const stepTimerSeconds = Math.max(60, Math.round((step.durationMs || 8000) / 1000) * 30);
  const [secondsLeft, setSecondsLeft] = useState(stepTimerSeconds);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    setSecondsLeft(stepTimerSeconds);
    setTimerRunning(false);
    setIsCheckPanOpen(false);
    onStopVoice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.id, stage, stepTimerSeconds]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          onPlayChime('verdict_ready');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [onPlayChime, timerRunning]);

  const fmtTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const focusedIngredient =
    recipe.ingredients.find((i) => i.id === selectedIngId) || recipe.ingredients[0];

  const nextIng = nextStep
    ? recipe.ingredients.find((i) => nextStep.ingredientIdsUsed.includes(i.id))
    : undefined;
  const nextMeasureText = nextIng
    ? `${formatPairedMeasure(nextIng, selectedVessel, scaleFactor).paired} ${nextIng.name}`
    : 'the next step';

  const progressPct = Math.round(((stepIndex + 1) / Math.max(1, recipe.steps.length)) * 100);

  const sourceBadge =
    recipe.sourceType === 'smart_local'
      ? 'Smart Local Mode'
      : recipe.sourceType === 'themealdb'
      ? 'TheMealDB Live'
      : recipe.sourceType === 'aws_lambda'
      ? 'AWS Lambda Live'
      : 'Verified Recipe';

  const handleToggleVoice = () => {
    if (isPlaying) {
      onStopVoice();
      return;
    }
    if (stage === 'ingredients') {
      onPlayCurrentVoice(
        recipe.introVoice.devanagari,
        recipe.introVoice.hinglish,
        `${recipe.id}:intro`
      );
    } else {
      onPlayCurrentVoice(step.voice.devanagari, step.voice.hinglish, `${recipe.id}:${step.id}`);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#201612]">
      {/* TOP CONTROL BAR */}
      <header className="sticky top-0 z-30 border-b border-[#E6DDD2] bg-[#FAF6F0]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <div className="flex items-center gap-4">
            <BrandMark showHindi={false} onClick={onExit} />
            <div className="hidden h-7 w-px bg-[#E6DDD2] lg:block" />
            <div className="hidden items-center gap-2.5 lg:flex">
              <h1 className="font-editorial text-[19px] font-semibold text-[#201612]">
                {recipe.name}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F8EBE4] px-2.5 py-0.5 text-[11px] font-semibold text-[#C65D3B]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
                <span>Cooking Mode</span>
              </span>
              <span className="rounded-full bg-[#F4ECE2] px-2 py-0.5 text-[10px] font-semibold text-[#6F5E52]">
                {sourceBadge}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <MeraBartanBar
              selectedVessel={selectedVessel}
              servings={servings}
              baseServings={recipe.baseServings}
              awsConfig={awsConfig}
              variant="light"
              onSelectVessel={onSelectVessel}
              onChangeServings={onChangeServings}
            />

            <button
              type="button"
              onClick={onOpenAudioModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-1.5 text-[11.5px] font-semibold text-[#201612] hover:border-[#C65D3B]"
            >
              <Mic className="h-3.5 w-3.5 text-[#C65D3B]" />
              <span className="hidden sm:inline">Audio &amp; AWS</span>
            </button>

            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-1.5 text-[11.5px] font-semibold text-[#201612] hover:border-[#C65D3B]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>

        {/* Clean Two-Stage Toggle Bar */}
        <div className="border-t border-[#E6DDD2]/65 bg-[#F4ECE2]/65">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-2 sm:px-8">
            <div className="inline-flex rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] p-0.5">
              <button
                type="button"
                onClick={() => onChangeStage('ingredients')}
                className={`rounded-lg px-3.5 py-1 text-[12px] font-semibold transition ${
                  stage === 'ingredients'
                    ? 'bg-[#264222] text-white'
                    : 'text-[#5F534C] hover:text-[#201612]'
                }`}
              >
                1. Ingredients &amp; Swaps
              </button>
              <button
                type="button"
                onClick={() => onChangeStage('cooking')}
                className={`rounded-lg px-3.5 py-1 text-[12px] font-semibold transition ${
                  stage === 'cooking'
                    ? 'bg-[#264222] text-white'
                    : 'text-[#5F534C] hover:text-[#201612]'
                }`}
              >
                2. Step-by-Step Cooking ({recipe.steps.length} steps)
              </button>
            </div>

            <span className="hidden truncate text-[11px] font-medium text-[#6B5A4E] sm:inline">
              Voice: {activeVoiceName}
            </span>
          </div>
        </div>
      </header>

      {/* SCENE 1: INGREDIENTS & MISSING-ITEM SWAPS */}
      {stage === 'ingredients' ? (
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-8 sm:px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
                SCENE 1 • EXACT METRIC + GHAR KA NAAP
              </p>
              <h2 className="font-editorial mt-1 text-[32px] leading-tight font-semibold text-[#201612]">
                {recipe.name} — Ingredients &amp; Swaps
              </h2>
              <p className="mt-1 text-[14px] text-[#5F534C]">
                Tap any ingredient on the left to inspect realistic Indian kitchen substitutes. All
                values auto-scale with <strong>{servings} servings</strong> and{' '}
                <strong>{selectedVessel.name}</strong>.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleVoice}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DFB6A5] bg-[#F8EBE4] px-4 py-2.5 text-[13px] font-semibold text-[#9E462A] transition hover:bg-[#F3DDD2]"
              >
                {isPlaying ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>{isPlaying ? 'Stop Intro' : 'Play Hindi Intro'}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeStage('cooking')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#264222] px-5 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1C3119]"
              >
                <span>Start Step 1</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr]">
            {/* LEFT: Required Ingredients with Real 48px Thumbnails */}
            <section className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom">
              <h3 className="font-editorial border-b border-[#E6DDD2]/80 pb-3 text-[21px] font-semibold text-[#201612]">
                Required Ingredients
              </h3>
              <ul className="mt-4 divide-y divide-[#EFE6DA]">
                {recipe.ingredients.map((ing) => {
                  const selected = ing.id === selectedIngId;
                  const applied = appliedAlternatives[ing.id];
                  const calc = applied
                    ? formatPairedMeasure(
                        { ...applied, name: applied.title },
                        selectedVessel,
                        scaleFactor
                      )
                    : formatPairedMeasure(ing, selectedVessel, scaleFactor);

                  return (
                    <li key={ing.id} className="py-3 first:pt-1 last:pb-1">
                      <button
                        type="button"
                        onClick={() => setSelectedIngId(ing.id)}
                        className={`flex w-full items-center gap-3.5 rounded-xl p-2 text-left transition ${
                          selected
                            ? 'bg-[#F8EBE4]/80 ring-1 ring-[#DFB6A5]'
                            : 'hover:bg-[#FAF6F0]'
                        }`}
                      >
                        <RealPhotoPiP
                          imageKey={applied?.imageKey || ing.imageKey}
                          searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                          parentIngredientKey={recipe.heroImageKey}
                          alt={ing.name}
                          awsConfig={awsConfig}
                          className="h-12 w-12 shrink-0 rounded-xl border-[#E6DDD2]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-semibold text-[#201612]">
                            {applied ? applied.title : ing.name}
                          </p>
                          <p className="font-hindi text-[11.5px] text-[#7A6B60]">
                            {applied ? applied.hindiTitle : ing.hindiName}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[13px] font-bold text-[#264222]">{calc.metric}</p>
                          <p className="text-[11.5px] font-semibold text-[#C65D3B]">
                            {calc.household}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* RIGHT: Missing Item? Substitutes Panel */}
            <section className="flex flex-col rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4]/65 p-6 shadow-heirloom">
              <div className="flex items-center gap-2 border-b border-[#DFB6A5]/70 pb-3">
                <Repeat2 className="h-4.5 w-4.5 text-[#C65D3B]" />
                <h3 className="font-editorial text-[21px] font-semibold text-[#201612]">
                  Missing Item? Substitutes
                </h3>
              </div>

              {focusedIngredient && (
                <div className="mt-4 space-y-4">
                  <p className="text-[13px] text-[#5F534C]">
                    Alternatives for{' '}
                    <strong className="font-semibold text-[#201612]">
                      {focusedIngredient.name}
                    </strong>
                    :
                  </p>

                  {focusedIngredient.alternatives.map((alt) => {
                    const isApplied = appliedAlternatives[focusedIngredient.id]?.id === alt.id;
                    const altCalc = formatPairedMeasure(
                      { ...alt, name: alt.title },
                      selectedVessel,
                      scaleFactor
                    );
                    return (
                      <div
                        key={alt.id}
                        className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-4 shadow-xs"
                      >
                        <div className="flex items-center gap-3.5">
                          <RealPhotoPiP
                            imageKey={alt.imageKey || focusedIngredient.imageKey}
                            searchQuery={alt.imageSearchQuery}
                            parentIngredientKey={focusedIngredient.imageKey}
                            alt={alt.title}
                            awsConfig={awsConfig}
                            className="h-14 w-14 shrink-0 rounded-xl border-[#E6DDD2]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[14.5px] font-bold text-[#201612]">{alt.title}</p>
                            <p className="text-[12.5px] font-semibold text-[#264222]">
                              {altCalc.paired}
                            </p>
                          </div>
                        </div>
                        <p className="mt-3 text-[13px] leading-relaxed text-[#5F534C]">
                          {alt.stepAdaptation}
                        </p>
                        <p className="font-hindi mt-1 text-[12px] text-[#7A6B60]">
                          {alt.hindiAdaptation}
                        </p>
                        <button
                          type="button"
                          onClick={() => onApplyAlternative(focusedIngredient.id, alt)}
                          className={`mt-3.5 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition ${
                            isApplied
                              ? 'bg-[#264222] text-white'
                              : 'border border-[#264222] bg-[#FDFBF8] text-[#264222] hover:bg-[#264222] hover:text-white'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isApplied ? 'Substitute Applied' : 'Use This Substitute'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </main>
      ) : (
        /* SCENE 2: CLEAN 2-COLUMN STEP-BY-STEP COOKING MODE */
        <main className="mx-auto grid w-full max-w-[1280px] flex-1 gap-7 px-5 py-6 sm:px-8 lg:grid-cols-[1fr_330px]">
          {/* LEFT MAIN COLUMN */}
          <section className="flex flex-col">
            <div className="flex items-center justify-between text-[11.5px] font-semibold">
              <span className="tracking-[0.12em] text-[#C65D3B] uppercase">
                LET&apos;S START COOKING!
              </span>
              <span className="text-[#5F534C]">
                Step {step.stepNumber} of {recipe.steps.length}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EDE3D7]">
              <div
                className="h-full rounded-full bg-[#C65D3B] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-1 text-right text-[11.5px] font-medium text-[#7A6B60]">
              {progressPct}% Completed
            </p>

            {/* Step Title & Instruction */}
            <div className="mt-1">
              <h2 className="font-editorial text-[30px] leading-tight font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
                {step.title}
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#5F534C]">
                {step.voice.englishMeaning}
              </p>
              <p className="font-hindi mt-0.5 text-[13px] text-[#7A6B60]">
                {step.voice.devanagari}
              </p>
            </div>

            {/* Big Crisp 16:9 Real Cooking-Stage Photo + Check My Pan + Optional Host Cutout Toggle */}
            <div className="relative mt-4 overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#201612] shadow-heirloom">
              <RealPhotoPiP
                imageKey={step.imageKey}
                searchQuery={step.imageSearchQuery}
                parentIngredientKey={step.parentIngredientKey || recipe.heroImageKey}
                alt={step.title}
                awsConfig={awsConfig}
                className="aspect-[16/9] max-h-[390px] w-full rounded-none border-0 shadow-none"
                showAttribution={true}
              />

              {hostAvailable && showHostCutout && (
                <div className="pointer-events-none absolute right-2 bottom-0 h-[82%] w-[36%] max-w-[240px]">
                  <HostCharacter
                    scenePhase="scene2_cooking"
                    isPlaying={isPlaying}
                    isMuted={isMuted}
                    gestureMode="cook"
                    dimForAction={false}
                    amplitudeRef={amplitudeRef}
                    visemeRef={visemeRef}
                    customPoseUrls={customHostPoses}
                    onUploadClick={onOpenAudioModal}
                  />
                </div>
              )}

              <div className="absolute top-3 right-3 flex items-center gap-2">
                {hostAvailable && (
                  <button
                    type="button"
                    onClick={() => setShowHostCutout((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold shadow-md backdrop-blur-xs transition ${
                      showHostCutout
                        ? 'bg-[#264222] text-white'
                        : 'bg-[#FDFBF8]/92 text-[#201612] hover:bg-white'
                    }`}
                    title="Optional illustrated host cutout"
                  >
                    <UserRound className="h-3.5 w-3.5" />
                    <span>{showHostCutout ? 'Hide Host' : 'Show Host'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsCheckPanOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#C65D3B] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-md transition hover:bg-[#AE4B2C]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Check My Pan</span>
                </button>
              </div>
            </div>

            {/* 2 Clean Side-by-Side Callout Cards */}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4] p-4.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-[#C65D3B] uppercase">
                  <Eye className="h-3.5 w-3.5" />
                  <span>Visual Checkpoint</span>
                </p>
                <p className="mt-1.5 text-[13.5px] font-semibold text-[#201612]">
                  {step.visualCue.label}
                </p>
                <p className="font-hindi mt-0.5 text-[12px] text-[#5F534C]">
                  {step.visualCue.hindiLabel}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E6DDD2] bg-[#F4ECE2]/90 p-4.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-[#6B5A4E] uppercase">
                  <Repeat2 className="h-3.5 w-3.5" />
                  <span>Cooking Cue / Swap Tip</span>
                </p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#3B2E28]">
                  {step.visualCue.checkpointText}
                </p>
              </div>
            </div>

            {/* Bottom Controls */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DDD2] pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={stepIndex === 0}
                  onClick={() => onChangeStepIndex(Math.max(0, stepIndex - 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-4 py-2 text-[13px] font-semibold text-[#201612] hover:border-[#C65D3B] disabled:opacity-45"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Previous Step</span>
                </button>

                <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[#201612]">
                  <input
                    type="checkbox"
                    checked={Boolean(completedSteps[step.id])}
                    onChange={() =>
                      setCompletedSteps((p) => ({ ...p, [step.id]: !p[step.id] }))
                    }
                    className="h-4 w-4 rounded border-[#CFC4B8] accent-[#264222]"
                  />
                  <span>Mark as Completed</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className="inline-flex items-center gap-2 rounded-xl px-2 py-1 text-[13px] font-semibold text-[#201612] hover:opacity-85"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-white shadow-sm ${
                      audioBlocked
                        ? 'animate-pulse bg-[#C65D3B] ring-2 ring-[#DFB6A5]'
                        : isPlaying
                        ? 'bg-[#264222]'
                        : 'bg-[#C65D3B]'
                    }`}
                  >
                    {isMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </span>
                  <div className="flex h-3.5 items-end gap-[2px]">
                    {[0.6, 1, 0.72].map((mult, idx) => (
                      <span
                        key={idx}
                        className="w-[2.5px] rounded-full bg-[#C65D3B] transition-all duration-75"
                        style={{
                          height: `${
                            isPlaying && !isMuted
                              ? Math.max(26, Math.min(100, speechAmplitude * mult * 100))
                              : 28
                          }%`,
                        }}
                      />
                    ))}
                  </div>
                  <span>{audioBlocked ? 'Replay Voice' : isPlaying ? 'Stop Voice' : 'Voice Instruction'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onPlayCurrentVoice(
                      step.voice.devanagari,
                      step.voice.hinglish,
                      `${recipe.id}:${step.id}`
                    )
                  }
                  className="rounded-lg p-1.5 text-[#5F534C] hover:bg-[#F4ECE2]"
                  title="Replay step voice"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onToggleMute}
                  className="rounded-lg p-1.5 text-[#5F534C] hover:bg-[#F4ECE2]"
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onPlayChime('step_done');
                    setCompletedSteps((p) => ({ ...p, [step.id]: true }));
                    if (stepIndex < recipe.steps.length - 1) {
                      onChangeStepIndex(stepIndex + 1);
                    } else {
                      onPlayChime('dish_ready');
                      onExit();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#264222] px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#1C3119]"
                >
                  <span>{stepIndex < recipe.steps.length - 1 ? 'Next Step' : 'Finish Dish'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT SIDEBAR: Cooking Timer + Synced Ingredients Checklist */}
          <aside className="space-y-5">
            <div className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 text-center shadow-heirloom">
              <h3 className="font-editorial text-[19px] font-semibold text-[#201612]">
                Cooking Timer
              </h3>
              <p className="font-editorial mt-3 text-[44px] leading-none font-semibold tracking-tight text-[#201612] tabular-nums">
                {fmtTimer(secondsLeft)}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning(true)}
                  className="rounded-lg bg-[#264222] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#1C3119]"
                >
                  Start
                </button>
                <button
                  type="button"
                  onClick={() => setTimerRunning(false)}
                  className="rounded-lg border border-[#E6DDD2] bg-[#FAF6F0] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#201612] hover:border-[#C65D3B]"
                >
                  Pause
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(stepTimerSeconds);
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-[#5F534C] hover:text-[#201612]"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-editorial text-[19px] font-semibold text-[#201612]">
                  Recipe Ingredients
                </h3>
                <button
                  type="button"
                  onClick={() => onChangeStage('ingredients')}
                  className="text-[11px] font-semibold text-[#C65D3B] hover:underline"
                >
                  Swaps
                </button>
              </div>
              <p className="mt-0.5 text-[11.5px] text-[#7A6B60]">
                Step {step.stepNumber}
                {nextStep ? ` & ${nextStep.stepNumber}` : ''} items • {servings} srv
              </p>

              <ul className="mt-4 space-y-3 border-t border-[#E6DDD2]/80 pt-4">
                {recipe.ingredients.map((ing) => {
                  const applied = appliedAlternatives[ing.id];
                  const calc = applied
                    ? formatPairedMeasure(
                        { ...applied, name: applied.title },
                        selectedVessel,
                        scaleFactor
                      )
                    : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                  const checked = Boolean(checkedIngs[ing.id]);
                  const active = step.ingredientIdsUsed.includes(ing.id);

                  return (
                    <li key={ing.id}>
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCheckedIngs((prev) => ({ ...prev, [ing.id]: !prev[ing.id] }))
                          }
                          className="mt-0.5 h-4 w-4 rounded border-[#CFC4B8] accent-[#264222]"
                        />
                        <div className="min-w-0 text-[13px] leading-snug">
                          <span
                            className={`${
                              checked
                                ? 'text-[#8C7E74] line-through'
                                : active
                                ? 'font-semibold text-[#201612]'
                                : 'text-[#4B3F38]'
                            }`}
                          >
                            {applied ? applied.title : ing.name}
                          </span>
                          <span className="block text-[11.5px] font-semibold text-[#264222]">
                            {calc.paired}
                          </span>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>

          {/* Real-vs-Real Check My Pan Modal */}
          {isCheckPanOpen && (
            <div className="fixed inset-0 z-50">
              <CheckMyPanOverlay
                step={step}
                nextMeasureText={nextMeasureText}
                awsConfig={awsConfig}
                onVerdictChime={(status) =>
                  onPlayChime(status === 'ready' ? 'verdict_ready' : 'verdict_wait')
                }
                onClose={() => setIsCheckPanOpen(false)}
              />
            </div>
          )}
        </main>
      )}
    </div>
  );
};
