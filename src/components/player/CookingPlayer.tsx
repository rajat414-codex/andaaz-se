import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CornerDownLeft,
  Flame,
  Lightbulb,
  List,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Subtitles,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AwsConfigState,
  CookingStep,
  CueSegment,
  DishRecipe,
  IngredientAlternative,
  VisemeType,
  VoiceEngine,
  VoiceStatus,
} from '../../types/cooking';
import { BartanVessel, formatPairedMeasure, VesselId } from '../../utils/measurements';
import { buildStepActionSequence } from '../../utils/actionSequence';
import { buildCueQueue } from '../../utils/cueTimeline';
import { deriveStepCoaching, getDishStudioTheme } from '../../utils/stepCoaching';
import { getCategoryFallbackPhoto, getVaultPhotoSync } from '../../services/mediaResolver';
import { RealPhotoPiP } from '../media/RealPhotoPiP';
import { MeraBartanBar } from './MeraBartanBar';
import { CheckMyPanOverlay } from './CheckMyPanOverlay';
import { HostStage } from '../HostStage';
import { BrandMark } from '../app/BrandMark';

export type PaceMode = 'relaxed' | 'normal' | 'quick';

const PACE_MULTIPLIER: Record<PaceMode, number> = {
  relaxed: 1.3,
  normal: 1,
  quick: 0.78,
};

interface Chapter {
  id: string;
  index: number;
  kind: 'intro' | 'ingredients' | 'step' | 'serve';
  shortLabel: string;
  title: string;
  durationMs: number;
  step?: CookingStep;
  stepIdx?: number;
}

interface CookingPlayerProps {
  mode: 'idle' | 'active';
  activationNonce: number;
  introAdvanceNonce: number;
  recipe: DishRecipe;
  quickPickDishes: DishRecipe[];
  isGenerating: boolean;
  selectedVessel: BartanVessel;
  servings: number;
  awsConfig: AwsConfigState;
  appliedAlternatives: Record<string, IngredientAlternative>;
  isAudioPlaying: boolean;
  isMuted: boolean;
  audioBlocked: boolean;
  audioProgress: number;
  clockMs: number;
  speechAmplitude: number;
  playbackSpeed: number;
  activeVoiceName: string;
  voiceTierLabel: string;
  voiceEngine: VoiceEngine | string;
  voiceStatus: VoiceStatus | string;
  voiceError?: string;
  showSyncMonitor: boolean;
  visemeRef: React.MutableRefObject<VisemeType>;
  amplitudeRef: React.MutableRefObject<number>;
  emphasizeRef: React.MutableRefObject<boolean>;
  customHostPoses: Record<string, string>;
  customHostVideos: Record<string, string>;
  onStartDish: (query: string) => Promise<void>;
  onOpenDish: (dish: DishRecipe) => void;
  onSelectVessel: (id: VesselId) => void;
  onChangeServings: (next: number) => void;
  onApplyAlternative: (ingId: string, alt: IngredientAlternative, speak?: boolean) => void;
  onPlaySceneNarration: (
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
    withSeekBuffer?: boolean
  ) => void;
  onPauseAudio: () => void;
  onResumeAudio: () => void;
  onStopAudio: () => void;
  onToggleMute: () => void;
  onSetPlaybackSpeed: (speed: number) => void;
  onPlayChime: (kind?: 'step_done' | 'verdict_ready' | 'verdict_wait' | 'dish_ready') => void;
  onOpenAudioModal: () => void;
  onExit: () => void;
}

function fmtClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`;
}

function getPrepMinutes(r: DishRecipe): number {
  return r.prepMinutes || parseInt(r.prepTime, 10) || 20;
}

export const CookingPlayer: React.FC<CookingPlayerProps> = ({
  mode,
  activationNonce,
  introAdvanceNonce,
  recipe,
  quickPickDishes,
  isGenerating,
  selectedVessel,
  servings,
  awsConfig,
  appliedAlternatives,
  isAudioPlaying,
  isMuted,
  audioBlocked,
  audioProgress,
  clockMs,
  speechAmplitude,
  playbackSpeed,
  activeVoiceName,
  voiceTierLabel,
  voiceEngine,
  voiceStatus,
  voiceError = '',
  showSyncMonitor,
  visemeRef,
  amplitudeRef,
  emphasizeRef,
  customHostPoses,
  customHostVideos,
  onStartDish,
  onOpenDish,
  onSelectVessel,
  onChangeServings,
  onApplyAlternative,
  onPlaySceneNarration,
  onPauseAudio,
  onResumeAudio,
  onStopAudio,
  onToggleMute,
  onSetPlaybackSpeed,
  onPlayChime,
  onOpenAudioModal,
  onExit,
}) => {
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);
  const lastDispatchedCueKeyRef = useRef('');
  const lastSeenActivationRef = useRef(0);
  const lastIntroNonceRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const [dishInput, setDishInput] = useState('');
  const [hoveredIdleDishId, setHoveredIdleDishId] = useState<string | null>(null);

  const [chapterIndex, setChapterIndex] = useState(0);
  const [cueIndex, setCueIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [pace] = useState<PaceMode>('normal');
  const [subtitleMode, setSubtitleMode] = useState<'both' | 'hi' | 'en'>('both');
  const [playerMode, setPlayerMode] = useState<'guided' | 'guide'>('guided');
  const [guideLang, setGuideLang] = useState<'both' | 'hinglish' | 'hi'>('both');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCheckPanOpen, setIsCheckPanOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [manualIngId, setManualIngId] = useState<string | null>(null);
  const [liveHostState, setLiveHostState] = useState<string>('idle');
  const [addedIngs, setAddedIngs] = useState<Record<string, boolean>>({});
  const [showMicroTip, setShowMicroTip] = useState(false);
  const [actionCycleIdx, setActionCycleIdx] = useState(0);

  const [stepTimerTotal, setStepTimerTotal] = useState(180);
  const [stepTimerLeft, setStepTimerLeft] = useState(180);
  const [stepTimerRunning, setStepTimerRunning] = useState(false);
  const [hoveredChapter, setHoveredChapter] = useState<Chapter | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    },
    []
  );

  const scaleFactor = servings / Math.max(1, recipe.baseServings || 2);
  const studioTheme = useMemo(() => getDishStudioTheme(recipe), [recipe]);
  const paceMult = PACE_MULTIPLIER[pace];

  const chapters: Chapter[] = useMemo(() => {
    const list: Chapter[] = [
      {
        id: 'intro',
        index: 0,
        kind: 'intro',
        shortLabel: 'Intro',
        title: `${recipe.name} — Intro`,
        durationMs: Math.round(3600 * paceMult),
      },
      {
        id: 'ingredients',
        index: 1,
        kind: 'ingredients',
        shortLabel: 'Ingredients',
        title: 'Ingredients & Swaps',
        durationMs: Math.round(Math.max(12000, recipe.ingredients.length * 3200) * paceMult),
      },
    ];
    recipe.steps.forEach((st, idx) => {
      list.push({
        id: st.id,
        index: list.length,
        kind: 'step',
        shortLabel: `Step ${st.stepNumber}`,
        title: `Step ${st.stepNumber}: ${st.title}`,
        durationMs: Math.round(Math.max(7500, st.durationMs || 9500) * paceMult),
        step: st,
        stepIdx: idx,
      });
    });
    list.push({
      id: 'serve',
      index: list.length,
      kind: 'serve',
      shortLabel: 'Serve',
      title: 'Ready to Serve',
      durationMs: 4200,
    });
    return list;
  }, [paceMult, recipe]);

  const totalDurationMs = useMemo(() => chapters.reduce((a, c) => a + c.durationMs, 0), [chapters]);
  const chapterStartMs = useMemo(() => {
    const out: number[] = [];
    let s = 0;
    for (const c of chapters) {
      out.push(s);
      s += c.durationMs;
    }
    return out;
  }, [chapters]);

  const activeChapter = chapters[chapterIndex] || chapters[0];
  const activeStep = activeChapter.kind === 'step' ? activeChapter.step : recipe.steps[0];
  const activeCoaching = useMemo(
    () => (activeStep ? deriveStepCoaching(activeStep, recipe) : null),
    [activeStep, recipe]
  );

  // SINGLE SOURCE OF TRUTH: CueSegment queue locked to voice + subtitle + left row + host gesture
  const cueQueue: CueSegment[] = useMemo(
    () =>
      buildCueQueue(
        recipe,
        chapterIndex,
        appliedAlternatives,
        selectedVessel,
        scaleFactor,
        paceMult
      ) as CueSegment[],
    [appliedAlternatives, chapterIndex, paceMult, recipe, scaleFactor, selectedVessel]
  );

  const safeCueIndex = Math.max(0, Math.min(cueQueue.length - 1, cueIndex));
  const activeCue: CueSegment | null = cueQueue[safeCueIndex] || cueQueue[0] || null;

  const stepActionSeq = useMemo(() => {
    if (activeChapter.kind !== 'step' || !activeChapter.step) return [];
    return buildStepActionSequence(recipe, activeChapter.step, selectedVessel, scaleFactor);
  }, [activeChapter, recipe, scaleFactor, selectedVessel]);

  useEffect(() => {
    if (!stepActionSeq.length) {
      setActionCycleIdx(0);
      return;
    }
    const idx = Math.min(
      stepActionSeq.length - 1,
      Math.floor(Math.max(0, audioProgress) * stepActionSeq.length)
    );
    setActionCycleIdx(idx);
  }, [audioProgress, stepActionSeq.length]);

  const addedCount = useMemo(
    () => recipe.ingredients.filter((i) => addedIngs[i.id]).length,
    [addedIngs, recipe.ingredients]
  );

  useEffect(() => {
    if (mode === 'idle') {
      setIsPlaying(false);
      setIsDrawerOpen(false);
      setIsCheckPanOpen(false);
      setPlayerMode('guided');
      setChapterIndex(0);
      setCueIndex(0);
      setManualIngId(null);
      setShowMicroTip(false);
      lastDispatchedCueKeyRef.current = '';
      return;
    }

    if (lastSeenActivationRef.current !== activationNonce) {
      lastSeenActivationRef.current = activationNonce;
      setChapterIndex(0);
      setCueIndex(0);
      setManualIngId(null);
      setAddedIngs({});
      setShowMicroTip(false);
      setPlayerMode('guided');
      setIsCheckPanOpen(false);
      setIsPlaying(true);
      lastDispatchedCueKeyRef.current = `${activationNonce}:${recipe.id}:0:intro-0`;
    }
  }, [activationNonce, mode, recipe.id]);

  // Advance Scene 0 -> Scene 1 cleanly when synchronous intro-0 cue finishes
  useEffect(() => {
    if (introAdvanceNonce === 0 || introAdvanceNonce === lastIntroNonceRef.current) return;
    lastIntroNonceRef.current = introAdvanceNonce;
    if (mode === 'active' && playerMode === 'guided' && chapterIndex === 0 && autoAdvance) {
      setManualIngId(null);
      setCueIndex(0);
      setChapterIndex(1);
    }
  }, [autoAdvance, chapterIndex, introAdvanceNonce, mode, playerMode]);

  useEffect(() => {
    setShowMicroTip(false);
    if (activeChapter.kind === 'step' && activeChapter.step) {
      const secs = Math.max(60, Math.round((activeChapter.step.durationMs || 8000) / 1000) * 20);
      setStepTimerTotal(secs);
      setStepTimerLeft(secs);
      setStepTimerRunning(false);
    }
  }, [activeChapter.id, activeChapter.kind, activeChapter.step]);

  useEffect(() => {
    if (!stepTimerRunning || !isPlaying) return;
    const id = window.setInterval(() => {
      setStepTimerLeft((prev) => {
        if (prev <= 1) {
          setStepTimerRunning(false);
          onPlayChime('verdict_ready');
          showToast('Step timer complete');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, onPlayChime, showToast, stepTimerRunning]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const playCueNow = useCallback(
    (chIdx: number, cIdx: number, cuesForScene: CueSegment[]) => {
      const cue = cuesForScene[cIdx];
      if (!cue) return;
      const dispatchKey = `${activationNonce}:${recipe.id}:${chIdx}:${cue.id}`;
      lastDispatchedCueKeyRef.current = dispatchKey;

      const kind =
        chIdx === 0
          ? 'welcome'
          : chIdx === 1
          ? 'ingredients'
          : chIdx === chapters.length - 1
          ? 'serve'
          : 'step';

      onPlaySceneNarration({
        key: `${recipe.id}:${cue.audioKey}`,
        assetKey: `${recipe.id}/${cue.audioKey}.mp3`,
        sceneIndex: chIdx,
        sceneKind: kind,
        devanagari: cue.spokenText,
        hinglish: cue.subtitleEn,
        durationMs: cue.estDurationMs,
        onFinished: () => {
          if (lastDispatchedCueKeyRef.current !== dispatchKey) return;
          if (cIdx + 1 < cuesForScene.length) {
            setCueIndex(cIdx + 1);
            return;
          }
          if (!autoAdvance) {
            setIsPlaying(false);
            return;
          }
          if (chIdx + 1 < chapters.length) {
            if (chIdx >= 2 && chIdx < chapters.length - 1) onPlayChime('step_done');
            if (chIdx + 1 === chapters.length - 1) onPlayChime('dish_ready');
            setManualIngId(null);
            setCueIndex(0);
            setChapterIndex(chIdx + 1);
          } else {
            setIsPlaying(false);
          }
        },
      });
    },
    [activationNonce, autoAdvance, chapters.length, onPlayChime, onPlaySceneNarration, recipe.id]
  );

  useEffect(() => {
    if (mode !== 'active' || playerMode !== 'guided' || !isPlaying || !activeCue) return;
    const dispatchKey = `${activationNonce}:${recipe.id}:${chapterIndex}:${activeCue.id}`;
    if (lastDispatchedCueKeyRef.current === dispatchKey) return;
    playCueNow(chapterIndex, safeCueIndex, cueQueue);
  }, [activationNonce, activeCue, chapterIndex, cueQueue, isPlaying, mode, playCueNow, playerMode, recipe.id, safeCueIndex]);

  const jumpToChapter = useCallback(
    (nextIdx: number, playImmediately = true) => {
      const clamped = Math.max(0, Math.min(chapters.length - 1, nextIdx));
      setManualIngId(null);
      setIsCheckPanOpen(false);
      setChapterIndex(clamped);
      setCueIndex(0);
      lastDispatchedCueKeyRef.current = '';
      if (playImmediately) {
        setIsPlaying(true);
        const cues = buildCueQueue(
          recipe,
          clamped,
          appliedAlternatives,
          selectedVessel,
          scaleFactor,
          paceMult
        ) as CueSegment[];
        playCueNow(clamped, 0, cues);
      } else {
        setIsPlaying(false);
        onStopAudio();
      }
    },
    [appliedAlternatives, chapters.length, onStopAudio, paceMult, playCueNow, recipe, scaleFactor, selectedVessel]
  );

  const handleTogglePlayPause = useCallback(() => {
    if (playerMode === 'guide') {
      setPlayerMode('guided');
      setIsPlaying(true);
      lastDispatchedCueKeyRef.current = '';
      playCueNow(chapterIndex, safeCueIndex, cueQueue);
      return;
    }
    if (isPlaying) {
      setIsPlaying(false);
      onPauseAudio();
    } else {
      setIsPlaying(true);
      if (isAudioPlaying || audioProgress > 0.04) {
        onResumeAudio();
      } else {
        lastDispatchedCueKeyRef.current = '';
        playCueNow(chapterIndex, safeCueIndex, cueQueue);
      }
    }
  }, [audioProgress, chapterIndex, cueQueue, isAudioPlaying, isPlaying, onPauseAudio, onResumeAudio, playCueNow, playerMode, safeCueIndex]);

  const handleReplayScene = useCallback(() => {
    setPlayerMode('guided');
    setCueIndex(0);
    setIsPlaying(true);
    lastDispatchedCueKeyRef.current = '';
    playCueNow(chapterIndex, 0, cueQueue);
  }, [chapterIndex, cueQueue, playCueNow]);

  const handleFocusIngredient = useCallback(
    (ingId: string, toggleAdded = false) => {
      setManualIngId(ingId);
      if (toggleAdded) {
        setAddedIngs((p) => ({ ...p, [ingId]: !p[ingId] }));
      }
      if (activeChapter.kind === 'ingredients') {
        const hitIdx = cueQueue.findIndex(
          (c) => c.kind === 'ingredient' && c.activeIngredientId === ingId
        );
        if (hitIdx >= 0) {
          setCueIndex(hitIdx);
          if (isPlaying) {
            playCueNow(chapterIndex, hitIdx, cueQueue);
          }
        }
      }
    },
    [activeChapter.kind, chapterIndex, cueQueue, isPlaying, playCueNow]
  );

  const handleApplySwapWithToast = useCallback(
    (ingId: string, alt: IngredientAlternative, speak = true) => {
      onApplyAlternative(ingId, alt, speak);
      showToast('Swap applied · quantities updated');
    },
    [onApplyAlternative, showToast]
  );

  const handleAddTwoMinutes = useCallback(() => {
    setStepTimerTotal((t) => t + 120);
    setStepTimerLeft((l) => l + 120);
    setStepTimerRunning(true);
    showToast('Added 2 min to step timer');
  }, [showToast]);

  const handleCycleSpeed = () => {
    const order: (0.75 | 1 | 1.25)[] = [0.75, 1, 1.25];
    const next = order[(order.indexOf(playbackSpeed as 0.75 | 1 | 1.25) + 1) % order.length];
    onSetPlaybackSpeed(next);
  };

  const handleToggleFullscreen = useCallback(() => {
    const el = playerWrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) void el.requestFullscreen?.();
    else void document.exitFullscreen?.();
  }, []);

  const buildExportText = useCallback(() => {
    const lines = [
      `${recipe.name} (${recipe.hindiName}) — ${servings} servings · ${selectedVessel.name}`,
      `Total time: ${getPrepMinutes(recipe)} mins`,
      '',
      'Ingredients:',
      ...recipe.ingredients.map((ing) => {
        const applied = appliedAlternatives[ing.id];
        const calc = applied
          ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
          : formatPairedMeasure(ing, selectedVessel, scaleFactor);
        return `${addedIngs[ing.id] ? '[x]' : '[ ]'} ${applied ? applied.title : ing.name} — ${calc.metric} (${calc.household})`;
      }),
      '',
      'Steps:',
      ...recipe.steps.map((st) => `${st.stepNumber}. ${st.title}: ${st.voice.englishMeaning}`),
      '',
      'Shared via AndaaZ Se (Exact Metric + Ghar Ka Naap)',
    ];
    return lines.join('\n');
  }, [addedIngs, appliedAlternatives, recipe, scaleFactor, selectedVessel, servings]);

  const handleCopyRecipe = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(buildExportText());
      showToast('Shopping list copied');
    } catch {
      showToast('Clipboard blocked by browser');
    }
  }, [buildExportText, showToast]);

  const handleShareRecipe = useCallback(async () => {
    const text = buildExportText();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `${recipe.name} — AndaaZ Se`, text });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyRecipe();
  }, [buildExportText, handleCopyRecipe, recipe.name]);

  useEffect(() => {
    if (mode !== 'active') return;
    const onKeyDown = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName?.toLowerCase() || '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (ev.key === 'Escape') {
        if (isCheckPanOpen) setIsCheckPanOpen(false);
        else if (isDrawerOpen) setIsDrawerOpen(false);
        return;
      }
      if (ev.key === ' ') {
        ev.preventDefault();
        handleTogglePlayPause();
      } else if (ev.key === 'ArrowRight' && chapterIndex < chapters.length - 1) {
        jumpToChapter(chapterIndex + 1, true);
      } else if (ev.key === 'ArrowLeft' && chapterIndex > 0) {
        jumpToChapter(chapterIndex - 1, true);
      } else if (ev.key.toLowerCase() === 'm') {
        onToggleMute();
      } else if (ev.key.toLowerCase() === 'f') {
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chapterIndex, chapters.length, handleToggleFullscreen, handleTogglePlayPause, isCheckPanOpen, isDrawerOpen, jumpToChapter, mode, onToggleMute]);

  const cueProg = Math.max(0, Math.min(1, audioProgress));
  const chapterProgress =
    cueQueue.length > 0 ? Math.min(1, (safeCueIndex + cueProg) / cueQueue.length) : cueProg;
  const currentElapsedMs =
    (chapterStartMs[chapterIndex] || 0) + chapterProgress * activeChapter.durationMs;

  const activeIngId =
    manualIngId || activeCue?.activeIngredientId || recipe.ingredients[0]?.id || '';
  const focusedIngredient =
    recipe.ingredients.find((i) => i.id === activeIngId) || recipe.ingredients[0];

  const idleDish =
    quickPickDishes.find((d) => d.id === hoveredIdleDishId) || quickPickDishes[0] || recipe;
  const idleHeroPhoto = useMemo(
    () =>
      getVaultPhotoSync(idleDish.heroImageKey, awsConfig.cloudFrontMediaUrl)?.url ||
      getCategoryFallbackPhoto(idleDish.name).url ||
      '/photos/gajar-ka-halwa-bowl.jpg',
    [awsConfig.cloudFrontMediaUrl, idleDish.heroImageKey, idleDish.name]
  );

  const stagePhotoUrl = useMemo(() => {
    const key =
      activeChapter.kind === 'step' && activeChapter.step
        ? activeChapter.step.imageKey
        : recipe.heroImageKey;
    const query =
      activeChapter.kind === 'step' && activeChapter.step
        ? activeChapter.step.imageSearchQuery
        : recipe.imageSearchQuery;
    const vault = getVaultPhotoSync(key, awsConfig.cloudFrontMediaUrl);
    if (vault?.url && !awsConfig.cloudFrontMediaUrl) return vault.url;
    return getCategoryFallbackPhoto(`${key} ${query}`).url || '/photos/indian-cuisine.jpg';
  }, [activeChapter, awsConfig.cloudFrontMediaUrl, recipe.heroImageKey, recipe.imageSearchQuery]);

  const subtitleHi = activeCue?.subtitleHi || `${recipe.hindiName} — ${recipe.name}`;
  const subtitleEn = activeCue?.subtitleEn || recipe.tagline;

  const stepIngredients = useMemo(() => {
    if (activeChapter.kind !== 'step' || !activeChapter.step) return recipe.ingredients.slice(0, 3);
    const ids = activeChapter.step.ingredientIdsUsed || [];
    const hits = recipe.ingredients.filter((i) => ids.includes(i.id));
    return (hits.length ? hits : recipe.ingredients).slice(0, 4);
  }, [activeChapter, recipe.ingredients]);

  const nextStep =
    activeChapter.kind === 'step' && typeof activeChapter.stepIdx === 'number'
      ? recipe.steps[activeChapter.stepIdx + 1]
      : undefined;
  const nextIng = nextStep
    ? recipe.ingredients.find((i) => nextStep.ingredientIdsUsed.includes(i.id))
    : undefined;
  const nextMeasureText = nextIng
    ? `${formatPairedMeasure(nextIng, selectedVessel, scaleFactor).paired} ${nextIng.name}`
    : 'serving';

  const activeActionCue = stepActionSeq[actionCycleIdx] || stepActionSeq[0];
  const timerRingPct = stepTimerTotal > 0 ? stepTimerLeft / stepTimerTotal : 0;
  const ringCircumference = 2 * Math.PI * 10;

  const voiceStatusDot =
    voiceStatus === 'Speaking'
      ? 'bg-[#2E7D32]'
      : voiceStatus === 'Blocked' || voiceStatus === 'Error'
      ? 'bg-[#C65D3B]'
      : voiceStatus === 'Paused'
      ? 'bg-[#E3A02E]'
      : 'bg-[#C2B6AC]';

  const appliedSwapsList = Object.entries(appliedAlternatives);

  const guideSubstitutes = useMemo(
    () =>
      recipe.ingredients.flatMap((ing) =>
        (ing.alternatives || []).slice(0, 1).map((alt) => ({ ing, alt }))
      ),
    [recipe.ingredients]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#1F1612]">
      {/* ONE SLIM STICKY TOP BAR (60px, frosted alabaster + bottom hairline, zero wrapping!) */}
      <header className="sticky top-0 z-30 h-[60px] border-b border-[#E8E0D6] bg-[#FAF6F0]/88 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Left: Minimal Wordmark */}
          <BrandMark compact onClick={onExit} />

          {/* Center (Active mode only): Clean dish title + live voice status dot */}
          {mode === 'active' && (
            <div className="hidden min-w-0 items-center gap-2 rounded-full border border-[#E8E0D6] bg-white px-3.5 py-1 md:inline-flex">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${voiceStatusDot}`}
                title={`Voice: ${voiceStatus}`}
              />
              <span className="truncate text-[13px] font-medium text-[#1F1612]">
                {recipe.name}
              </span>
              <span className="text-[11px] text-[#8A7E75]">
                {voiceStatus}
              </span>
            </div>
          )}

          {/* Right: Max 3-4 single-line compact controls */}
          <div className="flex shrink-0 items-center gap-2">
            {mode === 'active' && (
              <>
                <MeraBartanBar
                  selectedVessel={selectedVessel}
                  servings={servings}
                  baseServings={recipe.baseServings}
                  awsConfig={awsConfig}
                  onSelectVessel={onSelectVessel}
                  onChangeServings={onChangeServings}
                />

                <button
                  type="button"
                  onClick={() => setIsDrawerOpen((o) => !o)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                    isDrawerOpen
                      ? 'border-[#264222] bg-[#264222] text-white'
                      : 'border-[#E8E0D6] bg-white text-[#1F1612] hover:bg-[#F4ECE2]/70'
                  }`}
                >
                  <List className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span className="hidden sm:inline">Full List</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onOpenAudioModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E8E0D6] bg-white px-2.5 text-[13px] font-medium whitespace-nowrap text-[#1F1612] transition-colors hover:bg-[#F4ECE2]/70"
              title={`Settings · ${voiceTierLabel} · ${voiceEngine} (${voiceStatus}${voiceError ? `: ${voiceError}` : ''}) · ${activeVoiceName}`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#5D5149]" strokeWidth={1.75} />
              <span className="hidden sm:inline">Settings</span>
              <span className={`h-1.5 w-1.5 rounded-full ${voiceStatusDot}`} aria-hidden="true" />
            </button>

            {mode === 'active' && (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E0D6] bg-white text-[#5D5149] transition-colors hover:bg-[#F4ECE2]/70 hover:text-[#1F1612]"
                aria-label="Exit to dish picker"
                title="Exit"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MAIN SINGLE-SCREEN VIEWPORT */}
      <main className="flex flex-1 flex-col items-center justify-center px-3 py-4 sm:px-6 sm:py-5">
        {/* 16:9 VIDEO PLAYER FRAME */}
        <div
          ref={playerWrapperRef}
          className={`shadow-stage relative w-full overflow-hidden rounded-2xl bg-[#231914] ring-1 ring-black/8 ${
            mode === 'active'
              ? 'max-w-[min(1260px,calc((100vh-104px)*16/9))]'
              : 'max-w-[min(860px,calc((100vh-252px)*16/9))] min-w-[290px]'
          }`}
        >
          <div className="relative aspect-video w-full overflow-hidden bg-[#231914]">
            {/* ===================== SKELETON LOADING STATE ===================== */}
            {isGenerating ? (
              <div className="relative flex h-full w-full items-center justify-between gap-6 bg-[#231914] px-8 py-10">
                <div className="hidden w-[28%] space-y-3 sm:block">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div key={row} className="flex items-center gap-2.5">
                      <div className="skeleton-dark h-9 w-9 shrink-0 rounded-lg" />
                      <div className="flex-1 space-y-1.5">
                        <div className="skeleton-dark h-2.5 w-4/5 rounded" />
                        <div className="skeleton-dark h-2 w-1/2 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-1 flex-col items-center justify-center text-center">
                  <div className="skeleton-dark h-12 w-12 rounded-full" />
                  <p className="mt-4 text-[13px] font-medium text-[#EADFD5]">
                    Preparing exact recipe &amp; real photos…
                  </p>
                  <div className="skeleton-dark mt-2 h-2.5 w-40 rounded" />
                </div>
                <div className="hidden w-[26%] space-y-2.5 sm:block">
                  <div className="skeleton-dark ml-auto aspect-[16/10] w-full rounded-xl" />
                  <div className="skeleton-dark ml-auto h-2.5 w-3/4 rounded" />
                  <div className="skeleton-dark ml-auto h-2 w-1/2 rounded" />
                </div>
              </div>
            ) : mode === 'idle' ? (
              /* ===================== ELEVATED IDLE HERO POSTER ===================== */
              <div className="relative h-full w-full overflow-hidden">
                <img
                  src={idleHeroPhoto}
                  alt={idleDish.name}
                  className="animate-ken-burns absolute inset-0 z-0 h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-t from-[#160E0A]/84 via-[#160E0A]/30 to-[#160E0A]/14" />

                <div className="relative z-20 flex h-full flex-col items-center justify-center px-6 pb-4 text-center">
                  <h1 className="font-editorial text-[26px] leading-[1.12] font-semibold tracking-[-0.025em] text-[#FAF6F0] drop-shadow-[0_3px_14px_rgba(0,0,0,0.45)] sm:text-[42px]">
                    Aaj kya banane ka mann hai?
                  </h1>

                  <button
                    type="button"
                    onClick={() => onOpenDish(idleDish)}
                    aria-label={`Play ${idleDish.name} tutorial`}
                    className="mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#1F1612] shadow-[0_12px_28px_rgba(0,0,0,0.36)] transition-transform hover:scale-105"
                  >
                    <Play className="h-5 w-5 translate-x-[1.5px] fill-current" />
                  </button>

                  <p className="mt-3 text-[12.5px] font-medium text-[#F4ECE2]/92 tabular-nums">
                    {idleDish.name} · {getPrepMinutes(idleDish)} min
                  </p>
                </div>
              </div>
            ) : (
              /* ===================== ACTIVE 16:9 THEATER STAGE ===================== */
              <>
                {/* LAYER 0: Background photo / warm studio backdrop */}
                <div className="absolute inset-0 z-0" style={{ background: studioTheme.bg }}>
                  {playerMode === 'guided' && activeChapter.kind !== 'ingredients' && (
                    <img
                      src={stagePhotoUrl}
                      alt={activeChapter.title}
                      className={`h-full w-full object-cover transition-opacity duration-300 ${
                        activeChapter.kind === 'step' ? 'opacity-48' : 'opacity-86'
                      } ${isPlaying ? 'animate-ken-burns' : 'animate-ken-burns-paused'}`}
                    />
                  )}
                </div>

                {/* LAYER 1: Decorative scrims & subtle grain (ALL pointer-events-none!) */}
                <div className="pointer-events-none absolute inset-0 z-[1]">
                  {playerMode === 'guided' && activeChapter.kind === 'step' && (
                    <div className="absolute inset-0 opacity-62" style={{ background: studioTheme.bg }} />
                  )}
                  <div className="bg-film-grain absolute inset-0" />
                  <div className="absolute inset-y-0 left-0 w-[34%] bg-gradient-to-r from-[#140B07]/90 via-[#140B07]/56 to-transparent" />
                  <div className="absolute inset-y-0 right-0 w-[34%] bg-gradient-to-l from-[#140B07]/90 via-[#140B07]/56 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-[#120A07]/94 via-[#120A07]/58 to-transparent" />
                </div>

                {/* LAYER 20: WRITTEN GUIDE VIEW (Scrollable strictly inside 16:9 frame!) */}
                {playerMode === 'guide' && (
                  <div
                    className="guide-scroll absolute inset-x-0 top-[46px] bottom-[112px] z-20 overflow-y-auto px-5 pt-2 pb-6 sm:bottom-[118px] sm:px-8"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(28,19,14,0.92) 0%, rgba(28,19,14,0.96) 100%)',
                    }}
                  >
                    <div className="mx-auto max-w-[780px] space-y-6">
                      {/* Compact Header Row */}
                      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-3.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <h2 className="font-editorial text-[22px] leading-tight font-semibold tracking-[-0.02em] text-[#FAF6F0] sm:text-[26px]">
                              {recipe.name}
                            </h2>
                            <span className="font-hindi text-[17px] leading-[1.5] font-medium text-[#E7DCD0]">
                              {recipe.hindiName}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] font-medium text-[#C8B9AB] tabular-nums">
                            {getPrepMinutes(recipe)} min · {servings} servings · {selectedVessel.name}
                          </p>
                        </div>

                        {/* Minimal Inline Reading Toggle: Both | Hinglish | हिन्दी */}
                        <div className="inline-flex shrink-0 items-center rounded-full border border-white/12 bg-[#1A120E]/72 p-0.5 backdrop-blur-md">
                          {([
                            { id: 'both', label: 'Both' },
                            { id: 'hinglish', label: 'Hinglish' },
                            { id: 'hi', label: 'हिन्दी' },
                          ] as const).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setGuideLang(opt.id)}
                              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                                opt.id === 'hi' ? 'font-hindi' : ''
                              } ${
                                guideLang === opt.id
                                  ? 'bg-[#C65D3B] text-white'
                                  : 'text-[#EAE0D5] hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Section 1 — Ingredients (Saaman / सामग्री) */}
                      <section>
                        <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#E8AD52] uppercase">
                          Saaman <span className="font-hindi ml-1 font-medium tracking-normal text-[#E7DCD0]/80">/ सामग्री</span>
                        </h3>
                        <ul className="mt-2 divide-y divide-white/10">
                          {recipe.ingredients.map((ing) => {
                            const applied = appliedAlternatives[ing.id];
                            const calc = applied
                              ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                              : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                            const engName = applied ? applied.title : ing.name;
                            const hiName = applied ? applied.hindiTitle || applied.title : ing.hindiName || ing.name;

                            return (
                              <li key={ing.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                                <div className="min-w-0">
                                  {(guideLang === 'both' || guideLang === 'hinglish') && (
                                    <span className="text-[14px] font-medium text-[#FAF6F0]">
                                      {engName}
                                    </span>
                                  )}
                                  {guideLang === 'both' && (
                                    <span className="mx-1.5 text-white/25">·</span>
                                  )}
                                  {(guideLang === 'both' || guideLang === 'hi') && (
                                    <span className="font-hindi text-[15px] leading-[1.6] text-[#E7DCD0]">
                                      {hiName}
                                    </span>
                                  )}
                                </div>
                                <span className="shrink-0 text-[13px] font-medium text-[#E8AD52] tabular-nums">
                                  {calc.metric}{' '}
                                  <span className="text-[#C8B9AB]">·</span>{' '}
                                  <span className="text-[#FAF6F0]/90">{calc.household}</span>
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </section>

                      {/* Section 2 — Step-by-Step Instructions (Tarika / बनाने की विधि) */}
                      <section>
                        <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#E8AD52] uppercase">
                          Tarika <span className="font-hindi ml-1 font-medium tracking-normal text-[#E7DCD0]/80">/ बनाने की विधि</span>
                        </h3>
                        <ol className="mt-2 divide-y divide-white/10">
                          {recipe.steps.map((st, idx) => {
                            const coaching = deriveStepCoaching(st, recipe);
                            const minMatch = st.voice?.hinglish?.match(/(\d+(?:\s*[-–]\s*\d+)?)\s*min/i);
                            const stepDuration = minMatch
                              ? `${minMatch[1].replace(/\s+/g, '')} min`
                              : `${Math.max(1, Math.round(getPrepMinutes(recipe) / Math.max(1, recipe.steps.length)))} min`;
                            const heatShort = coaching.heatLabel.replace(/\s*Flame$/i, '');

                            return (
                              <li key={st.id} className="py-4 first:pt-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex min-w-0 items-baseline gap-2.5">
                                    <span className="text-[13px] font-semibold text-[#C65D3B] tabular-nums">
                                      {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <h4 className="text-[14.5px] font-semibold text-[#FAF6F0]">
                                      {guideLang === 'hi' ? st.hindiTitle || st.title : st.title}
                                      {guideLang === 'both' && st.hindiTitle && (
                                        <span className="font-hindi ml-2 text-[14.5px] font-medium text-[#E7DCD0]/80">
                                          {st.hindiTitle}
                                        </span>
                                      )}
                                    </h4>
                                  </div>
                                  <span className="shrink-0 rounded-full border border-white/12 bg-white/6 px-2.5 py-0.5 text-[11px] font-medium text-[#E8AD52] tabular-nums">
                                    {heatShort} · {stepDuration}
                                  </span>
                                </div>

                                {(guideLang === 'both' || guideLang === 'hinglish') && (
                                  <p className="mt-2 text-[14.5px] leading-[1.6] font-normal text-[#FAF6F0]">
                                    {st.voice?.hinglish || st.voice?.englishMeaning}
                                  </p>
                                )}

                                {(guideLang === 'both' || guideLang === 'hi') && (
                                  <p className="font-hindi mt-2 border-l-2 border-[#C65D3B] pl-3 text-[15.5px] leading-[1.75] font-normal text-[#E7DCD0]">
                                    {st.voice?.devanagari}
                                  </p>
                                )}

                                {/* Visual Cue / Pehchaan */}
                                {(st.visualCue?.label || st.visualCue?.hindiLabel) && (
                                  <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12.5px]">
                                    <span className="font-semibold text-[#E8AD52]">
                                      Pehchaan{guideLang !== 'hinglish' && <span className="font-hindi ml-1 font-medium">/ कब रुकना है</span>}:
                                    </span>
                                    {(guideLang === 'both' || guideLang === 'hinglish') && (
                                      <span className="text-[#FAF6F0]/88">{st.visualCue.label}</span>
                                    )}
                                    {guideLang === 'both' && st.visualCue.hindiLabel && (
                                      <span className="text-white/25">·</span>
                                    )}
                                    {(guideLang === 'both' || guideLang === 'hi') && st.visualCue.hindiLabel && (
                                      <span className="font-hindi text-[13.5px] leading-[1.7] text-[#E7DCD0]">
                                        {st.visualCue.hindiLabel}
                                      </span>
                                    )}
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setPlayerMode('guided');
                                    jumpToChapter(idx + 2, true);
                                  }}
                                  className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-[#E8AD52] transition-opacity hover:underline"
                                >
                                  <span>Play this step →</span>
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      </section>

                      {/* Section 3 — Substitutes (Alternatives / विकल्प) */}
                      {guideSubstitutes.length > 0 && (
                        <section className="border-t border-white/10 pt-5">
                          <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#E8AD52] uppercase">
                            Alternatives <span className="font-hindi ml-1 font-medium tracking-normal text-[#E7DCD0]/80">/ विकल्प</span>
                          </h3>
                          <ul className="mt-2 divide-y divide-white/10">
                            {guideSubstitutes.map(({ ing, alt }) => {
                              const altCalc = formatPairedMeasure(
                                { ...alt, name: alt.title },
                                selectedVessel,
                                scaleFactor
                              );
                              return (
                                <li key={`${ing.id}-${alt.id}`} className="py-2.5">
                                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <p className="text-[13.5px] font-medium text-[#FAF6F0]">
                                      <span className="text-[#C8B9AB]">No {ing.name.split('(')[0].trim()}?</span>{' '}
                                      → {alt.title}
                                      {alt.hindiTitle && (
                                        <span className="font-hindi ml-1.5 text-[14px] text-[#E7DCD0]/85">
                                          ({alt.hindiTitle})
                                        </span>
                                      )}
                                    </p>
                                    <span className="shrink-0 text-[12px] font-medium text-[#E8AD52] tabular-nums">
                                      {altCalc.metric} · {altCalc.household}
                                    </span>
                                  </div>
                                  {(guideLang === 'both' || guideLang === 'hinglish') && (
                                    <p className="mt-1 text-[13px] leading-[1.55] text-[#FAF6F0]/86">
                                      {alt.voiceHinglish || alt.stepAdaptation}
                                    </p>
                                  )}
                                  {(guideLang === 'both' || guideLang === 'hi') && (
                                    <p className="font-hindi mt-1 border-l-2 border-[#C65D3B]/70 pl-2.5 text-[14px] leading-[1.7] text-[#E7DCD0]">
                                      {alt.hindiAdaptation || alt.voiceDevanagari}
                                    </p>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      )}
                    </div>
                  </div>
                )}

                {/* LAYER 10: Center host stage (pointer-events-none!) */}
                {playerMode === 'guided' && (activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
                  <div className="pointer-events-none absolute top-[54px] right-[29%] bottom-[92px] left-[29%] z-10 hidden sm:flex">
                    <HostStage
                      scenePhase={activeChapter.kind === 'ingredients' ? 'scene1_intro' : 'scene2_cooking'}
                      isPlaying={isPlaying}
                      isMuted={isMuted}
                      playbackSpeed={playbackSpeed}
                      explicitGesture={activeCue?.gesture || (activeChapter.kind === 'step' ? 'cook' : 'talk')}
                      dimForAction={activeChapter.kind === 'step'}
                      amplitudeRef={amplitudeRef}
                      visemeRef={visemeRef}
                      emphasizeRef={emphasizeRef}
                      customPoseUrls={customHostPoses}
                      customVideoUrls={customHostVideos}
                      onStateChange={setLiveHostState}
                      onUploadClick={onOpenAudioModal}
                    />
                  </div>
                )}

                {/* LAYER 20: INTRO */}
                {playerMode === 'guided' && activeChapter.kind === 'intro' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <h2 className="font-editorial text-[32px] leading-[1.1] font-semibold tracking-[-0.025em] text-[#FAF6F0] drop-shadow-[0_4px_18px_rgba(0,0,0,0.58)] sm:text-[54px]">
                      {recipe.name}
                    </h2>
                    <p className="font-hindi mt-1.5 text-[16px] font-medium text-[#F4ECE2]/92 sm:text-[20px]">
                      {recipe.hindiName}
                    </p>
                    <p className="mt-3 text-[12.5px] font-medium text-[#E8DDD1] tabular-nums">
                      {getPrepMinutes(recipe)} min · {servings} servings · {recipe.ingredients.length} ingredients · {selectedVessel.name}
                    </p>
                  </div>
                )}

                {/* LAYER 20: SCENE 1 — UNBOXED FLOATING INGREDIENTS & ALTERNATIVE */}
                {playerMode === 'guided' && activeChapter.kind === 'ingredients' && (
                  <>
                    <div className="absolute top-[56px] bottom-[102px] left-[2.5%] z-20 hidden w-[26.5%] flex-col min-h-0 sm:flex">
                      <p className="mb-2 shrink-0 text-[10.5px] font-semibold tracking-[0.12em] text-[#E3A02E] uppercase">
                        Ingredients · {recipe.ingredients.length}
                      </p>
                      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                        {recipe.ingredients.map((ing) => {
                          const applied = appliedAlternatives[ing.id];
                          const isCurrent = ing.id === activeIngId;
                          const isAdded = Boolean(addedIngs[ing.id]);
                          const calc = applied
                            ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                            : formatPairedMeasure(ing, selectedVessel, scaleFactor);

                          return (
                            <li
                              key={ing.id}
                              style={{ opacity: isCurrent ? 1 : 0.72 }}
                              className="transition-opacity duration-200"
                            >
                              <button
                                type="button"
                                onClick={() => handleFocusIngredient(ing.id, true)}
                                className="flex w-full items-center gap-2.5 py-0.5 text-left"
                              >
                                <span
                                  className={`h-7 w-[2px] shrink-0 rounded-full ${
                                    isCurrent
                                      ? 'bg-[#E3A02E]'
                                      : isAdded
                                      ? 'bg-[#78A66E]'
                                      : 'bg-transparent'
                                  }`}
                                />
                                <RealPhotoPiP
                                  imageKey={applied?.imageKey || ing.imageKey}
                                  searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                  parentIngredientKey={recipe.heroImageKey}
                                  alt={applied ? applied.title : ing.name}
                                  awsConfig={awsConfig}
                                  className="h-9 w-9 shrink-0 rounded-lg border-0 shadow-none ring-1 ring-white/15"
                                />
                                <div className="min-w-0 flex-1 drop-shadow-[0_1px_5px_rgba(0,0,0,0.85)]">
                                  <p
                                    className={`truncate text-[12px] leading-tight lg:text-[13px] ${
                                      isAdded
                                        ? 'text-[#BFE2B7] line-through'
                                        : isCurrent
                                        ? 'font-semibold text-[#FFF8EE]'
                                        : 'font-medium text-[#FAF6F0]'
                                    }`}
                                  >
                                    {applied ? applied.title : ing.name}
                                  </p>
                                  <p className="truncate text-[10.5px] font-medium text-[#F5C56B] tabular-nums">
                                    {calc.metric} · {calc.household}
                                  </p>
                                </div>
                                {isAdded && <Check className="h-3.5 w-3.5 shrink-0 text-[#9AD28E]" />}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="absolute top-[56px] right-[2.5%] bottom-[102px] z-20 hidden w-[26.5%] flex-col justify-center min-h-0 overflow-y-auto text-right sm:flex">
                      {focusedIngredient && focusedIngredient.alternatives[0] && (
                        <div className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                          <p className="text-[10.5px] font-semibold tracking-[0.12em] text-[#E8A58C] uppercase">
                            Alternative
                          </p>
                          {focusedIngredient.alternatives.slice(0, 1).map((alt) => {
                            const isApplied = appliedAlternatives[focusedIngredient.id]?.id === alt.id;
                            const altCalc = formatPairedMeasure(
                              { ...alt, name: alt.title },
                              selectedVessel,
                              scaleFactor
                            );
                            return (
                              <div key={alt.id} className="mt-2">
                                <p className="font-editorial text-[18px] leading-snug font-semibold tracking-[-0.015em] text-[#FFF8EE] lg:text-[21px]">
                                  {alt.title}
                                </p>
                                <p className="mt-0.5 text-[11.5px] font-medium text-[#F5C56B] tabular-nums">
                                  {altCalc.metric} · {altCalc.household}
                                </p>
                                <p className="mt-2 text-[11.5px] leading-relaxed text-[#FAF6F0]/86">
                                  {alt.stepAdaptation}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleApplySwapWithToast(focusedIngredient.id, alt, true)}
                                  className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                                    isApplied
                                      ? 'bg-[#264222] text-white ring-1 ring-white/15'
                                      : 'border border-white/25 bg-white/12 text-[#FAF6F0] backdrop-blur-sm hover:bg-[#C65D3B] hover:border-[#C65D3B]'
                                  }`}
                                >
                                  <Check className="h-3 w-3" />
                                  <span>{isApplied ? 'Swap Active' : 'Use Swap'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* LAYER 20: SCENE 2 — UNBOXED STEP INGREDIENTS & VISUAL CHECKPOINT */}
                {playerMode === 'guided' && activeChapter.kind === 'step' && activeChapter.step && activeCoaching && (
                  <>
                    <div className="absolute top-[56px] bottom-[102px] left-[2.5%] z-20 hidden w-[26.5%] flex-col min-h-0 sm:flex">
                      <p className="mb-2 shrink-0 text-[10.5px] font-semibold tracking-[0.12em] text-[#E3A02E] uppercase">
                        Step {activeChapter.step.stepNumber} · {activeChapter.step.title}
                      </p>
                      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                        {stepIngredients.map((ing) => {
                          const applied = appliedAlternatives[ing.id];
                          const isAdded = Boolean(addedIngs[ing.id]);
                          const calc = applied
                            ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                            : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                          return (
                            <li key={ing.id}>
                              <button
                                type="button"
                                onClick={() => setAddedIngs((p) => ({ ...p, [ing.id]: !p[ing.id] }))}
                                className="flex w-full items-center gap-2.5 py-0.5 text-left drop-shadow-[0_1px_5px_rgba(0,0,0,0.88)]"
                              >
                                <RealPhotoPiP
                                  imageKey={applied?.imageKey || ing.imageKey}
                                  searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                  parentIngredientKey={recipe.heroImageKey}
                                  alt={applied ? applied.title : ing.name}
                                  awsConfig={awsConfig}
                                  className="h-9 w-9 shrink-0 rounded-lg border-0 shadow-none ring-1 ring-white/15"
                                />
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`truncate text-[12px] font-semibold lg:text-[13px] ${
                                      isAdded ? 'text-[#BFE2B7] line-through' : 'text-[#FFF8EE]'
                                    }`}
                                  >
                                    {applied ? applied.title : ing.name}
                                  </p>
                                  <p className="truncate text-[10.5px] font-medium text-[#F5C56B] tabular-nums">
                                    {calc.metric} · {calc.household}
                                  </p>
                                </div>
                                {isAdded && <Check className="h-3.5 w-3.5 shrink-0 text-[#9AD28E]" />}
                              </button>
                            </li>
                          );
                        })}
                      </ul>

                      <button
                        type="button"
                        onClick={() => setShowMicroTip((s) => !s)}
                        className="mt-2 inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-[#1A120E]/68 px-3 py-1 text-[10.5px] font-medium text-[#F4ECE2] backdrop-blur-sm hover:bg-[#1A120E]/88"
                      >
                        <Lightbulb className="h-3 w-3 text-[#E3A02E]" />
                        <span className="truncate">{activeCoaching.microTipQuestion}</span>
                      </button>
                      {showMicroTip && (
                        <p className="mt-1.5 shrink-0 rounded-xl border border-white/12 bg-[#1A120E]/82 px-3 py-2 text-[11px] leading-snug text-[#FAF6F0] backdrop-blur-md">
                          {activeCoaching.microTipAnswer}
                        </p>
                      )}
                    </div>

                    <div className="absolute top-[56px] right-[2.5%] bottom-[102px] z-20 hidden w-[26.5%] flex-col items-end justify-center min-h-0 overflow-y-auto text-right sm:flex">
                      <p className="text-[10.5px] font-semibold tracking-[0.12em] text-[#E8A58C] uppercase">
                        Visual Checkpoint
                      </p>
                      <RealPhotoPiP
                        imageKey={activeChapter.step.imageKey}
                        searchQuery={activeChapter.step.imageSearchQuery}
                        parentIngredientKey={activeChapter.step.parentIngredientKey || recipe.heroImageKey}
                        alt={activeChapter.step.title}
                        awsConfig={awsConfig}
                        className="mt-2 aspect-[16/10] w-full max-w-[238px] rounded-xl border-0 shadow-none ring-1 ring-white/15"
                        showAttribution={true}
                      />
                      <p className="mt-2 max-w-[244px] text-[12px] leading-snug font-medium text-[#FAF6F0] drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]">
                        {activeCoaching.checkpointPrompt}
                      </p>
                      <div className="mt-2.5 flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            onPauseAudio();
                            setIsCheckPanOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#C65D3B] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#AE4B2C]"
                        >
                          <Camera className="h-3 w-3" />
                          <span>Check My Pan</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAddTwoMinutes}
                          className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-[#FAF6F0] backdrop-blur-sm hover:bg-white/20"
                        >
                          +2m
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onPlayChime('step_done');
                            jumpToChapter(chapterIndex + 1, true);
                          }}
                          className="rounded-full bg-[#264222] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#1D331A]"
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {/* LAYER 20: SERVE COMPLETION */}
                {playerMode === 'guided' && activeChapter.kind === 'serve' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <h2 className="font-editorial text-[32px] leading-[1.1] font-semibold tracking-[-0.025em] text-[#FFF8EE] drop-shadow-[0_4px_18px_rgba(0,0,0,0.62)] sm:text-[48px]">
                      Garma-garam taiyaar!
                    </h2>
                    <p className="mt-2.5 text-[12.5px] font-medium text-[#EAE0D5] tabular-nums">
                      {recipe.ingredients.length} exact ingredients · {getPrepMinutes(recipe)} min · {servings} servings · {appliedSwapsList.length} swap{appliedSwapsList.length === 1 ? '' : 's'}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => jumpToChapter(0, true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[12.5px] font-medium text-[#1F1612] hover:bg-[#F4ECE2]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Replay</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyRecipe()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#264222] px-4 py-2 text-[12.5px] font-medium text-white hover:bg-[#1D331A]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Exact List</span>
                      </button>
                      <button
                        type="button"
                        onClick={onExit}
                        className="rounded-full border border-white/25 bg-white/10 px-4 py-2 text-[12.5px] font-medium text-[#FAF6F0] backdrop-blur-sm hover:bg-white/20"
                      >
                        Cook Another Dish
                      </button>
                    </div>
                  </div>
                )}

                {/* LAYER 30: SLIM TOP PLAYER HUD */}
                <div className="pointer-events-auto absolute inset-x-3 top-2.5 z-30 flex items-center justify-between gap-2 sm:inset-x-5">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#1A120E]/72 px-2.5 py-1 text-[11px] font-medium text-[#FAF6F0] backdrop-blur-md tabular-nums">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
                      {playerMode === 'guide' && 'Written Guide'}
                      {playerMode === 'guided' && activeChapter.kind === 'intro' && 'Intro'}
                      {playerMode === 'guided' && activeChapter.kind === 'ingredients' && 'Ingredients & Swaps'}
                      {playerMode === 'guided' && activeChapter.kind === 'step' && activeChapter.step &&
                        `Step ${activeChapter.step.stepNumber} / ${recipe.steps.length}`}
                      {playerMode === 'guided' && activeChapter.kind === 'serve' && 'Done'}
                    </span>

                    {playerMode === 'guided' && activeChapter.kind === 'step' && activeCoaching && (
                      <span className="hidden items-center gap-1 rounded-full border border-white/12 bg-[#1A120E]/72 px-2.5 py-1 text-[11px] font-medium text-[#F4ECE2] backdrop-blur-md sm:inline-flex">
                        <Flame className="h-3 w-3 text-[#E3A02E]" />
                        <span>{activeCoaching.heatLabel}</span>
                      </span>
                    )}

                    {playerMode === 'guided' && (activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
                      <span className="hidden items-center gap-1 rounded-full border border-white/12 bg-[#1A120E]/72 px-2.5 py-1 text-[11px] font-medium text-[#E8F6E3] backdrop-blur-md tabular-nums md:inline-flex">
                        {addedCount}/{recipe.ingredients.length} checked
                      </span>
                    )}

                    {playerMode === 'guided' && activeChapter.kind === 'step' && (
                      <button
                        type="button"
                        onClick={() => setStepTimerRunning((r) => !r)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-[#1A120E]/72 py-0.5 pr-2.5 pl-1 text-[11px] font-medium text-[#FAF6F0] backdrop-blur-md hover:bg-[#1A120E]/90"
                        title="Start/Pause step timer"
                      >
                        <svg className="h-5 w-5 -rotate-90" viewBox="0 0 24 24">
                          <circle cx="12" cy="12" r="10" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
                          <circle
                            cx="12"
                            cy="12"
                            r="10"
                            fill="none"
                            stroke="#E3A02E"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringCircumference * (1 - timerRingPct)}
                          />
                        </svg>
                        <span className="tabular-nums">{fmtClock(stepTimerLeft * 1000)}</span>
                      </button>
                    )}
                  </div>

                  {/* Minimal Guided / Guide Toggle (Exact same pill position, size, radius & terracotta fill!) */}
                  <div className="inline-flex items-center rounded-full border border-white/12 bg-[#1A120E]/72 p-0.5 backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => setPlayerMode('guided')}
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                        playerMode === 'guided'
                          ? 'bg-[#C65D3B] text-white'
                          : 'text-[#EAE0D5] hover:text-white'
                      }`}
                    >
                      Guided
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPauseAudio();
                        setIsPlaying(false);
                        setPlayerMode('guide');
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                        playerMode === 'guide'
                          ? 'bg-[#C65D3B] text-white'
                          : 'text-[#EAE0D5] hover:text-white'
                      }`}
                    >
                      <BookOpen className="h-3 w-3" />
                      <span className="hidden sm:inline">Guide</span>
                    </button>
                  </div>
                </div>

                {/* OPTIONAL SYNC MONITOR HUD */}
                {showSyncMonitor && (
                  <div className="pointer-events-none absolute top-12 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#E3A02E]/40 bg-[#1A120E]/88 px-3 py-1 text-[10px] font-medium text-[#FAF6F0] backdrop-blur-md tabular-nums">
                    <span className="text-[#E3A02E]">{clockMs}ms</span>
                    <span>cue: <strong>{activeCue?.id || '-'}</strong></span>
                    <span>host: <strong>{liveHostState}</strong></span>
                    <span>{voiceEngine} · {voiceStatus}</span>
                  </div>
                )}

                {/* Subtle Action Cue Pill on active step */}
                {playerMode === 'guided' && activeChapter.kind === 'step' && activeActionCue && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-[102px] z-20 hidden justify-center sm:flex">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#1A120E]/74 px-3 py-0.5 text-[10.5px] font-medium text-[#F5DFC6] backdrop-blur-md tabular-nums">
                      <Utensils className="h-3 w-3 text-[#E3A02E]" />
                      <span>
                        {activeActionCue.action === 'stir'
                          ? activeActionCue.unitLabel
                          : `${
                              activeActionCue.action === 'liquid_pour'
                                ? 'Pour'
                                : activeActionCue.action === 'sprinkle'
                                ? 'Sprinkle'
                                : 'Scoop'
                            } ${Math.min(activeActionCue.count, actionCycleIdx + 1)}/${activeActionCue.count} · ${activeActionCue.ingredient} (${activeActionCue.unitLabel})`}
                      </span>
                    </span>
                  </div>
                )}

                {/* LAYER 30: COMPACT BOTTOM CHROME */}
                <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex flex-col px-3 pt-1.5 pb-2 sm:px-5 sm:pb-2.5">
                  {/* Floating Translucent Caption Bar + 5-Bar Waveform */}
                  <div className="mb-2 flex flex-wrap items-center justify-center gap-2 text-center">
                    <div className="inline-flex max-w-[92%] flex-col items-center rounded-xl border border-white/10 bg-[#1A120E]/72 px-3.5 py-1.5 backdrop-blur-md">
                      <div className="flex items-center gap-2">
                        <div className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                          {[0.45, 0.8, 1, 0.72, 0.42].map((m, idx) => (
                            <span
                              key={idx}
                              className="w-[2px] rounded-full bg-[#E3A02E]"
                              style={{
                                height: `${
                                  isAudioPlaying && !isMuted
                                    ? Math.max(24, Math.min(100, Math.round(speechAmplitude * m * 115)))
                                    : 24
                                }%`,
                              }}
                            />
                          ))}
                        </div>
                        {(subtitleMode === 'both' || subtitleMode === 'hi') && (
                          <p className="font-hindi line-clamp-1 text-[11.5px] font-medium text-[#FFF8EE] sm:text-[13px]">
                            {subtitleHi}
                          </p>
                        )}
                      </div>
                      {(subtitleMode === 'both' || subtitleMode === 'en') && (
                        <p className="line-clamp-1 text-[10.5px] text-[#E6D7C8] sm:text-[11px]">
                          {subtitleEn}
                        </p>
                      )}
                    </div>

                    {audioBlocked && (
                      <button
                        type="button"
                        onClick={handleReplayScene}
                        className="inline-flex items-center gap-1 rounded-full bg-[#C65D3B] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#AE4B2C]"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Enable Voice</span>
                      </button>
                    )}
                  </div>

                  {/* Clean Chaptered Timeline Scrubber (4px -> 6px on hover) */}
                  <div
                    className="group/bar relative mb-2 flex h-3 cursor-pointer items-center gap-[3px]"
                    onMouseLeave={() => setHoveredChapter(null)}
                  >
                    {hoveredChapter && (
                      <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-md border border-white/12 bg-[#1A120E]/92 px-2.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-[#FAF6F0] backdrop-blur-md">
                        {hoveredChapter.shortLabel} · {hoveredChapter.title.replace(/^Step \d+:\s*/, '')}
                      </div>
                    )}
                    {chapters.map((ch, idx) => {
                      const fillRatio =
                        idx < chapterIndex ? 1 : idx === chapterIndex ? chapterProgress : 0;
                      const isCurrent = idx === chapterIndex;
                      return (
                        <div
                          key={ch.id}
                          style={{ flexGrow: Math.max(0.6, ch.durationMs / totalDurationMs) }}
                          onMouseEnter={() => setHoveredChapter(ch)}
                          onClick={() => jumpToChapter(idx, true)}
                          className="relative h-1 rounded-full bg-white/25 transition-[height] duration-150 group-hover/bar:h-[6px]"
                        >
                          <div
                            className="h-full w-full origin-left rounded-full bg-[#C65D3B]"
                            style={{ transform: `scaleX(${fillRatio.toFixed(4)})` }}
                          />
                          {isCurrent && (
                            <span
                              style={{ left: `${(fillRatio * 100).toFixed(2)}%` }}
                              className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-[#FAF6F0] shadow-sm transition-transform duration-150 group-hover/bar:scale-100"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Minimal Control Strip */}
                  <div className="flex items-center justify-between gap-2 text-[#FAF6F0]">
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#C65D3B] text-white transition-colors hover:bg-[#AE4B2C]"
                        title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                      >
                        {isPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={chapterIndex === 0}
                        onClick={() => jumpToChapter(chapterIndex - 1, true)}
                        className="rounded-md p-1.5 hover:bg-white/10 disabled:opacity-35"
                        title="Previous"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={chapterIndex >= chapters.length - 1}
                        onClick={() => jumpToChapter(chapterIndex + 1, true)}
                        className="rounded-md p-1.5 hover:bg-white/10 disabled:opacity-35"
                        title="Next"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleReplayScene}
                        className="rounded-md p-1.5 hover:bg-white/10"
                        title="Replay scene"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={onToggleMute}
                        className="rounded-md p-1.5 hover:bg-white/10"
                        title="Mute (M)"
                      >
                        {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>
                      <span className="ml-1 text-[11px] font-medium text-[#E6D7C8] tabular-nums">
                        {fmtClock(currentElapsedMs)} / {fmtClock(totalDurationMs)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSubtitleMode((m) => (m === 'both' ? 'hi' : m === 'hi' ? 'en' : 'both'))
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[10.5px] font-medium hover:bg-white/20"
                      >
                        <Subtitles className="h-3 w-3" />
                        <span>{subtitleMode === 'both' ? 'HI+EN' : subtitleMode.toUpperCase()}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCycleSpeed}
                        className="rounded-md bg-white/10 px-2 py-1 text-[10.5px] font-medium tabular-nums hover:bg-white/20"
                      >
                        {playbackSpeed}x
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoAdvance((a) => !a)}
                        className={`hidden rounded-md px-2 py-1 text-[10.5px] font-medium sm:inline ${
                          autoAdvance
                            ? 'bg-[#264222] text-[#E8F6E3]'
                            : 'bg-white/10 text-[#D0C2B6]'
                        }`}
                      >
                        Auto
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleFullscreen}
                        className="rounded-md p-1.5 hover:bg-white/10"
                        title="Fullscreen (F)"
                      >
                        {isFullscreen ? (
                          <Minimize2 className="h-3.5 w-3.5" />
                        ) : (
                          <Maximize2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* MOBILE COMPANION STRIP (< sm, stacks cleanly with zero overflow!) */}
        {mode === 'active' &&
          !isGenerating &&
          playerMode === 'guided' &&
          (activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
            <section className="mt-3 w-full max-w-[860px] rounded-2xl border border-[#E8E0D6] bg-white p-3.5 sm:hidden">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-[#8A7E75] uppercase">
                  {activeChapter.kind === 'ingredients'
                    ? `Ingredients · ${recipe.ingredients.length}`
                    : `Step ${activeChapter.step?.stepNumber} Ingredients`}
                </p>
                <span className="text-[11px] font-medium text-[#5D5149] tabular-nums">
                  {addedCount}/{recipe.ingredients.length} checked
                </span>
              </div>
              <div className="space-y-1.5">
                {(activeChapter.kind === 'ingredients' ? recipe.ingredients : stepIngredients).map(
                  (ing) => {
                    const applied = appliedAlternatives[ing.id];
                    const calc = applied
                      ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                      : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                    const isCurrent = ing.id === activeIngId;
                    return (
                      <button
                        key={ing.id}
                        type="button"
                        onClick={() => handleFocusIngredient(ing.id, true)}
                        className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          isCurrent
                            ? 'border-[#C65D3B]/60 bg-[#FAF6F0]'
                            : 'border-[#E8E0D6] bg-white'
                        }`}
                      >
                        <RealPhotoPiP
                          imageKey={applied?.imageKey || ing.imageKey}
                          searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                          parentIngredientKey={recipe.heroImageKey}
                          alt={applied ? applied.title : ing.name}
                          awsConfig={awsConfig}
                          className="h-9 w-9 shrink-0 rounded-lg border-[#E8E0D6] shadow-none"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-medium text-[#1F1612]">
                            {applied ? applied.title : ing.name}
                          </p>
                          <p className="text-[11px] font-medium text-[#5D5149] tabular-nums">
                            {calc.metric} · {calc.household}
                          </p>
                        </div>
                        {addedIngs[ing.id] && <Check className="h-4 w-4 text-[#264222]" />}
                      </button>
                    );
                  }
                )}
              </div>
              {focusedIngredient?.alternatives[0] && activeChapter.kind === 'ingredients' && (() => {
                const alt = focusedIngredient.alternatives[0];
                const calc = formatPairedMeasure({ ...alt, name: alt.title }, selectedVessel, scaleFactor);
                return (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#E8E0D6] bg-[#FAF6F0] px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-medium text-[#1F1612]">
                        Swap: {alt.title}
                      </p>
                      <p className="text-[11px] text-[#5D5149] tabular-nums">
                        {calc.metric} · {calc.household}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplySwapWithToast(focusedIngredient.id, alt, true)}
                      className="shrink-0 rounded-full bg-[#264222] px-3 py-1 text-[11px] font-medium text-white"
                    >
                      {appliedAlternatives[focusedIngredient.id]?.id === alt.id ? 'Active' : 'Use Swap'}
                    </button>
                  </div>
                );
              })()}
              {activeChapter.kind === 'step' && (
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      onPauseAudio();
                      setIsCheckPanOpen(true);
                    }}
                    className="flex-1 rounded-lg bg-[#C65D3B] py-1.5 text-[12px] font-medium text-white"
                  >
                    Check My Pan
                  </button>
                  <button
                    type="button"
                    onClick={handleAddTwoMinutes}
                    className="rounded-lg border border-[#E8E0D6] bg-white px-3 py-1.5 text-[12px] font-medium text-[#1F1612]"
                  >
                    +2m
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToChapter(chapterIndex + 1, true)}
                    className="rounded-lg bg-[#264222] px-3 py-1.5 text-[12px] font-medium text-white"
                  >
                    Next →
                  </button>
                </div>
              )}
            </section>
          )}

        {/* IDLE UNIFIED COMMAND BAR + RESTRAINED QUICK-PICK CHIPS */}
        {mode === 'idle' && (
          <div className="mt-4 w-full max-w-[860px]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (dishInput.trim()) void onStartDish(dishInput.trim());
              }}
              className="flex items-center gap-2 rounded-2xl border border-[#E4DBD0] bg-white p-1.5 pl-3.5 transition-shadow focus-within:ring-2 focus-within:ring-[#264222]/20"
            >
              <Search className="h-4 w-4 shrink-0 text-[#8A7E75]" strokeWidth={1.75} />
              <input
                type="text"
                value={dishInput}
                onChange={(e) => setDishInput(e.target.value)}
                placeholder="Cold Coffee, Paneer Tikka, Masala Chai, or any dish..."
                className="min-w-0 flex-1 bg-transparent py-2 text-[14px] text-[#1F1612] placeholder:text-[#8A7E75] focus:outline-none"
              />
              <kbd className="hidden items-center gap-0.5 rounded-md border border-[#E8E0D6] bg-[#FAF6F0] px-1.5 py-0.5 text-[11px] font-medium text-[#8A7E75] sm:inline-flex">
                <CornerDownLeft className="h-3 w-3" />
              </kbd>
              <button
                type="submit"
                disabled={isGenerating || !dishInput.trim()}
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#264222] px-5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#1D331A] disabled:opacity-50"
              >
                {isGenerating ? 'Preparing…' : 'Start'}
              </button>
            </form>

            {/* One neat centered row of minimal quick-pick chips */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              {quickPickDishes.slice(0, 7).map((dish) => {
                const thumb = getVaultPhotoSync(dish.heroImageKey, awsConfig.cloudFrontMediaUrl);
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onMouseEnter={() => setHoveredIdleDishId(dish.id)}
                    onMouseLeave={() => setHoveredIdleDishId(null)}
                    onClick={() => onOpenDish(dish)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E0D6] bg-white py-1 pr-2.5 pl-1 text-[12px] font-medium text-[#1F1612] transition-all hover:-translate-y-[1px] hover:bg-[#F4ECE2]/75"
                  >
                    {thumb?.url && (
                      <img
                        src={thumb.url}
                        alt={dish.name}
                        className="h-[22px] w-[22px] rounded-full object-cover"
                      />
                    )}
                    <span>{dish.name}</span>
                    <span className="text-[11px] text-[#8A7E75] tabular-nums">
                      {getPrepMinutes(dish)}m
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* CLEAN MINIMAL FOOTER (Idle View Only) */}
      {mode === 'idle' && (
        <footer className="pb-4 text-center text-[11.5px] text-[#8A7E75]">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3 w-3" />
            <span>Exact metric + household units · Real photography · Hindi voice</span>
          </span>
        </footer>
      )}

      {/* UNIFORM 400px RIGHT-HAND WHITE `Full List` DRAWER (z-50) */}
      {isDrawerOpen && mode === 'active' && (
        <>
          <div
            onClick={() => setIsDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-[#1F1612]/38 backdrop-blur-[2px]"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Full Ingredients and Chapters"
            className="shadow-stage fixed top-0 right-0 z-50 flex h-full w-full max-w-[400px] flex-col border-l border-[#E8E0D6] bg-white text-[#1F1612]"
          >
            <div className="flex items-start justify-between border-b border-[#E8E0D6] px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.08em] text-[#8A7E75] uppercase">
                  Full List
                </p>
                <h2 className="mt-0.5 text-[16px] font-semibold text-[#1F1612]">
                  {recipe.name}
                </h2>
                <p className="mt-0.5 text-[11.5px] text-[#5D5149] tabular-nums">
                  {addedCount}/{recipe.ingredients.length} checked · {servings} srv · {selectedVessel.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                aria-label="Close full list drawer"
                className="rounded-lg p-1.5 text-[#5D5149] hover:bg-[#F4ECE2] hover:text-[#1F1612]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
              <ul className="divide-y divide-[#E8E0D6]">
                {recipe.ingredients.map((ing) => {
                  const applied = appliedAlternatives[ing.id];
                  const calc = applied
                    ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                    : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                  const alt = ing.alternatives[0];
                  return (
                    <li key={ing.id} className="py-3 first:pt-0">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={Boolean(addedIngs[ing.id])}
                          onChange={() => setAddedIngs((p) => ({ ...p, [ing.id]: !p[ing.id] }))}
                          className="h-4 w-4 rounded accent-[#264222]"
                        />
                        <RealPhotoPiP
                          imageKey={applied?.imageKey || ing.imageKey}
                          searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                          parentIngredientKey={recipe.heroImageKey}
                          alt={applied ? applied.title : ing.name}
                          awsConfig={awsConfig}
                          className="h-9 w-9 shrink-0 rounded-lg border-[#E8E0D6] shadow-none"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-[13px] font-medium ${
                              addedIngs[ing.id] ? 'text-[#8A7E75] line-through' : 'text-[#1F1612]'
                            }`}
                          >
                            {applied ? applied.title : ing.name}
                          </p>
                          <p className="text-[11.5px] font-medium text-[#5D5149] tabular-nums">
                            {calc.metric} · {calc.household}
                          </p>
                        </div>
                      </div>
                      {alt && (
                        <div className="mt-2 flex items-center justify-between gap-2 pl-6 text-[11px]">
                          <span className="truncate text-[#8A7E75]">
                            Alt: <span className="text-[#5D5149]">{alt.title}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleApplySwapWithToast(ing.id, alt, true)}
                            className={`shrink-0 rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                              appliedAlternatives[ing.id]?.id === alt.id
                                ? 'bg-[#264222] text-white'
                                : 'bg-[#F4ECE2] text-[#1F1612] hover:bg-[#E8E0D6]'
                            }`}
                          >
                            {appliedAlternatives[ing.id]?.id === alt.id ? 'Active' : 'Use Swap'}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-[#E8E0D6] pt-4">
                <h3 className="text-[11px] font-semibold tracking-[0.08em] text-[#8A7E75] uppercase">
                  Chapters
                </h3>
                <div className="mt-2 space-y-1">
                  {chapters.map((ch, idx) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        jumpToChapter(idx, true);
                        setIsDrawerOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                        idx === chapterIndex
                          ? 'bg-[#264222] text-white'
                          : 'text-[#1F1612] hover:bg-[#F4ECE2]'
                      }`}
                    >
                      <span className="truncate">{ch.title}</span>
                      <span className="ml-2 text-[11px] opacity-70 tabular-nums">
                        {fmtClock(chapterStartMs[idx] || 0)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-[#E8E0D6] bg-[#FAF6F0] px-5 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyRecipe()}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#264222] px-3 text-[12.5px] font-medium text-white hover:bg-[#1D331A]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy List</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareRecipe()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E8E0D6] bg-white px-3 text-[12.5px] font-medium text-[#1F1612] hover:bg-[#F4ECE2]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E0D6] bg-white text-[#5D5149] hover:bg-[#F4ECE2] hover:text-[#1F1612]"
                  title="Print recipe card"
                >
                  <Printer className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* CHECK MY PAN MODAL (z-50) */}
      {isCheckPanOpen && activeStep && (
        <div className="fixed inset-0 z-50">
          <CheckMyPanOverlay
            step={activeStep}
            nextMeasureText={nextMeasureText}
            awsConfig={awsConfig}
            onVerdictChime={(status) =>
              onPlayChime(status === 'ready' ? 'verdict_ready' : 'verdict_wait')
            }
            onClose={() => setIsCheckPanOpen(false)}
          />
        </div>
      )}

      {/* CRISP BOTTOM-RIGHT CONFIRMATION TOAST */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="shadow-stage fixed right-5 bottom-5 z-[60] inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#1F1612] px-4 py-2 text-[12.5px] font-medium text-[#FAF6F0]"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
