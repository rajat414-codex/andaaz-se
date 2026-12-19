import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Flame,
  Lightbulb,
  List,
  LogOut,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Printer,
  Repeat2,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Subtitles,
  Utensils,
  Volume2,
  VolumeX,
  X,
  Youtube,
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

  const [dishInput, setDishInput] = useState('');
  const [hoveredIdleDishId, setHoveredIdleDishId] = useState<string | null>(null);

  const [chapterIndex, setChapterIndex] = useState(0);
  const [cueIndex, setCueIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [pace, setPace] = useState<PaceMode>('normal');
  const [subtitleMode, setSubtitleMode] = useState<'both' | 'hi' | 'en'>('both');
  const [playerMode, setPlayerMode] = useState<'guided' | 'youtube'>('guided');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCheckPanOpen, setIsCheckPanOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  const [manualIngId, setManualIngId] = useState<string | null>(null);
  const [liveHostState, setLiveHostState] = useState<string>('idle');
  const [addedIngs, setAddedIngs] = useState<Record<string, boolean>>({});
  const [showMicroTip, setShowMicroTip] = useState(false);
  const [actionCycleIdx, setActionCycleIdx] = useState(0);

  const [stepTimerTotal, setStepTimerTotal] = useState(180);
  const [stepTimerLeft, setStepTimerLeft] = useState(180);
  const [stepTimerRunning, setStepTimerRunning] = useState(false);
  const [hoveredChapter, setHoveredChapter] = useState<Chapter | null>(null);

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

  // SINGLE SOURCE OF TRUTH: CueSegment queue for the active scene!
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

  // Reset local UI when toggling idle <-> active or activating a dish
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
      // App.tsx synchronously fires intro-0 inside the click gesture!
      lastDispatchedCueKeyRef.current = `${activationNonce}:${recipe.id}:0:intro-0`;
    }
  }, [activationNonce, mode, recipe.id]);

  // Advance from Scene 0 -> Scene 1 cleanly when synchronous intro-0 cue finishes
  useEffect(() => {
    if (introAdvanceNonce === 0 || introAdvanceNonce === lastIntroNonceRef.current) return;
    lastIntroNonceRef.current = introAdvanceNonce;
    if (mode === 'active' && playerMode === 'guided' && chapterIndex === 0 && autoAdvance) {
      setManualIngId(null);
      setCueIndex(0);
      setChapterIndex(1);
    }
  }, [autoAdvance, chapterIndex, introAdvanceNonce, mode, playerMode]);

  // Step timer reset on step switch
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
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, onPlayChime, stepTimerRunning]);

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

  // Advance cue playback when chapterIndex or cueIndex updates (guarded against StrictMode double-cancel!)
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
    if (playerMode === 'youtube') {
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

  const showToast = useCallback((msg: string) => {
    setCopiedNotice(msg);
    window.setTimeout(() => setCopiedNotice(null), 2200);
  }, []);

  const handleCopyRecipe = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(buildExportText());
      showToast('Copied List!');
    } catch {
      showToast('Clipboard blocked');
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

  // Chapter progress synced directly to active cueIndex + real cue audioProgress!
  const cueProg = Math.max(0, Math.min(1, audioProgress));
  const chapterProgress =
    cueQueue.length > 0 ? Math.min(1, (safeCueIndex + cueProg) / cueQueue.length) : cueProg;
  const currentElapsedMs =
    (chapterStartMs[chapterIndex] || 0) + chapterProgress * activeChapter.durationMs;

  // Highlighted ingredient locked atomically to activeCue.activeIngredientId!
  const activeIngId =
    manualIngId ||
    activeCue?.activeIngredientId ||
    recipe.ingredients[0]?.id ||
    '';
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

  // Subtitles locked atomically to activeCue!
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
  const ringCircumference = 2 * Math.PI * 11;

  const sourceBadge =
    recipe.sourceType === 'smart_local'
      ? 'Smart Local'
      : recipe.sourceType === 'themealdb'
      ? 'TheMealDB Live'
      : recipe.sourceType === 'aws_lambda'
      ? 'AWS Live'
      : 'Verified Seed';

  const voiceStatusDot =
    voiceStatus === 'Speaking'
      ? 'bg-[#78D06B]'
      : voiceStatus === 'Blocked' || voiceStatus === 'Error'
      ? 'bg-[#FF6B4A]'
      : voiceStatus === 'Paused'
      ? 'bg-[#E3A02E]'
      : 'bg-[#D5C8BC]';

  const ytQuery = encodeURIComponent(`${recipe.name} recipe hindi`);
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${ytQuery}`;
  const ytEmbedUrl = `https://www.youtube-nocookie.com/embed?listType=search&list=${ytQuery}&rel=0`;

  const appliedSwapsList = Object.entries(appliedAlternatives);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#201612]">
      {/* TOP BAR ABOVE PLAYER */}
      <header className="sticky top-0 z-30 border-b border-[#E6DDD2] bg-[#FAF6F0]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark showHindi={mode === 'idle'} onClick={onExit} />
            {mode === 'active' && (
              <>
                <div className="hidden h-5 w-px bg-[#E6DDD2] sm:block" />
                <h1 className="font-editorial truncate text-[16px] font-semibold text-[#201612] sm:text-[18px]">
                  {recipe.name}
                </h1>
                <span className="hidden shrink-0 rounded-full bg-[#F4ECE2] px-2 py-0.5 text-[10px] font-semibold text-[#6F5E52] lg:inline">
                  {sourceBadge}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {mode === 'active' ? (
              <>
                <MeraBartanBar
                  selectedVessel={selectedVessel}
                  servings={servings}
                  baseServings={recipe.baseServings}
                  awsConfig={awsConfig}
                  variant="light"
                  onSelectVessel={onSelectVessel}
                  onChangeServings={onChangeServings}
                />

                <div className="hidden items-center rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] p-0.5 xl:inline-flex">
                  {(['relaxed', 'normal', 'quick'] as PaceMode[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPace(p)}
                      className={`rounded-lg px-2 py-1 text-[10.5px] font-semibold capitalize ${
                        pace === p ? 'bg-[#264222] text-white' : 'text-[#5F534C] hover:text-[#201612]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    onPauseAudio();
                    setIsCheckPanOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C65D3B] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#AE4B2C] sm:px-3"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Check My Pan</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsDrawerOpen((o) => !o)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold sm:px-3 ${
                    isDrawerOpen
                      ? 'border-[#264222] bg-[#264222] text-white'
                      : 'border-[#E6DDD2] bg-[#FDFBF8] text-[#201612] hover:border-[#C65D3B]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Full List</span>
                </button>
              </>
            ) : (
              <span className="hidden text-[12px] font-medium text-[#6B5A4E] sm:inline">
                Exact ml/g + Ghar Ka Naap · 100% Real Photos
              </span>
            )}

            <button
              type="button"
              onClick={onOpenAudioModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-2.5 py-1.5 text-[11px] font-semibold text-[#201612] hover:border-[#C65D3B] sm:px-3"
              title={`${voiceEngine} · ${voiceStatus} · ${activeVoiceName}`}
            >
              <span className={`h-2 w-2 rounded-full ${voiceStatusDot}`} />
              <Mic className="h-3.5 w-3.5 text-[#C65D3B]" />
              <span className="hidden sm:inline">Audio &amp; AWS</span>
            </button>

            {mode === 'active' && (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-2.5 py-1.5 text-[11px] font-semibold text-[#201612] hover:border-[#C65D3B]"
                title="Exit to dish picker"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* SINGLE-SCREEN 16:9 VIDEO PLAYER STAGE */}
      <main className="flex flex-1 flex-col items-center justify-center px-3 py-3 sm:px-6 sm:py-4">
        <div
          ref={playerWrapperRef}
          className={`relative w-full overflow-hidden rounded-2xl border border-[#2A1B15]/80 bg-[#2A1B15] shadow-[0_24px_60px_-20px_rgba(42,27,21,0.56)] ${
            mode === 'active'
              ? 'max-w-[min(1280px,calc((100vh-92px)*16/9))]'
              : 'max-w-[min(820px,calc((100vh-225px)*16/9))] min-w-[300px]'
          }`}
        >
          <div className="relative aspect-video w-full overflow-hidden bg-[#2A1B15]">
            {/* ===================== IDLE POSTER (No Autoplay) ===================== */}
            {mode === 'idle' ? (
              <div className="relative h-full w-full overflow-hidden">
                <img
                  src={idleHeroPhoto}
                  alt={idleDish.name}
                  className="animate-ken-burns absolute inset-0 z-0 h-full w-full object-cover opacity-86"
                />
                <div className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,rgba(24,14,9,0.28)_0%,rgba(20,11,7,0.84)_100%)]" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-20 bg-gradient-to-t from-[#160D09]/95 to-transparent" />

                <div className="relative z-20 flex h-full flex-col items-center justify-center px-6 pb-8 text-center">
                  <p className="text-[10.5px] font-bold tracking-[0.2em] text-[#E3A02E] uppercase">
                    No More Guesswork · Exact Metric + Household Units
                  </p>
                  <h1 className="font-editorial mt-2 text-[28px] leading-tight font-semibold text-[#FAF6F0] drop-shadow-[0_4px_16px_rgba(0,0,0,0.65)] sm:text-[44px]">
                    Aaj kya banane ka mann hai?
                  </h1>

                  <button
                    type="button"
                    onClick={() => onOpenDish(idleDish)}
                    aria-label={`Play ${idleDish.name} tutorial`}
                    className="mt-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#C65D3B] text-white shadow-[0_14px_34px_rgba(0,0,0,0.52)] ring-4 ring-[#FAF6F0]/24 transition-transform hover:scale-105 hover:bg-[#AE4B2C]"
                  >
                    <Play className="h-7 w-7 translate-x-[2px] fill-current" />
                  </button>

                  <p className="mt-3 text-[12px] font-medium text-[#F5DFC6]">
                    Preview: <strong className="text-[#FFF8EE]">{idleDish.name}</strong> ·{' '}
                    <span className="tabular-nums">{getPrepMinutes(idleDish)} mins</span> · Real photos + Hindi voice
                  </p>
                </div>

                {/* Idle Chrome */}
                <div className="absolute inset-x-0 bottom-0 z-30 px-4 pb-2.5">
                  <div className="mb-2 h-1 w-full rounded-full bg-white/25" />
                  <div className="flex items-center justify-between text-[11px] text-[#EADFD5]/90">
                    <div className="flex items-center gap-3">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <Volume2 className="h-3.5 w-3.5 opacity-80" />
                      <span className="tabular-nums">00:00 / Ready</span>
                    </div>
                    <span className="text-[10.5px] text-[#D8C7B7]">
                      Type any dish below to begin
                    </span>
                  </div>
                </div>
              </div>
            ) : playerMode === 'youtube' ? (
              /* ===================== EMBEDDED REAL YOUTUBE REFERENCE ===================== */
              <div className="relative z-10 h-full w-full bg-[#120C09]">
                <iframe
                  title={`${recipe.name} YouTube Reference`}
                  src={ytEmbedUrl}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
                <div className="absolute top-3 right-3 z-30 flex items-center gap-2">
                  <a
                    href={ytSearchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2A1B15]/90 px-3 py-1.5 text-[11.5px] font-semibold text-[#FAF6F0] backdrop-blur-sm hover:bg-[#C65D3B]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open YouTube</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerMode('guided');
                      setIsPlaying(true);
                      lastDispatchedCueKeyRef.current = '';
                      playCueNow(chapterIndex, safeCueIndex, cueQueue);
                    }}
                    className="rounded-full bg-[#264222] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1C3119]"
                  >
                    Back to Guided
                  </button>
                </div>
              </div>
            ) : (
              /* ===================== ACTIVE 16:9 STAGE (EXPLICIT Z-INDEX LAYERS) ===================== */
              <>
                {/* LAYER 0: Background photo / warm dish-matched studio backdrop */}
                <div className="absolute inset-0 z-0" style={{ background: studioTheme.bg }}>
                  {activeChapter.kind !== 'ingredients' && (
                    <img
                      src={stagePhotoUrl}
                      alt={activeChapter.title}
                      className={`h-full w-full object-cover transition-opacity duration-300 ${
                        activeChapter.kind === 'step' ? 'opacity-50' : 'opacity-88'
                      } ${isPlaying ? 'animate-ken-burns' : 'animate-ken-burns-paused'}`}
                    />
                  )}
                </div>

                {/* LAYER 1: Decorative grain, lighting, edge scrims & steam (ALL pointer-events-none!) */}
                <div className="pointer-events-none absolute inset-0 z-[1]">
                  {activeChapter.kind === 'step' && (
                    <div className="absolute inset-0 opacity-60" style={{ background: studioTheme.bg }} />
                  )}
                  <div className="bg-film-grain absolute inset-0" />
                  <div className="absolute inset-y-0 left-0 w-[34%] bg-gradient-to-r from-[#140B07]/90 via-[#140B07]/58 to-transparent" />
                  <div className="absolute inset-y-0 right-0 w-[34%] bg-gradient-to-l from-[#140B07]/90 via-[#140B07]/58 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-[#120A07]/96 via-[#120A07]/62 to-transparent" />
                  {activeChapter.kind === 'step' && (
                    <div className="absolute inset-x-0 bottom-[26%] flex justify-center gap-10 overflow-hidden">
                      {[0, 1.5, 3.0].map((delaySec) => (
                        <div
                          key={delaySec}
                          style={{ animationDelay: `${delaySec}s` }}
                          className="animate-steam h-24 w-14 rounded-full bg-[#FAF6F0]/14 blur-2xl"
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* LAYER 10: Center host stage (pointer-events-none!) */}
                {(activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
                  <div className="pointer-events-none absolute top-[48px] right-[29%] bottom-[84px] left-[29%] z-10 hidden sm:flex">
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

                {/* LAYER 20: LEFT-LANE INGREDIENT LIST & RIGHT-LANE SUBSTITUTES / CHECKPOINT */}
                {activeChapter.kind === 'intro' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <p className="text-[11px] font-bold tracking-[0.22em] text-[#E3A02E] uppercase">
                      ANDAAZ SE · EXACT + GHAR KA NAAP
                    </p>
                    <h2 className="font-editorial mt-2 text-[30px] leading-tight font-semibold text-[#FAF6F0] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] sm:text-[52px]">
                      {recipe.name}
                    </h2>
                    <p className="font-hindi mt-1 text-[16px] text-[#F6E6D4] sm:text-[20px]">
                      {recipe.hindiName}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[12px] font-semibold text-[#FAF6F0] tabular-nums">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1B120D]/76 px-3 py-1 ring-1 ring-white/15">
                        <Clock className="h-3.5 w-3.5 text-[#E3A02E]" />
                        {getPrepMinutes(recipe)} mins
                      </span>
                      <span className="rounded-full bg-[#1B120D]/76 px-3 py-1 ring-1 ring-white/15">
                        {servings} servings · {selectedVessel.name}
                      </span>
                      <span className="rounded-full bg-[#1B120D]/76 px-3 py-1 ring-1 ring-white/15">
                        {recipe.ingredients.length} items · {recipe.steps.length} steps
                      </span>
                    </div>
                  </div>
                )}

                {activeChapter.kind === 'ingredients' && (
                  <>
                    {/* Left Lane: ALL ingredients guaranteed visible, scrollable internally */}
                    <div className="absolute top-[52px] bottom-[96px] left-[2%] z-20 hidden w-[27%] flex-col min-h-0 sm:flex">
                      <p className="mb-1 shrink-0 text-[10px] font-bold tracking-[0.15em] text-[#E3A02E] uppercase drop-shadow">
                        Ingredients ({recipe.ingredients.length}) · {servings} Srv
                      </p>
                      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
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
                              style={{ opacity: isCurrent ? 1 : 0.78 }}
                              className="transition-opacity duration-200"
                            >
                              <button
                                type="button"
                                onClick={() => handleFocusIngredient(ing.id, true)}
                                className={`flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left ${
                                  isCurrent ? 'bg-[#E3A02E]/18 ring-1 ring-[#E3A02E]/50' : 'hover:bg-white/8'
                                }`}
                              >
                                <span
                                  className={`h-6 w-[2.5px] shrink-0 rounded-full ${
                                    isCurrent ? 'bg-[#E3A02E]' : isAdded ? 'bg-[#78A66E]' : 'bg-white/25'
                                  }`}
                                />
                                <RealPhotoPiP
                                  imageKey={applied?.imageKey || ing.imageKey}
                                  searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                  parentIngredientKey={recipe.heroImageKey}
                                  alt={applied ? applied.title : ing.name}
                                  awsConfig={awsConfig}
                                  className="h-8 w-8 shrink-0 rounded-lg border-white/30"
                                />
                                <div className="min-w-0 flex-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.92)]">
                                  <p
                                    className={`truncate text-[11.5px] leading-tight lg:text-[12.5px] ${
                                      isAdded
                                        ? 'text-[#BFE2B7] line-through'
                                        : isCurrent
                                        ? 'font-bold text-[#FFF8EE]'
                                        : 'font-semibold text-[#FAF6F0]'
                                    }`}
                                  >
                                    {applied ? applied.title : ing.name}
                                  </p>
                                  <p className="truncate text-[10px] font-semibold text-[#F5C56B] tabular-nums lg:text-[10.5px]">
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

                    {/* Right Lane: Active Substitute synced to activeIngredientId */}
                    <div className="absolute top-[52px] right-[2%] bottom-[96px] z-20 hidden w-[27%] flex-col justify-center min-h-0 overflow-y-auto text-right sm:flex">
                      {focusedIngredient && focusedIngredient.alternatives[0] && (
                        <div className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                          <p className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold tracking-[0.15em] text-[#F1A384] uppercase">
                            <Repeat2 className="h-3 w-3" />
                            <span>Missing {focusedIngredient.name.split('(')[0].trim()}?</span>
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
                                <div className="flex items-center justify-end gap-2">
                                  <div className="min-w-0">
                                    <p className="font-editorial text-[16px] leading-snug font-semibold text-[#FFF8EE] lg:text-[18px]">
                                      → {alt.title}
                                    </p>
                                    <p className="text-[11px] font-semibold text-[#E3A02E] tabular-nums">
                                      {altCalc.metric} · {altCalc.household}
                                    </p>
                                  </div>
                                  <RealPhotoPiP
                                    imageKey={alt.imageKey || focusedIngredient.imageKey}
                                    searchQuery={alt.imageSearchQuery}
                                    parentIngredientKey={focusedIngredient.imageKey}
                                    alt={alt.title}
                                    awsConfig={awsConfig}
                                    className="h-10 w-10 shrink-0 rounded-xl border-[#E3A02E]/60"
                                  />
                                </div>
                                <p className="mt-1.5 text-[11px] leading-relaxed text-[#FAF6F0]/92">
                                  {alt.stepAdaptation}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => onApplyAlternative(focusedIngredient.id, alt, true)}
                                  className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-semibold ${
                                    isApplied
                                      ? 'bg-[#264222] text-white ring-1 ring-[#78A66E]'
                                      : 'bg-[#C65D3B] text-white hover:bg-[#AE4B2C]'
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

                {activeChapter.kind === 'step' && activeChapter.step && activeCoaching && (
                  <>
                    {/* Left Lane: Step Ingredients */}
                    <div className="absolute top-[52px] bottom-[96px] left-[2%] z-20 hidden w-[27%] flex-col min-h-0 sm:flex">
                      <p className="mb-1.5 shrink-0 text-[10px] font-bold tracking-[0.15em] text-[#E3A02E] uppercase drop-shadow">
                        {activeChapter.step.title}
                      </p>
                      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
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
                                className="flex w-full items-center gap-2 rounded-lg bg-[#1A100B]/40 px-1.5 py-1 text-left hover:bg-[#1A100B]/65"
                              >
                                <RealPhotoPiP
                                  imageKey={applied?.imageKey || ing.imageKey}
                                  searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                  parentIngredientKey={recipe.heroImageKey}
                                  alt={applied ? applied.title : ing.name}
                                  awsConfig={awsConfig}
                                  className="h-9 w-9 shrink-0 rounded-lg border-white/35"
                                />
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`truncate text-[11.5px] font-bold ${
                                      isAdded ? 'text-[#BFE2B7] line-through' : 'text-[#FFF8EE]'
                                    }`}
                                  >
                                    {applied ? applied.title : ing.name}
                                  </p>
                                  <p className="truncate text-[10.5px] font-semibold text-[#E3A02E] tabular-nums">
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
                        className="mt-2 inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-[#1C120D]/82 px-2.5 py-1 text-[10px] font-semibold text-[#F5DFC6] ring-1 ring-white/15 hover:bg-[#2A1B15]"
                      >
                        <Lightbulb className="h-3 w-3 text-[#E3A02E]" />
                        <span className="truncate">{activeCoaching.microTipQuestion}</span>
                      </button>
                      {showMicroTip && (
                        <p className="mt-1 shrink-0 rounded-xl bg-[#1C120D]/90 px-2.5 py-1.5 text-[10.5px] leading-snug text-[#FAF6F0] ring-1 ring-[#E3A02E]/35">
                          {activeCoaching.microTipAnswer}
                        </p>
                      )}
                    </div>

                    {/* Right Lane: Visual Checkpoint + Check My Pan */}
                    <div className="absolute top-[52px] right-[2%] bottom-[96px] z-20 hidden w-[27%] flex-col items-end justify-center min-h-0 overflow-y-auto text-right sm:flex">
                      <p className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.15em] text-[#F1A384] uppercase drop-shadow">
                        <Eye className="h-3 w-3" />
                        <span>Visual Checkpoint</span>
                      </p>
                      <RealPhotoPiP
                        imageKey={activeChapter.step.imageKey}
                        searchQuery={activeChapter.step.imageSearchQuery}
                        parentIngredientKey={activeChapter.step.parentIngredientKey || recipe.heroImageKey}
                        alt={activeChapter.step.title}
                        awsConfig={awsConfig}
                        className="mt-1.5 aspect-[16/10] w-full max-w-[240px] rounded-xl border-white/35 shadow-xl"
                        showAttribution={true}
                      />
                      <p className="mt-1.5 max-w-[250px] text-[11.5px] font-semibold text-[#FFF8EE] drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]">
                        {activeCoaching.checkpointPrompt}
                      </p>
                      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onPlayChime('step_done');
                            jumpToChapter(chapterIndex + 1, true);
                          }}
                          className="rounded-full bg-[#264222] px-3 py-1 text-[10.5px] font-semibold text-white ring-1 ring-[#78A66E]/50 hover:bg-[#1C3119]"
                        >
                          Yes, Next →
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStepTimerTotal((t) => t + 120);
                            setStepTimerLeft((l) => l + 120);
                            setStepTimerRunning(true);
                          }}
                          className="rounded-full bg-[#1C120D]/84 px-2.5 py-1 text-[10.5px] font-semibold text-[#F5DFC6] ring-1 ring-white/20 hover:bg-[#2A1B15]"
                        >
                          Wait (+2m)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            onPauseAudio();
                            setIsCheckPanOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#C65D3B] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#AE4B2C]"
                        >
                          <Camera className="h-3 w-3" />
                          <span>Check Pan</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {activeChapter.kind === 'serve' && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#264222]/92 px-3.5 py-1 text-[11px] font-semibold text-[#E8F6E3]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Cooking Complete</span>
                    </span>
                    <h2 className="font-editorial mt-2.5 text-[30px] leading-tight font-semibold text-[#FFF8EE] drop-shadow-[0_4px_18px_rgba(0,0,0,0.68)] sm:text-[46px]">
                      Garma-garam taiyaar!
                    </h2>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11.5px] font-semibold text-[#F5DFC6] tabular-nums">
                      <span className="rounded-full bg-[#1B120D]/76 px-3 py-1">
                        {recipe.ingredients.length} exact ingredients
                      </span>
                      <span className="rounded-full bg-[#1B120D]/76 px-3 py-1">
                        {getPrepMinutes(recipe)} mins · {servings} servings
                      </span>
                      <span className="rounded-full bg-[#1B120D]/76 px-3 py-1">
                        {appliedSwapsList.length} smart swap{appliedSwapsList.length === 1 ? '' : 's'} used
                      </span>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => jumpToChapter(0, true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#C65D3B] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#AE4B2C]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Replay</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyRecipe()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#264222] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1C3119]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{copiedNotice || 'Copy Exact List'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onExit}
                        className="rounded-full bg-[#FDFBF8] px-4 py-2 text-[12.5px] font-semibold text-[#201612] hover:bg-[#F4ECE2]"
                      >
                        Cook Another Dish
                      </button>
                    </div>
                  </div>
                )}

                {/* LAYER 30: TOP PLAYER HUD */}
                <div className="pointer-events-auto absolute inset-x-3 top-2 z-30 flex flex-wrap items-center justify-between gap-2 sm:inset-x-4 sm:top-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1C120D]/84 px-2.5 py-1 text-[10.5px] font-semibold text-[#FAF6F0] ring-1 ring-white/15 tabular-nums">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
                      {activeChapter.kind === 'intro' && 'Intro'}
                      {activeChapter.kind === 'ingredients' && 'Scene 1 · Ingredients & Swaps'}
                      {activeChapter.kind === 'step' && activeChapter.step &&
                        `Step ${activeChapter.step.stepNumber} / ${recipe.steps.length}`}
                      {activeChapter.kind === 'serve' && 'Complete'}
                    </span>

                    {activeChapter.kind === 'step' && activeCoaching && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1C120D]/84 px-2.5 py-1 text-[10.5px] font-semibold text-[#F5DFC6] ring-1 ring-white/15">
                        <span className="inline-flex items-end gap-[1px]">
                          {[0, 1, 2].map((idx) => {
                            const lit =
                              activeCoaching.heatLevel === 'high' ||
                              (activeCoaching.heatLevel === 'medium' && idx < 2) ||
                              idx === 0;
                            return (
                              <Flame
                                key={idx}
                                className={`h-3 w-3 ${lit ? 'animate-flame text-[#E3A02E]' : 'text-white/20'}`}
                              />
                            );
                          })}
                        </span>
                        <span className="hidden sm:inline">{activeCoaching.heatLabel}</span>
                      </span>
                    )}

                    {(activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#264222]/90 px-2.5 py-1 text-[10.5px] font-semibold text-[#E8F6E3] ring-1 ring-white/15 tabular-nums">
                        <Check className="h-3 w-3" />
                        <span>{addedCount}/{recipe.ingredients.length}</span>
                      </span>
                    )}

                    {activeChapter.kind === 'step' && (
                      <button
                        type="button"
                        onClick={() => setStepTimerRunning((r) => !r)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1C120D]/84 py-0.5 pr-2.5 pl-1 text-[11px] font-semibold text-[#FAF6F0] ring-1 ring-white/15 hover:bg-[#2A1B15]"
                        title="Start/Pause step timer"
                      >
                        <svg className="h-5 w-5 -rotate-90" viewBox="0 0 28 28">
                          <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2.5" />
                          <circle
                            cx="14"
                            cy="14"
                            r="11"
                            fill="none"
                            stroke="#E3A02E"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringCircumference * (1 - timerRingPct)}
                          />
                        </svg>
                        <span className="tabular-nums">{fmtClock(stepTimerLeft * 1000)}</span>
                      </button>
                    )}
                  </div>

                  {/* Guided / YouTube Mode Switcher */}
                  <div className="inline-flex items-center rounded-full bg-[#1C120D]/84 p-0.5 ring-1 ring-white/15">
                    <button
                      type="button"
                      onClick={() => setPlayerMode('guided')}
                      className="rounded-full bg-[#C65D3B] px-2.5 py-1 text-[10.5px] font-semibold text-white"
                    >
                      Guided
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPauseAudio();
                        setIsPlaying(false);
                        setPlayerMode('youtube');
                      }}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[#EADFD5] hover:text-white"
                    >
                      <Youtube className="h-3 w-3 text-[#FF6B4A]" />
                      <span className="hidden sm:inline">YouTube Ref</span>
                    </button>
                  </div>
                </div>

                {/* OPTIONAL SYNC MONITOR HUD */}
                {showSyncMonitor && (
                  <div className="pointer-events-none absolute top-11 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#E3A02E]/45 bg-[#120C08]/92 px-3 py-1 text-[10px] font-semibold text-[#FAF6F0] tabular-nums">
                    <span className="text-[#E3A02E]">{clockMs}ms</span>
                    <span>cue: <strong>{activeCue?.id || '-'}</strong></span>
                    <span>host: <strong>{liveHostState}</strong></span>
                    <span>voice: <strong>{voiceStatus}</strong></span>
                    <span className="hidden sm:inline">{voiceEngine}</span>
                  </div>
                )}

                {/* Action Cue Pill during steps */}
                {activeChapter.kind === 'step' && activeActionCue && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-[92px] z-20 hidden justify-center sm:flex">
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#E3A02E]/40 bg-[#1B120D]/86 px-3 py-0.5 text-[10.5px] font-semibold text-[#F8E2B3] tabular-nums">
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

                {/* LAYER 30: BOTTOM SUBTITLES + CHAPTERED SCRUBBER + CONTROLS */}
                <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex flex-col px-3 pt-1.5 pb-2 sm:px-4 sm:pb-2.5">
                  <div className="mb-1.5 flex flex-wrap items-center justify-center gap-2 text-center">
                    <div className="inline-flex max-w-[94%] flex-col items-center rounded-lg bg-[#120C08]/86 px-3 py-1">
                      <div className="flex items-center gap-2">
                        <div className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                          {[0.45, 0.8, 1, 0.7, 0.4].map((m, idx) => (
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
                          <p className="font-hindi line-clamp-1 text-[11px] font-medium text-[#FFF8EE] sm:text-[13px]">
                            {subtitleHi}
                          </p>
                        )}
                      </div>
                      {(subtitleMode === 'both' || subtitleMode === 'en') && (
                        <p className="line-clamp-1 text-[10px] text-[#E6D7C8] sm:text-[11px]">
                          {subtitleEn}
                        </p>
                      )}
                    </div>
                    {audioBlocked && (
                      <button
                        type="button"
                        onClick={handleReplayScene}
                        className="inline-flex items-center gap-1 rounded-full bg-[#C65D3B] px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Tap for Hindi Voice</span>
                      </button>
                    )}
                  </div>

                  {/* Clickable Chaptered Scrubber */}
                  <div
                    className="relative mb-2 flex h-3 cursor-pointer items-center gap-[3px]"
                    onMouseLeave={() => setHoveredChapter(null)}
                  >
                    {hoveredChapter && (
                      <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded bg-[#1A120E]/95 px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-[#FAF6F0] ring-1 ring-white/15">
                        {hoveredChapter.shortLabel} · {hoveredChapter.title.replace(/^Step \d+:\s*/, '')}
                      </div>
                    )}
                    {chapters.map((ch, idx) => {
                      const fillRatio =
                        idx < chapterIndex ? 1 : idx === chapterIndex ? chapterProgress : 0;
                      return (
                        <div
                          key={ch.id}
                          style={{ flexGrow: Math.max(0.6, ch.durationMs / totalDurationMs) }}
                          onMouseEnter={() => setHoveredChapter(ch)}
                          onClick={() => jumpToChapter(idx, true)}
                          className="relative h-1.5 overflow-hidden rounded-full bg-white/25 hover:h-2"
                        >
                          <div
                            className="h-full w-full origin-left rounded-full bg-[#C65D3B]"
                            style={{ transform: `scaleX(${fillRatio.toFixed(4)})` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Control Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#FAF6F0]">
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#C65D3B] text-white hover:bg-[#AE4B2C]"
                        title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                      >
                        {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 translate-x-[1px] fill-current" />}
                      </button>
                      <button type="button" disabled={chapterIndex === 0} onClick={() => jumpToChapter(chapterIndex - 1, true)} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-35" title="Previous">
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button type="button" disabled={chapterIndex >= chapters.length - 1} onClick={() => jumpToChapter(chapterIndex + 1, true)} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-35" title="Next">
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={handleReplayScene} className="rounded-lg p-1.5 hover:bg-white/10" title="Replay Scene">
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={onToggleMute} className="rounded-lg p-1.5 hover:bg-white/10" title="Mute (M)">
                        {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>
                      <span className="ml-1 text-[11px] font-medium text-[#EADFD5] tabular-nums">
                        {fmtClock(currentElapsedMs)} / {fmtClock(totalDurationMs)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5">
                      {/* Subtle Live Voice Diagnostics Badge */}
                      <button
                        type="button"
                        onClick={onOpenAudioModal}
                        className="hidden items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold text-[#F5DFC6] hover:bg-white/20 lg:inline-flex"
                        title={`${voiceTierLabel} · ${activeVoiceName}${voiceError ? ` (${voiceError})` : ''}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${voiceStatusDot}`} />
                        <span>{voiceEngine}</span>
                        <span className="opacity-70">· {voiceStatus}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubtitleMode((m) => (m === 'both' ? 'hi' : m === 'hi' ? 'en' : 'both'))}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-semibold hover:bg-white/20"
                      >
                        <Subtitles className="h-3 w-3" />
                        <span>{subtitleMode === 'both' ? 'HI+EN' : subtitleMode.toUpperCase()}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCycleSpeed}
                        className="rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-semibold tabular-nums hover:bg-white/20"
                      >
                        {playbackSpeed}x
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoAdvance((a) => !a)}
                        className={`hidden rounded-lg px-2 py-1 text-[10.5px] font-semibold sm:inline ${
                          autoAdvance ? 'bg-[#264222] text-[#E8F6E3]' : 'bg-white/10 text-[#C8B9AB]'
                        }`}
                      >
                        Auto {autoAdvance ? 'ON' : 'OFF'}
                      </button>
                      <button type="button" onClick={handleToggleFullscreen} className="rounded-lg p-1.5 hover:bg-white/10" title="Fullscreen (F)">
                        {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* MOBILE / NARROW VIEWPORT COMPANION STRIP (< sm) — ALWAYS VISIBLE! */}
        {mode === 'active' && playerMode === 'guided' && (activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
          <section className="mt-3 w-full max-w-[820px] rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-3.5 shadow-heirloom sm:hidden">
            <p className="mb-2 text-[10px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
              {activeChapter.kind === 'ingredients'
                ? `Ingredients (${recipe.ingredients.length}) · Tap to Check`
                : `Step ${activeChapter.step?.stepNumber}: Ingredients & Check`}
            </p>
            <div className="space-y-1.5">
              {(activeChapter.kind === 'ingredients' ? recipe.ingredients : stepIngredients).map((ing) => {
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
                    className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left ${
                      isCurrent ? 'border-[#C65D3B] bg-[#F8EBE4]' : 'border-[#E6DDD2] bg-[#FAF6F0]'
                    }`}
                  >
                    <RealPhotoPiP
                      imageKey={applied?.imageKey || ing.imageKey}
                      searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                      parentIngredientKey={recipe.heroImageKey}
                      alt={applied ? applied.title : ing.name}
                      awsConfig={awsConfig}
                      className="h-8 w-8 shrink-0 rounded-lg border-[#E6DDD2]"
                    />
                    <div className="min-w-0 flex-1 text-[11.5px] leading-tight">
                      <p className="truncate font-semibold text-[#201612]">{applied ? applied.title : ing.name}</p>
                      <p className="font-semibold text-[#264222] tabular-nums">{calc.metric} · {calc.household}</p>
                    </div>
                    {addedIngs[ing.id] && <Check className="h-4 w-4 text-[#264222]" />}
                  </button>
                );
              })}
            </div>
            {focusedIngredient?.alternatives[0] && activeChapter.kind === 'ingredients' && (() => {
              const alt = focusedIngredient.alternatives[0];
              const calc = formatPairedMeasure({ ...alt, name: alt.title }, selectedVessel, scaleFactor);
              return (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#DFB6A5] bg-[#F8EBE4]/65 px-3 py-2 text-[11.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#201612]">No {focusedIngredient.name.split('(')[0].trim()}? → {alt.title}</p>
                    <p className="text-[#6B5A4E] tabular-nums">{calc.metric} · {calc.household}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyAlternative(focusedIngredient.id, alt, true)}
                    className="shrink-0 rounded-full bg-[#C65D3B] px-3 py-1 text-[11px] font-semibold text-white"
                  >
                    {appliedAlternatives[focusedIngredient.id]?.id === alt.id ? 'Active' : 'Use Swap'}
                  </button>
                </div>
              );
            })()}
          </section>
        )}

        {/* IDLE COMMAND BAR & QUICK-PICK CHIPS */}
        {mode === 'idle' && (
          <div className="mt-4 w-full max-w-[820px]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (dishInput.trim()) void onStartDish(dishInput.trim());
              }}
              className="flex flex-col gap-2 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-2 shadow-heirloom sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2.5 px-2.5">
                <Search className="h-4 w-4 shrink-0 text-[#8A7A6F]" />
                <input
                  type="text"
                  value={dishInput}
                  onChange={(e) => setDishInput(e.target.value)}
                  placeholder="Type any dish: Cold Coffee, Khichdi, Gajar ka Halwa, mixed fried potato and onion..."
                  className="w-full bg-transparent py-2 text-[14px] text-[#201612] placeholder:text-[#96867B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isGenerating || !dishInput.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#264222] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#1C3119] disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>{isGenerating ? 'Preparing...' : 'Start / Generate'}</span>
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              {quickPickDishes.map((dish) => {
                const thumb = getVaultPhotoSync(dish.heroImageKey, awsConfig.cloudFrontMediaUrl);
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onMouseEnter={() => setHoveredIdleDishId(dish.id)}
                    onMouseLeave={() => setHoveredIdleDishId(null)}
                    onClick={() => onOpenDish(dish)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DDD2] bg-[#FDFBF8] py-1 pr-2.5 pl-1 text-[11.5px] font-semibold text-[#201612] shadow-xs hover:border-[#C65D3B] hover:bg-[#F8EBE4]/60"
                  >
                    {thumb?.url && (
                      <img src={thumb.url} alt={dish.name} className="h-5 w-5 rounded-full object-cover ring-1 ring-[#E6DDD2]" />
                    )}
                    <span>{dish.name}</span>
                    <span className="rounded-full bg-[#F4ECE2] px-1.5 py-0.5 text-[10px] font-bold text-[#C65D3B] tabular-nums">
                      {getPrepMinutes(dish)}m
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* LAYER 50: SLIDE-OVER FULL LIST DRAWER */}
      {isDrawerOpen && mode === 'active' && (
        <>
          <div
            onClick={() => setIsDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-[#201612]/42 backdrop-blur-[1px]"
          />
          <aside className="fixed top-0 right-0 z-50 flex h-full w-full max-w-[390px] flex-col border-l border-[#E6DDD2] bg-[#FAF6F0] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E6DDD2] px-5 py-4">
              <div>
                <h2 className="font-editorial text-[20px] font-semibold text-[#201612]">
                  Full Ingredients &amp; Chapters
                </h2>
                <p className="text-[11.5px] text-[#6B5A4E] tabular-nums">
                  {addedCount}/{recipe.ingredients.length} added · {servings} srv · {selectedVessel.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="rounded-lg p-1.5 text-[#5F534C] hover:bg-[#F4ECE2]"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <ul className="space-y-2">
                {recipe.ingredients.map((ing) => {
                  const applied = appliedAlternatives[ing.id];
                  const calc = applied
                    ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                    : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                  const alt = ing.alternatives[0];
                  return (
                    <li key={ing.id} className="rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] p-2.5">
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
                          className="h-10 w-10 shrink-0 rounded-lg border-[#E6DDD2]"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-[13px] font-semibold ${
                              addedIngs[ing.id] ? 'text-[#8C7E74] line-through' : 'text-[#201612]'
                            }`}
                          >
                            {applied ? applied.title : ing.name}
                          </p>
                          <p className="text-[11.5px] font-semibold text-[#264222] tabular-nums">
                            {calc.metric} · {calc.household}
                          </p>
                        </div>
                      </div>
                      {alt && (
                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#EFE6DA] pt-1.5 text-[11px]">
                          <span className="truncate text-[#6B5A4E]">Swap: <strong>{alt.title}</strong></span>
                          <button
                            type="button"
                            onClick={() => onApplyAlternative(ing.id, alt, true)}
                            className={`shrink-0 rounded-full px-2.5 py-0.5 font-semibold ${
                              appliedAlternatives[ing.id]?.id === alt.id
                                ? 'bg-[#264222] text-white'
                                : 'bg-[#F8EBE4] text-[#9E462A]'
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

              <div>
                <h3 className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
                  Jump to Chapter
                </h3>
                <div className="mt-2 space-y-1.5">
                  {chapters.map((ch, idx) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        jumpToChapter(idx, true);
                        setIsDrawerOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[12.5px] font-semibold ${
                        idx === chapterIndex
                          ? 'bg-[#264222] text-white'
                          : 'bg-[#FDFBF8] text-[#201612] hover:bg-[#F4ECE2]'
                      }`}
                    >
                      <span className="truncate">{ch.title}</span>
                      <span className="ml-2 text-[10.5px] opacity-75 tabular-nums">
                        {fmtClock(chapterStartMs[idx] || 0)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-[#E6DDD2] bg-[#F4ECE2]/75 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyRecipe()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#264222] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#1C3119]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copiedNotice || 'Copy List'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareRecipe()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-2 text-[12px] font-semibold text-[#201612] hover:border-[#C65D3B]"
                >
                  <Share2 className="h-3.5 w-3.5 text-[#C65D3B]" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] p-2 text-[#201612] hover:border-[#C65D3B]"
                  title="Print recipe card"
                >
                  <Printer className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* LAYER 50: REAL-VS-REAL CHECK MY PAN MODAL */}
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
    </div>
  );
};
