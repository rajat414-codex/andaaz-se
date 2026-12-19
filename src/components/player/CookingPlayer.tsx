import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion';
import {
  Camera,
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
  DRAWER_SPRING,
  EASE_EDITORIAL,
  SCENE_TRANSITION_VARIANTS,
  SPRING_CURSOR,
  SPRING_FLUID,
  SPRING_SNAP,
} from '../../styles/motionTokens';
import {
  AmbientDepthBlobs,
  EditorialGrain,
  MaskedReveal,
  RollingNumber,
  StrokeCheckmark,
} from '../motion/MotionPrimitives';
import {
  AwsConfigState,
  CookingStep,
  DishRecipe,
  IngredientAlternative,
  VisemeType,
} from '../../types/cooking';
import { BartanVessel, formatPairedMeasure, VesselId } from '../../utils/measurements';
import { buildStepActionSequence } from '../../utils/actionSequence';
import { deriveStepCoaching, getDishStudioTheme } from '../../utils/stepCoaching';
import { getCategoryFallbackPhoto, getVaultPhotoSync } from '../../services/mediaResolver';
import { RealPhotoPiP } from '../media/RealPhotoPiP';
import { MeraBartanBar } from './MeraBartanBar';
import { CheckMyPanOverlay } from './CheckMyPanOverlay';
import { HostStage } from '../HostStage';
import { BrandMark } from '../app/BrandMark';

export type PaceMode = 'relaxed' | 'normal' | 'quick';

const PACE_MULTIPLIER: Record<PaceMode, number> = {
  relaxed: 1.35,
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
  const prevChapterRef = useRef(-1);
  const autoAdvancedRef = useRef(-1);

  const [dishInput, setDishInput] = useState('');
  const [hoveredIdleDishId, setHoveredIdleDishId] = useState<string | null>(null);

  const [chapterIndex, setChapterIndex] = useState(0);
  const [direction, setDirection] = useState(1);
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
  const [hostGestureTarget, setHostGestureTarget] = useState<'auto' | 'point_left' | 'point_right'>('auto');
  const [liveHostState, setLiveHostState] = useState<string>('idle');
  const [addedIngs, setAddedIngs] = useState<Record<string, boolean>>({});
  const [showMicroTip, setShowMicroTip] = useState(false);
  const [actionCycleIdx, setActionCycleIdx] = useState(0);

  const [stepTimerTotal, setStepTimerTotal] = useState(180);
  const [stepTimerLeft, setStepTimerLeft] = useState(180);
  const [stepTimerRunning, setStepTimerRunning] = useState(false);

  const [hoveredChapter, setHoveredChapter] = useState<Chapter | null>(null);
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);
  const scrubberRawX = useMotionValue(0);
  const scrubberCardX = useMotionValue(82);
  const smoothScrubberX = useSpring(scrubberRawX, SPRING_CURSOR);
  const smoothScrubberCardX = useSpring(scrubberCardX, SPRING_CURSOR);

  // 7-bar GPU-only audio-reactive waveform (zero React re-render thrash)
  const eqBarsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const isAudioActiveRef = useRef(false);
  isAudioActiveRef.current = isAudioPlaying && !isMuted;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const multipliers = [0.46, 0.78, 1.0, 0.92, 1.08, 0.72, 0.44];
    const currentScales = multipliers.map(() => 0.16);
    let rafId = 0;

    const tick = (ts: number) => {
      const active = isAudioActiveRef.current && !prefersReduced;
      const amp = active ? Math.max(0.08, Math.min(1, amplitudeRef.current)) : 0;
      const t = ts * 0.0085;

      for (let i = 0; i < multipliers.length; i++) {
        const el = eqBarsRef.current[i];
        const wave = active ? 0.8 + 0.28 * Math.sin(t + i * 0.92) : 0;
        const target = active
          ? Math.max(0.2, Math.min(1, amp * multipliers[i] * wave * 1.18))
          : 0.16;
        currentScales[i] += (target - currentScales[i]) * (active ? 0.28 : 0.14);
        if (el) {
          el.style.transform = `scaleY(${currentScales[i].toFixed(3)})`;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [amplitudeRef]);

  const scaleFactor = servings / Math.max(1, recipe.baseServings || 2);
  const studioTheme = useMemo(() => getDishStudioTheme(recipe), [recipe]);
  const ambientTone: 'terracotta' | 'sage' | 'umber' = useMemo(() => {
    if (studioTheme.label === 'Cardamom-Sage') return 'sage';
    if (studioTheme.label === 'Roasted Coffee-Umber') return 'umber';
    return 'terracotta';
  }, [studioTheme.label]);
  const paceMult = PACE_MULTIPLIER[pace];

  const chapters: Chapter[] = useMemo(() => {
    const list: Chapter[] = [
      {
        id: 'intro',
        index: 0,
        kind: 'intro',
        shortLabel: 'Intro',
        title: `${recipe.name} — Intro`,
        durationMs: Math.round(3400 * paceMult),
      },
      {
        id: 'ingredients',
        index: 1,
        kind: 'ingredients',
        shortLabel: 'Ingredients',
        title: 'Ingredients & Swaps',
        durationMs: Math.round(Math.max(12000, recipe.ingredients.length * 2200) * paceMult),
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
      durationMs: 5200,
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

  // Build crisp 45° Utensil & Vessel Action Cue sequence for active cooking step
  const stepActionSeq = useMemo(() => {
    if (activeChapter.kind !== 'step' || !activeChapter.step) return [];
    return buildStepActionSequence(recipe, activeChapter.step, selectedVessel, scaleFactor);
  }, [activeChapter, recipe, scaleFactor, selectedVessel]);

  // Cycle active utensil cue cleanly along chapter progress (Scoop 1/2 -> 2/2 etc.)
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

  // Reset on idle <-> active transition or dish change
  useEffect(() => {
    if (mode === 'idle') {
      setIsPlaying(false);
      setIsDrawerOpen(false);
      setIsCheckPanOpen(false);
      setPlayerMode('guided');
      setChapterIndex(0);
      setShowMicroTip(false);
      onStopAudio();
      prevChapterRef.current = -1;
      autoAdvancedRef.current = -1;
      return;
    }
    setChapterIndex(0);
    setDirection(1);
    setManualIngId(null);
    setHostGestureTarget('auto');
    setAddedIngs({});
    setShowMicroTip(false);
    setPlayerMode('guided');
    setIsCheckPanOpen(false);
    setIsPlaying(true);
    prevChapterRef.current = -1;
    autoAdvancedRef.current = -1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, recipe.id]);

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

  const triggerChapter = useCallback(
    (ch: Chapter, withSeekBuffer = false) => {
      if (ch.kind === 'intro') {
        onPlaySceneNarration(
          {
            key: `${recipe.id}:welcome`,
            assetKey: '',
            sceneIndex: 0,
            sceneKind: 'welcome',
            devanagari: `नमस्ते! आज हम बनाएंगे ${recipe.hindiName}। चलिए, साथ मिलकर बिना अंदाज़े के परफ़ेक्ट रेसिपी बनाते हैं।`,
            hinglish: `Namaste! Aaj hum banayenge ${recipe.name}. Chaliye bina andaaze ke perfect banate hain!`,
            durationMs: ch.durationMs,
            onFinished: () => {
              if (autoAdvance && autoAdvancedRef.current !== ch.index) {
                autoAdvancedRef.current = ch.index;
                setDirection(1);
                setChapterIndex((curr) => (curr === 0 ? 1 : curr));
              }
            },
          },
          withSeekBuffer
        );
        return;
      }

      if (ch.kind === 'ingredients') {
        onPlaySceneNarration(
          {
            key: `${recipe.id}:intro`,
            assetKey: recipe.introVoice.audioAssetKey,
            sceneIndex: 1,
            sceneKind: 'ingredients',
            devanagari: recipe.introVoice.devanagari,
            hinglish: recipe.introVoice.hinglish,
            durationMs: ch.durationMs,
            onFinished: () => {
              if (autoAdvance && autoAdvancedRef.current !== ch.index) {
                autoAdvancedRef.current = ch.index;
                setDirection(1);
                setChapterIndex((curr) => (curr === ch.index ? curr + 1 : curr));
              }
            },
          },
          withSeekBuffer
        );
        return;
      }

      if (ch.kind === 'step' && ch.step) {
        const st = ch.step;
        onPlaySceneNarration(
          {
            key: `${recipe.id}:${st.id}`,
            assetKey: st.voice.audioAssetKey,
            sceneIndex: ch.index,
            sceneKind: 'step',
            devanagari: st.voice.devanagari,
            hinglish: st.voice.hinglish,
            durationMs: ch.durationMs,
            onFinished: () => {
              if (autoAdvance && autoAdvancedRef.current !== ch.index) {
                autoAdvancedRef.current = ch.index;
                onPlayChime('step_done');
                // Pause gently at Serve transition so users can follow checkpoints at their pace
                setDirection(1);
                setChapterIndex((curr) => (curr === ch.index ? Math.min(chapters.length - 1, curr + 1) : curr));
              }
            },
          },
          withSeekBuffer
        );
        return;
      }

      onPlayChime('dish_ready');
      onPlaySceneNarration(
        {
          key: `${recipe.id}:serve`,
          assetKey: '',
          sceneIndex: ch.index,
          sceneKind: 'serve',
          devanagari: `गरमागरम ${recipe.hindiName} तैयार है! परोसिए और आनंद लीजिए।`,
          hinglish: `Garma-garam ${recipe.name} taiyaar hai! Serve karein aur enjoy karein.`,
          durationMs: ch.durationMs,
          onFinished: () => setIsPlaying(false),
        },
        withSeekBuffer
      );
    },
    [autoAdvance, chapters.length, onPlayChime, onPlaySceneNarration, recipe]
  );

  useEffect(() => {
    if (mode !== 'active' || playerMode !== 'guided' || !isPlaying) return;
    if (prevChapterRef.current === chapterIndex) return;
    const isInitial = prevChapterRef.current === -1;
    prevChapterRef.current = chapterIndex;
    triggerChapter(activeChapter, !isInitial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapter, chapterIndex, isPlaying, mode, playerMode]);

  useEffect(() => {
    return () => {
      prevChapterRef.current = -1;
      onStopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const jumpToChapter = useCallback(
    (nextIdx: number, playImmediately = true) => {
      const clamped = Math.max(0, Math.min(chapters.length - 1, nextIdx));
      setDirection(clamped >= chapterIndex ? 1 : -1);
      autoAdvancedRef.current = -1;
      prevChapterRef.current = -1;
      setManualIngId(null);
      setHostGestureTarget('auto');
      setIsCheckPanOpen(false);
      setChapterIndex(clamped);
      setIsPlaying(playImmediately);
      if (!playImmediately) {
        onStopAudio();
      }
    },
    [chapterIndex, chapters.length, onStopAudio]
  );

  const handleTogglePlayPause = useCallback(() => {
    if (playerMode === 'youtube') {
      setPlayerMode('guided');
      setIsPlaying(true);
      prevChapterRef.current = -1;
      return;
    }
    if (isPlaying) {
      setIsPlaying(false);
      onPauseAudio();
    } else {
      setIsPlaying(true);
      if (isAudioPlaying || audioProgress > 0.02) {
        onResumeAudio();
      } else {
        prevChapterRef.current = chapterIndex;
        triggerChapter(activeChapter, false);
      }
    }
  }, [activeChapter, audioProgress, chapterIndex, isAudioPlaying, isPlaying, onPauseAudio, onResumeAudio, playerMode, triggerChapter]);

  const handleReplayScene = useCallback(() => {
    setPlayerMode('guided');
    autoAdvancedRef.current = -1;
    setIsPlaying(true);
    prevChapterRef.current = chapterIndex;
    triggerChapter(activeChapter, true);
  }, [activeChapter, chapterIndex, triggerChapter]);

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

  // Build shopping/recipe export string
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

  // Tasteful keyboard shortcuts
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

  const effectiveProgress = Math.max(0, Math.min(1, audioProgress));
  const currentElapsedMs = (chapterStartMs[chapterIndex] || 0) + effectiveProgress * activeChapter.durationMs;

  const syncedIngIdx = useMemo(() => {
    if (activeChapter.kind !== 'ingredients') return 0;
    return Math.min(recipe.ingredients.length - 1, Math.floor(effectiveProgress * recipe.ingredients.length));
  }, [activeChapter.kind, effectiveProgress, recipe.ingredients.length]);

  const activeIngId =
    manualIngId || recipe.ingredients[syncedIngIdx]?.id || recipe.ingredients[0]?.id || '';
  const focusedIngredient =
    recipe.ingredients.find((i) => i.id === activeIngId) || recipe.ingredients[0];

  const effectiveHostGesture: 'auto' | 'point_left' | 'point_right' = useMemo(() => {
    if (activeChapter.kind === 'step') return 'auto';
    if (hostGestureTarget !== 'auto') return hostGestureTarget;
    if (activeChapter.kind === 'ingredients') {
      return effectiveProgress > 0.52 ? 'point_right' : 'point_left';
    }
    return 'auto';
  }, [activeChapter.kind, effectiveProgress, hostGestureTarget]);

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

  const subtitleLines = useMemo(() => {
    if (activeChapter.kind === 'intro') {
      return {
        hi: `नमस्ते! आज हम बनाएंगे ${recipe.hindiName}।`,
        en: `${recipe.name} — ${recipe.tagline}`,
      };
    }
    if (activeChapter.kind === 'ingredients') {
      return {
        hi: recipe.introVoice.devanagari,
        en: recipe.introVoice.englishMeaning,
      };
    }
    if (activeChapter.kind === 'step' && activeChapter.step) {
      return {
        hi: activeChapter.step.voice.devanagari,
        en: activeChapter.step.voice.englishMeaning,
      };
    }
    return {
      hi: `गरमागरम ${recipe.hindiName} तैयार है! आनंद लें।`,
      en: `${recipe.name} is ready — serve warm and enjoy!`,
    };
  }, [activeChapter, recipe]);

  const stepIngredients = useMemo(() => {
    if (activeChapter.kind !== 'step' || !activeChapter.step) return [];
    const ids = activeChapter.step.ingredientIdsUsed || [];
    const hits = recipe.ingredients.filter((i) => ids.includes(i.id));
    return (hits.length ? hits : recipe.ingredients).slice(0, 3);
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

  const hoveredChapterThumb = useMemo(() => {
    if (!hoveredChapter) return '';
    const key = hoveredChapter.step?.imageKey || recipe.heroImageKey;
    const query = hoveredChapter.step?.imageSearchQuery || recipe.imageSearchQuery || recipe.name;
    return (
      getVaultPhotoSync(key, awsConfig.cloudFrontMediaUrl)?.url ||
      getCategoryFallbackPhoto(`${key} ${query}`).url ||
      '/photos/indian-cuisine.jpg'
    );
  }, [awsConfig.cloudFrontMediaUrl, hoveredChapter, recipe.heroImageKey, recipe.imageSearchQuery, recipe.name]);

  const sourceBadge =
    recipe.sourceType === 'smart_local'
      ? 'Smart Local'
      : recipe.sourceType === 'themealdb'
      ? 'TheMealDB Live'
      : recipe.sourceType === 'aws_lambda'
      ? 'AWS Live'
      : 'Verified Seed';

  const ytQuery = encodeURIComponent(`${recipe.name} recipe hindi`);
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${ytQuery}`;
  const ytEmbedUrl = `https://www.youtube-nocookie.com/embed?listType=search&list=${ytQuery}&rel=0`;

  const appliedSwapsList = Object.entries(appliedAlternatives);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#201612]">
      {/* COMPACT TOP STRIP ABOVE PLAYER */}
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

                {/* Pace Selector: Relaxed / Normal / Quick with spring layoutId pill */}
                <div className="hidden items-center rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] p-0.5 xl:inline-flex">
                  {(['relaxed', 'normal', 'quick'] as PaceMode[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPace(p)}
                      className={`relative rounded-lg px-2 py-1 text-[10.5px] font-semibold capitalize transition-colors ${
                        pace === p
                          ? 'text-white'
                          : 'text-[#5F534C] hover:text-[#201612]'
                      }`}
                    >
                      {pace === p && (
                        <motion.span
                          layoutId="pace-active-pill"
                          transition={SPRING_SNAP}
                          className="absolute inset-0 rounded-lg bg-[#264222]"
                        />
                      )}
                      <span className="relative z-10">{p}</span>
                    </button>
                  ))}
                </div>

                <motion.button
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAP}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    onPauseAudio();
                    setIsCheckPanOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C65D3B] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#AE4B2C] sm:px-3"
                >
                  <Camera className="h-3.5 w-3.5" strokeWidth={1.65} />
                  <span className="hidden sm:inline">Check My Pan</span>
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAP}
                  type="button"
                  onClick={() => setIsDrawerOpen((o) => !o)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors sm:px-3 ${
                    isDrawerOpen
                      ? 'border-[#264222] bg-[#264222] text-white'
                      : 'border-[#E6DDD2] bg-[#FDFBF8] text-[#201612] hover:border-[#C65D3B]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" strokeWidth={1.65} />
                  <span className="hidden sm:inline">Full List</span>
                </motion.button>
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
              title={activeVoiceName}
            >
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
        <motion.div
          layout
          layoutId="andaaz-stage-frame"
          transition={SPRING_FLUID}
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
                  className="animate-ken-burns h-full w-full object-cover opacity-86"
                />
                <div className="pointer-events-none absolute inset-0 opacity-70">
                  <AmbientDepthBlobs tone={ambientTone} />
                </div>
                <EditorialGrain local />
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(24,14,9,0.28)_0%,rgba(20,11,7,0.84)_100%)]" />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#160D09]/95 to-transparent" />

                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-8 text-center">
                  <motion.p
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.42, ease: EASE_EDITORIAL }}
                    className="text-[10.5px] font-bold tracking-[0.2em] text-[#E3A02E] uppercase"
                  >
                    No More Guesswork · Exact Metric + Household Units
                  </motion.p>
                  <MaskedReveal
                    as="h1"
                    delay={0.05}
                    className="font-editorial mt-2 text-[28px] leading-tight font-semibold text-[#FAF6F0] drop-shadow-[0_4px_16px_rgba(0,0,0,0.65)] sm:text-[44px]"
                  >
                    Aaj kya banane ka mann hai?
                  </MaskedReveal>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_SNAP}
                    onClick={() => onOpenDish(idleDish)}
                    aria-label={`Play ${idleDish.name} tutorial`}
                    className="group mt-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#C65D3B] text-white shadow-[0_14px_34px_rgba(0,0,0,0.52)] ring-4 ring-[#FAF6F0]/24 transition-colors hover:bg-[#AE4B2C]"
                  >
                    <Play className="h-7 w-7 translate-x-[2px] fill-current transition-transform group-hover:scale-105" strokeWidth={1.65} />
                  </motion.button>

                  <p className="mt-3 text-[12px] font-medium text-[#F5DFC6]">
                    Preview: <strong className="text-[#FFF8EE]">{idleDish.name}</strong> ·{' '}
                    <span className="tabular-nums">{getPrepMinutes(idleDish)} mins</span> · Real photos + Hindi voice
                  </p>
                </div>

                {/* Idle YouTube Chrome */}
                <div className="absolute inset-x-0 bottom-0 px-4 pb-2.5">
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
              <div className="relative h-full w-full bg-[#120C09]">
                <iframe
                  title={`${recipe.name} YouTube Reference`}
                  src={ytEmbedUrl}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
                <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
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
                      prevChapterRef.current = -1;
                    }}
                    className="rounded-full bg-[#264222] px-3.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#1C3119]"
                  >
                    Back to Guided
                  </button>
                </div>
              </div>
            ) : (
              /* ===================== ACTIVE INTERACTIVE 16:9 STAGE ===================== */
              <>
                {/* Dynamic Dish-Matched Studio Lighting & Real Photo Layer (Optical Parallax Shift) */}
                <AnimatePresence mode="wait" custom={direction}>
                  {activeChapter.kind === 'ingredients' ? (
                    <motion.div
                      key={`studio-${recipe.id}`}
                      custom={direction}
                      variants={SCENE_TRANSITION_VARIANTS}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="absolute inset-0"
                      style={{ background: studioTheme.bg, willChange: 'transform, opacity' }}
                    >
                      <AmbientDepthBlobs tone={ambientTone} />
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            'radial-gradient(circle at 50% 34%, rgba(255,228,190,0.16) 0%, transparent 56%)',
                        }}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`photo-${activeChapter.id}-${stagePhotoUrl}`}
                      custom={direction}
                      variants={SCENE_TRANSITION_VARIANTS}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="absolute inset-0"
                      style={{ willChange: 'transform, opacity' }}
                    >
                      <img
                        src={stagePhotoUrl}
                        alt={activeChapter.title}
                        className={`h-full w-full object-cover transition-opacity duration-500 ${
                          activeChapter.kind === 'step' ? 'opacity-56' : 'opacity-92'
                        } ${isPlaying ? 'animate-ken-burns' : 'animate-ken-burns-paused'}`}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Studio Depth Blend + Ambient Light Blobs + Editorial Grain + Soft Edge Scrims */}
                {activeChapter.kind === 'step' && (
                  <div
                    className="pointer-events-none absolute inset-0 opacity-64"
                    style={{ background: studioTheme.bg }}
                  >
                    <AmbientDepthBlobs tone={ambientTone} />
                  </div>
                )}
                <EditorialGrain local />
                <div className="pointer-events-none absolute inset-y-0 left-0 w-[34%] bg-gradient-to-r from-[#180E0A]/82 via-[#180E0A]/42 to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-[34%] bg-gradient-to-l from-[#180E0A]/82 via-[#180E0A]/42 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-[#160D09]/96 via-[#160D09]/56 to-transparent" />

                {/* Ambient Heat/Steam Particles on Cooking Steps */}
                {activeChapter.kind === 'step' && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-[26%] flex justify-center gap-10 overflow-hidden">
                    {[0, 1.5, 3.0, 4.4].map((delaySec) => (
                      <div
                        key={delaySec}
                        style={{ animationDelay: `${delaySec}s` }}
                        className="animate-steam h-28 w-16 rounded-full bg-[#FAF6F0]/18 blur-2xl"
                      />
                    ))}
                  </div>
                )}

                {/* LIVE INTERACTIVE TOP HUD INSIDE PLAYER */}
                <div className="absolute inset-x-3 top-2.5 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:top-3">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className="hud-glass inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[#FAF6F0] ring-1 ring-white/12 tabular-nums sm:text-[11px]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
                      {activeChapter.kind === 'intro' && 'Intro'}
                      {activeChapter.kind === 'ingredients' && 'Scene 1 · Ingredients & Swaps'}
                      {activeChapter.kind === 'step' && activeChapter.step &&
                        `Step ${activeChapter.step.stepNumber} / ${recipe.steps.length}`}
                      {activeChapter.kind === 'serve' && 'Complete'}
                    </span>

                    {/* Heat Flame Indicator */}
                    {activeChapter.kind === 'step' && activeCoaching && (
                      <span className="hud-glass inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[#F5DFC6] ring-1 ring-white/12">
                        <span className="inline-flex items-end gap-[1px]">
                          {[0, 1, 2].map((idx) => {
                            const lit =
                              activeCoaching.heatLevel === 'high' ||
                              (activeCoaching.heatLevel === 'medium' && idx < 2) ||
                              idx === 0;
                            return (
                              <Flame
                                key={idx}
                                strokeWidth={1.65}
                                className={`h-3 w-3 ${
                                  lit
                                    ? 'animate-flame text-[#E3A02E]'
                                    : 'text-white/20'
                                }`}
                              />
                            );
                          })}
                        </span>
                        <span className="hidden sm:inline">{activeCoaching.heatLabel}</span>
                      </span>
                    )}

                    {/* Pan Progress Pill with stroke-draw checkmark & rolling digit */}
                    {(activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#264222]/85 px-2.5 py-1 text-[10.5px] font-semibold text-[#E8F6E3] ring-1 ring-white/15 backdrop-blur-sm tabular-nums">
                        <StrokeCheckmark key={addedCount > 0 ? 'has-added' : 'none'} className="h-3 w-3 text-[#9AD28E]" />
                        <span className="inline-flex items-center gap-0.5">
                          <RollingNumber value={addedCount} />
                          <span>/{recipe.ingredients.length} added</span>
                        </span>
                      </span>
                    )}

                    {/* Circular SVG Step Timer Ring with pathLength draw + rolling MM:SS */}
                    {activeChapter.kind === 'step' && (
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_SNAP}
                        type="button"
                        onClick={() => setStepTimerRunning((r) => !r)}
                        className="hud-glass inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1 text-[11px] font-semibold text-[#FAF6F0] ring-1 ring-white/12 transition-colors hover:bg-[#2A1B15]/90"
                        title="Start/Pause step timer"
                      >
                        <svg className="h-6 w-6 -rotate-90" viewBox="0 0 28 28">
                          <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2.5" />
                          <motion.circle
                            cx="14"
                            cy="14"
                            r="11"
                            fill="none"
                            stroke="#E3A02E"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            animate={{ pathLength: timerRingPct }}
                            transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
                          />
                        </svg>
                        <RollingNumber value={fmtClock(stepTimerLeft * 1000)} />
                      </motion.button>
                    )}
                  </div>

                  {/* Mode Switcher with spring layoutId pill */}
                  <div className="hud-glass inline-flex items-center rounded-full p-0.5 ring-1 ring-white/12">
                    <button
                      type="button"
                      onClick={() => setPlayerMode('guided')}
                      className={`relative rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                        playerMode === 'guided' ? 'text-white' : 'text-[#EADFD5] hover:text-white'
                      }`}
                    >
                      {playerMode === 'guided' && (
                        <motion.span
                          layoutId="player-mode-pill"
                          transition={SPRING_SNAP}
                          className="absolute inset-0 rounded-full bg-[#C65D3B]"
                        />
                      )}
                      <span className="relative z-10">Guided</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPauseAudio();
                        setIsPlaying(false);
                        setPlayerMode('youtube');
                      }}
                      className="relative inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[#EADFD5] transition-colors hover:text-white"
                    >
                      <Youtube className="h-3 w-3 text-[#FF6B4A]" strokeWidth={1.65} />
                      <span className="hidden sm:inline">YouTube Ref</span>
                    </button>
                  </div>
                </div>

                {/* LIVE SYNC MONITOR HUD (Optional Toggle in Audio & AWS) */}
                {showSyncMonitor && (
                  <div className="pointer-events-none absolute top-13 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#E3A02E]/45 bg-[#120C08]/88 px-3.5 py-1 text-[10px] font-semibold text-[#FAF6F0] tabular-nums backdrop-blur-sm">
                    <span className="text-[#E3A02E]">{clockMs}ms</span>
                    <span>state: <strong>{liveHostState}</strong></span>
                    <span className="rounded-full bg-[#264222] px-2 py-0.5 text-[9.5px] text-[#E8F6E3]">{voiceTierLabel}</span>
                    <span className="hidden max-w-[140px] truncate sm:inline">{activeVoiceName}</span>
                    <span className="inline-flex h-2 w-12 overflow-hidden rounded-full bg-white/15">
                      <span
                        className="h-full bg-[#E3A02E] transition-all duration-75"
                        style={{ width: `${Math.min(100, Math.round(speechAmplitude * 100))}%` }}
                      />
                    </span>
                  </div>
                )}

                {/* CENTER HIGH-MOTION HOST STAGE */}
                {(activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
                  <div className="pointer-events-none absolute top-[50px] right-[28%] bottom-[86px] left-[28%] z-10 hidden md:flex">
                    <HostStage
                      scenePhase={activeChapter.kind === 'ingredients' ? 'scene1_intro' : 'scene2_cooking'}
                      isPlaying={isPlaying}
                      isMuted={isMuted}
                      playbackSpeed={playbackSpeed}
                      gestureMode={effectiveHostGesture}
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

                {/* 45° UTENSIL & VESSEL ACTION CUE (Lower-Center Above Subtitles during Steps) */}
                {activeChapter.kind === 'step' && activeActionCue && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-[94px] z-20 hidden justify-center md:flex">
                    <span className="hud-glass inline-flex items-center gap-2 rounded-full border border-[#E3A02E]/35 px-3 py-1 text-[10.5px] font-semibold text-[#F8E2B3] tabular-nums">
                      <Utensils className="h-3 w-3 text-[#E3A02E]" strokeWidth={1.65} />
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

                {/* ================= SCENE 0: INTRO CARD ================= */}
                {activeChapter.kind === 'intro' && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <motion.p
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
                      className="text-[11px] font-bold tracking-[0.22em] text-[#E3A02E] uppercase"
                    >
                      ANDAAZ SE · EXACT + GHAR KA NAAP
                    </motion.p>
                    <MaskedReveal
                      as="h2"
                      delay={0.05}
                      className="font-editorial mt-2 text-[32px] leading-tight font-semibold text-[#FAF6F0] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] sm:text-[54px]"
                    >
                      {recipe.name}
                    </MaskedReveal>
                    <MaskedReveal
                      as="p"
                      delay={0.11}
                      className="font-hindi mt-1 text-[16px] text-[#F6E6D4] sm:text-[20px]"
                    >
                      {recipe.hindiName}
                    </MaskedReveal>
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.42, delay: 0.16, ease: EASE_EDITORIAL }}
                      className="mt-4 flex flex-wrap items-center justify-center gap-2.5 text-[12px] font-semibold text-[#FAF6F0]/92 tabular-nums"
                    >
                      <span className="hud-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1">
                        <Clock className="h-3.5 w-3.5 text-[#E3A02E]" strokeWidth={1.65} />
                        {getPrepMinutes(recipe)} mins
                      </span>
                      <span className="hud-glass rounded-full px-3 py-1">
                        {servings} servings · {selectedVessel.name}
                      </span>
                      <span className="hud-glass rounded-full px-3 py-1">
                        {recipe.ingredients.length} items · {recipe.steps.length} steps
                      </span>
                    </motion.div>
                  </div>
                )}

                {/* ================= SCENE 1: INGREDIENTS + ALTERNATIVES (Desktop Lanes) ================= */}
                {activeChapter.kind === 'ingredients' && (
                  <>
                    <div className="absolute top-14 bottom-24 left-[3%] z-20 hidden w-[27%] flex-col justify-center overflow-hidden md:flex">
                      <p className="mb-1.5 text-[10px] font-bold tracking-[0.16em] text-[#E3A02E] uppercase drop-shadow">
                        Tap to Check Added · {servings} Srv
                      </p>
                      <ul className="space-y-1 overflow-y-auto pr-1">
                        {recipe.ingredients.map((ing, idx) => {
                          const applied = appliedAlternatives[ing.id];
                          const isCurrent = ing.id === activeIngId;
                          const isAdded = Boolean(addedIngs[ing.id]);
                          const calc = applied
                            ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                            : formatPairedMeasure(ing, selectedVessel, scaleFactor);

                          return (
                            <motion.li
                              key={ing.id}
                              initial={{ opacity: 0, x: -12 }}
                              animate={{ opacity: isCurrent ? 1 : 0.84, x: 0 }}
                              transition={{ duration: 0.34, delay: idx * 0.06, ease: EASE_EDITORIAL }}
                            >
                              <button
                                type="button"
                                onMouseEnter={() => {
                                  setManualIngId(ing.id);
                                  setHostGestureTarget('point_left');
                                }}
                                onClick={() => {
                                  setManualIngId(ing.id);
                                  setAddedIngs((p) => ({ ...p, [ing.id]: !p[ing.id] }));
                                  setHostGestureTarget('point_left');
                                }}
                                className="flex w-full items-center gap-2 py-0.5 text-left"
                              >
                                <span
                                  className={`h-6 w-[2.5px] shrink-0 rounded-full transition-colors ${
                                    isCurrent ? 'bg-[#E3A02E]' : isAdded ? 'bg-[#78A66E]' : 'bg-transparent'
                                  }`}
                                />
                                <RealPhotoPiP
                                  imageKey={applied?.imageKey || ing.imageKey}
                                  searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                  parentIngredientKey={recipe.heroImageKey}
                                  alt={applied ? applied.title : ing.name}
                                  awsConfig={awsConfig}
                                  className={`h-9 w-9 shrink-0 rounded-lg ${
                                    isCurrent ? 'border-[#E3A02E] ring-1 ring-[#E3A02E]/45' : 'border-white/25'
                                  }`}
                                />
                                <div className="min-w-0 flex-1 drop-shadow-[0_1px_5px_rgba(0,0,0,0.88)]">
                                  <p
                                    className={`truncate text-[12px] leading-tight sm:text-[12.5px] ${
                                      isAdded
                                        ? 'text-[#BFE2B7] line-through'
                                        : isCurrent
                                        ? 'font-bold text-[#FFF8EE]'
                                        : 'font-semibold text-[#FAF6F0]/90'
                                    }`}
                                  >
                                    {applied ? applied.title : ing.name}
                                  </p>
                                  <p className="flex items-center gap-1 truncate text-[10.5px] font-semibold text-[#F5C56B] tabular-nums">
                                    <RollingNumber value={calc.metric} />
                                    <span className="opacity-70">·</span>
                                    <RollingNumber value={calc.household} />
                                  </p>
                                </div>
                                {isAdded && <StrokeCheckmark className="h-3.5 w-3.5 text-[#9AD28E]" />}
                              </button>
                            </motion.li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="absolute top-14 right-[3%] bottom-24 z-20 hidden w-[27%] flex-col justify-center text-right md:flex">
                      {focusedIngredient && focusedIngredient.alternatives[0] && (
                        <motion.div
                          key={focusedIngredient.id}
                          initial={{ opacity: 0, x: 14 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.34, ease: EASE_EDITORIAL }}
                          className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
                        >
                          <p className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold tracking-[0.16em] text-[#F1A384] uppercase">
                            <Repeat2 className="h-3 w-3" strokeWidth={1.65} />
                            <span>Missing {focusedIngredient.name.split('(')[0].trim()}?</span>
                          </p>
                          {focusedIngredient.alternatives.slice(0, 1).map((alt) => {
                            const isApplied = appliedAlternatives[focusedIngredient.id]?.id === alt.id;
                            const altCalc = formatPairedMeasure({ ...alt, name: alt.title }, selectedVessel, scaleFactor);
                            return (
                              <div key={alt.id} className="mt-2">
                                <div className="flex items-center justify-end gap-2.5">
                                  <div>
                                    <p className="font-editorial text-[18px] leading-snug font-semibold text-[#FFF8EE]">
                                      → {alt.title}
                                    </p>
                                    <p className="flex items-center justify-end gap-1 text-[11.5px] font-semibold text-[#E3A02E] tabular-nums">
                                      <RollingNumber value={altCalc.metric} />
                                      <span className="opacity-70">·</span>
                                      <RollingNumber value={altCalc.household} />
                                    </p>
                                  </div>
                                  <RealPhotoPiP
                                    imageKey={alt.imageKey || focusedIngredient.imageKey}
                                    searchQuery={alt.imageSearchQuery}
                                    parentIngredientKey={focusedIngredient.imageKey}
                                    alt={alt.title}
                                    awsConfig={awsConfig}
                                    className="h-11 w-11 shrink-0 rounded-xl border-[#E3A02E]/60"
                                  />
                                </div>
                                <p className="mt-2 text-[11.5px] leading-relaxed text-[#FAF6F0]/90">
                                  {alt.stepAdaptation}
                                </p>
                                <motion.button
                                  whileTap={{ scale: 0.96 }}
                                  transition={SPRING_SNAP}
                                  type="button"
                                  onClick={() => {
                                    setHostGestureTarget('point_right');
                                    onApplyAlternative(focusedIngredient.id, alt, true);
                                  }}
                                  className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-semibold transition-colors ${
                                    isApplied
                                      ? 'bg-[#264222] text-white ring-1 ring-[#78A66E]'
                                      : 'bg-[#C65D3B] text-white hover:bg-[#AE4B2C]'
                                  }`}
                                >
                                  <StrokeCheckmark key={isApplied ? 'swap-on' : 'swap-off'} className="h-3 w-3 text-white" />
                                  <span>{isApplied ? 'Swap Active' : 'Use Swap'}</span>
                                </motion.button>
                              </div>
                            );
                          })}
                        </motion.div>
                      )}
                    </div>
                  </>
                )}

                {/* ================= SCENE 2..N: INTERACTIVE COOK-ALONG STEPS ================= */}
                {activeChapter.kind === 'step' && activeChapter.step && activeCoaching && (
                  <>
                    <div className="absolute top-14 bottom-24 left-[3%] z-20 hidden w-[27%] flex-col justify-center md:flex">
                      <p className="text-[10px] font-bold tracking-[0.16em] text-[#E3A02E] uppercase drop-shadow">
                        {activeChapter.step.title}
                      </p>
                      <ul className="mt-2 space-y-2">
                        {stepIngredients.map((ing, idx) => {
                          const applied = appliedAlternatives[ing.id];
                          const isAdded = Boolean(addedIngs[ing.id]);
                          const calc = applied
                            ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                            : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                          return (
                            <motion.li
                              key={ing.id}
                              initial={{ opacity: 0, x: -12 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.34, delay: idx * 0.06, ease: EASE_EDITORIAL }}
                            >
                              <button
                                type="button"
                                onClick={() => setAddedIngs((p) => ({ ...p, [ing.id]: !p[ing.id] }))}
                                className="flex w-full items-center gap-2.5 text-left drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]"
                              >
                                <RealPhotoPiP
                                  imageKey={applied?.imageKey || ing.imageKey}
                                  searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                  parentIngredientKey={recipe.heroImageKey}
                                  alt={applied ? applied.title : ing.name}
                                  awsConfig={awsConfig}
                                  className="h-10 w-10 shrink-0 rounded-xl border-white/40"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className={`truncate text-[12.5px] font-bold ${isAdded ? 'text-[#BFE2B7] line-through' : 'text-[#FFF8EE]'}`}>
                                    {applied ? applied.title : ing.name}
                                  </p>
                                  <p className="flex items-center gap-1 text-[11px] font-semibold text-[#E3A02E] tabular-nums">
                                    <RollingNumber value={calc.metric} />
                                    <span className="opacity-70">·</span>
                                    <RollingNumber value={calc.household} />
                                  </p>
                                </div>
                                {isAdded && <StrokeCheckmark className="h-3.5 w-3.5 text-[#9AD28E]" />}
                              </button>
                            </motion.li>
                          );
                        })}
                      </ul>

                      {/* Interactive Heat / Texture Micro-Tip Toggle */}
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_SNAP}
                        type="button"
                        onClick={() => setShowMicroTip((s) => !s)}
                        className="hud-glass mt-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[10.5px] font-semibold text-[#F5DFC6] ring-1 ring-white/12 transition-colors hover:bg-[#2A1B15]/90"
                      >
                        <Lightbulb className="h-3 w-3 text-[#E3A02E]" strokeWidth={1.65} />
                        <span>{activeCoaching.microTipQuestion}</span>
                      </motion.button>
                      <AnimatePresence>
                        {showMicroTip && (
                          <motion.p
                            initial={{ opacity: 0, y: 6, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 4, scale: 0.98 }}
                            transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
                            className="hud-glass mt-1.5 max-w-[260px] rounded-xl px-3 py-2 text-[11px] leading-snug text-[#FAF6F0] ring-1 ring-[#E3A02E]/35"
                          >
                            {activeCoaching.microTipAnswer}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Right Lane: Real Reference Photo + Cook-Along Checkpoint Prompt */}
                    <div className="absolute top-14 right-[3%] bottom-24 z-20 hidden w-[28%] flex-col items-end justify-center text-right md:flex">
                      <p className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] text-[#F1A384] uppercase drop-shadow">
                        <Eye className="h-3 w-3" />
                        <span>Visual Checkpoint</span>
                      </p>
                      <RealPhotoPiP
                        imageKey={activeChapter.step.imageKey}
                        searchQuery={activeChapter.step.imageSearchQuery}
                        parentIngredientKey={activeChapter.step.parentIngredientKey || recipe.heroImageKey}
                        alt={activeChapter.step.title}
                        awsConfig={awsConfig}
                        className="mt-1.5 aspect-[16/10] w-full max-w-[252px] rounded-xl border-white/35 shadow-xl"
                        showAttribution={true}
                      />
                      <p className="mt-1.5 max-w-[260px] text-[12px] font-semibold text-[#FFF8EE] drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]">
                        {activeCoaching.checkpointPrompt}
                      </p>
                      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          transition={SPRING_SNAP}
                          type="button"
                          onClick={() => {
                            onPlayChime('step_done');
                            jumpToChapter(chapterIndex + 1, true);
                          }}
                          className="rounded-full bg-[#264222] px-3 py-1 text-[10.5px] font-semibold text-white ring-1 ring-[#78A66E]/50 transition-colors hover:bg-[#1C3119]"
                        >
                          Yes, Next →
                        </motion.button>
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          transition={SPRING_SNAP}
                          type="button"
                          onClick={() => {
                            setStepTimerTotal((t) => t + 120);
                            setStepTimerLeft((l) => l + 120);
                            setStepTimerRunning(true);
                          }}
                          className="hud-glass rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-[#F5DFC6] ring-1 ring-white/15 transition-colors hover:bg-[#2A1B15]/90"
                        >
                          Wait (+2m)
                        </motion.button>
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          transition={SPRING_SNAP}
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            onPauseAudio();
                            setIsCheckPanOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#C65D3B] px-2.5 py-1 text-[10.5px] font-semibold text-white transition-colors hover:bg-[#AE4B2C]"
                        >
                          <Camera className="h-3 w-3" strokeWidth={1.65} />
                          <span>Check Pan</span>
                        </motion.button>
                      </div>
                    </div>
                  </>
                )}

                {/* ================= FINAL COMPLETION SUMMARY ================= */}
                {activeChapter.kind === 'serve' && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <motion.span
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.36, ease: EASE_EDITORIAL }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#264222]/92 px-3.5 py-1 text-[11px] font-semibold text-[#E8F6E3] ring-1 ring-[#78A66E]/40"
                    >
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.65} />
                      <span>Cooking Complete</span>
                    </motion.span>
                    <MaskedReveal
                      as="h2"
                      delay={0.05}
                      className="font-editorial mt-2.5 text-[32px] leading-tight font-semibold text-[#FFF8EE] drop-shadow-[0_4px_18px_rgba(0,0,0,0.68)] sm:text-[48px]"
                    >
                      Garma-garam taiyaar!
                    </MaskedReveal>
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, delay: 0.14, ease: EASE_EDITORIAL }}
                      className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11.5px] font-semibold text-[#F5DFC6] tabular-nums"
                    >
                      <span className="hud-glass rounded-full px-3 py-1">
                        {recipe.ingredients.length} exact ingredients
                      </span>
                      <span className="hud-glass rounded-full px-3 py-1">
                        {getPrepMinutes(recipe)} mins · {servings} servings
                      </span>
                      <span className="hud-glass rounded-full px-3 py-1">
                        {appliedSwapsList.length} smart swap{appliedSwapsList.length === 1 ? '' : 's'} used
                      </span>
                    </motion.div>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_SNAP}
                        type="button"
                        onClick={() => jumpToChapter(0, true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#C65D3B] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#AE4B2C]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.65} />
                        <span>Replay</span>
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_SNAP}
                        type="button"
                        onClick={() => void handleCopyRecipe()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#264222] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1C3119]"
                      >
                        {copiedNotice === 'Copied List!' ? (
                          <StrokeCheckmark className="h-3.5 w-3.5 text-[#9AD28E]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.65} />
                        )}
                        <span>{copiedNotice || 'Copy Exact List'}</span>
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_SNAP}
                        type="button"
                        onClick={onExit}
                        className="rounded-full bg-[#FDFBF8] px-4 py-2 text-[12.5px] font-semibold text-[#201612] hover:bg-[#F4ECE2]"
                      >
                        Cook Another Dish
                      </motion.button>
                    </div>
                  </div>
                )}

                {/* ================= BOTTOM YOUTUBE-STYLE CHROME ================= */}
                <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col px-3 pt-2 pb-2 sm:px-5 sm:pb-2.5">
                  {/* Live Subtitles + 7-Bar GPU-Only Audio-Reactive Waveform */}
                  <div className="mb-2 flex flex-wrap items-center justify-center gap-2 px-1 text-center">
                    <div className="hud-glass inline-flex max-w-[94%] flex-col items-center rounded-xl px-3.5 py-1.5">
                      <div className="flex items-center gap-2">
                        <div className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
                          {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                            <span
                              key={idx}
                              ref={(el) => {
                                eqBarsRef.current[idx] = el;
                              }}
                              className="h-full w-[2px] origin-bottom rounded-full bg-[#E3A02E]"
                              style={{ transform: 'scaleY(0.16)', willChange: 'transform' }}
                            />
                          ))}
                        </div>
                        {(subtitleMode === 'both' || subtitleMode === 'hi') && (
                          <p className="font-hindi line-clamp-1 text-[11.5px] font-medium text-[#FFF8EE] sm:text-[13px]">
                            {subtitleLines.hi}
                          </p>
                        )}
                      </div>
                      {(subtitleMode === 'both' || subtitleMode === 'en') && (
                        <p className="line-clamp-1 text-[10px] text-[#E6D7C8] sm:text-[11px]">
                          {subtitleLines.en}
                        </p>
                      )}
                    </div>
                    {audioBlocked && (
                      <button
                        type="button"
                        onClick={handleReplayScene}
                        className="animate-pulse inline-flex items-center gap-1 rounded-full bg-[#C65D3B] px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        <Volume2 className="h-3.5 w-3.5" strokeWidth={1.65} />
                        <span>Tap for Hindi Voice</span>
                      </button>
                    )}
                  </div>

                  {/* YouTube-Grade Chaptered Terracotta Scrubber (GPU-only scaleY / scaleX + Floating Real-Photo Preview) */}
                  <div
                    ref={scrubberTrackRef}
                    className="group/bar relative mb-2 flex h-4 cursor-pointer items-center gap-[3px]"
                    onMouseMove={(e) => {
                      const rect = scrubberTrackRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      const raw = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                      scrubberRawX.set(raw);
                      scrubberCardX.set(Math.max(82, Math.min(rect.width - 82, raw)));
                    }}
                    onMouseLeave={() => setHoveredChapter(null)}
                  >
                    <AnimatePresence>
                      {hoveredChapter && (
                        <motion.div
                          key="scrubber-preview"
                          initial={{ opacity: 0, y: 6, scale: 0.94 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.95 }}
                          transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
                          style={{ x: smoothScrubberCardX, willChange: 'transform, opacity' }}
                          className="hud-glass pointer-events-none absolute -top-[128px] left-0 z-30 -ml-[82px] w-[164px] overflow-hidden rounded-xl p-1 ring-1 ring-white/15"
                        >
                          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#1A120E]">
                            <img
                              src={hoveredChapterThumb}
                              alt={hoveredChapter.title}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute right-1 bottom-1 rounded bg-[#140D09]/85 px-1 py-0.5 text-[9px] font-semibold text-[#FAF6F0] tabular-nums">
                              {fmtClock(chapterStartMs[hoveredChapter.index] || 0)}
                            </span>
                          </div>
                          <div className="px-1 pt-1 pb-0.5 text-left">
                            <p className="text-[9px] font-bold tracking-[0.12em] text-[#E3A02E] uppercase">
                              {hoveredChapter.shortLabel}
                            </p>
                            <p className="truncate text-[10.5px] font-semibold text-[#FAF6F0]">
                              {hoveredChapter.title.replace(/^Step \d+:\s*/, '')}
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Cursor-tracking ivory scrub thumb (outer GPU translateX, inner scale/opacity) */}
                    <motion.span
                      aria-hidden="true"
                      style={{ x: smoothScrubberX, willChange: 'transform' }}
                      className="pointer-events-none absolute top-1/2 left-0 z-20 -mt-[5.5px] -ml-[5.5px] h-[11px] w-[11px]"
                    >
                      <span
                        className={`block h-full w-full rounded-full bg-[#FAF6F0] shadow-[0_2px_8px_rgba(0,0,0,0.55)] ring-2 ring-[#C65D3B]/60 transition-[transform,opacity] duration-150 ${
                          hoveredChapter ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                        }`}
                      />
                    </motion.span>

                    {chapters.map((ch, idx) => {
                      const fillRatio =
                        idx < chapterIndex ? 1 : idx === chapterIndex ? effectiveProgress : 0;
                      return (
                        <div
                          key={ch.id}
                          style={{ flexGrow: Math.max(0.6, ch.durationMs / totalDurationMs) }}
                          onMouseEnter={() => setHoveredChapter(ch)}
                          onClick={() => jumpToChapter(idx, true)}
                          className="relative h-1 origin-center overflow-hidden rounded-full bg-white/25 transition-transform duration-150 group-hover/bar:scale-y-[1.7]"
                        >
                          <div
                            className="h-full w-full origin-left rounded-full bg-[#C65D3B]"
                            style={{
                              transform: `scaleX(${fillRatio.toFixed(4)})`,
                              willChange: 'transform',
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Control Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#FAF6F0]">
                    <div className="flex items-center gap-1 sm:gap-2">
                      <motion.button
                        whileTap={{ scale: 0.94 }}
                        transition={SPRING_SNAP}
                        type="button"
                        onClick={handleTogglePlayPause}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#C65D3B] text-white transition-colors hover:bg-[#AE4B2C]"
                        title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                      >
                        {isPlaying ? <Pause className="h-4 w-4 fill-current" strokeWidth={1.65} /> : <Play className="h-4 w-4 translate-x-[1px] fill-current" strokeWidth={1.65} />}
                      </motion.button>
                      <button type="button" disabled={chapterIndex === 0} onClick={() => jumpToChapter(chapterIndex - 1, true)} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-35" title="Previous">
                        <ChevronLeft className="h-4 w-4" strokeWidth={1.65} />
                      </button>
                      <button type="button" disabled={chapterIndex >= chapters.length - 1} onClick={() => jumpToChapter(chapterIndex + 1, true)} className="rounded-lg p-1.5 hover:bg-white/10 disabled:opacity-35" title="Next">
                        <ChevronRight className="h-4 w-4" strokeWidth={1.65} />
                      </button>
                      <button type="button" onClick={handleReplayScene} className="rounded-lg p-1.5 hover:bg-white/10" title="Replay Scene">
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.65} />
                      </button>
                      <button type="button" onClick={onToggleMute} className="rounded-lg p-1.5 hover:bg-white/10" title="Mute (M)">
                        {isMuted ? <VolumeX className="h-4 w-4" strokeWidth={1.65} /> : <Volume2 className="h-4 w-4" strokeWidth={1.65} />}
                      </button>
                      <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#EADFD5] tabular-nums">
                        <RollingNumber value={fmtClock(currentElapsedMs)} />
                        <span className="opacity-65">/</span>
                        <span>{fmtClock(totalDurationMs)}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        onClick={onOpenAudioModal}
                        className="hidden max-w-[140px] items-center gap-1 truncate rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold text-[#E3A02E] hover:bg-white/20 lg:inline-flex"
                        title={`${voiceTierLabel} · ${activeVoiceName}`}
                      >
                        <Mic className="h-3 w-3 shrink-0" strokeWidth={1.65} />
                        <span className="truncate">
                          {voiceTierLabel === 'Real Recording'
                            ? 'Real Voice'
                            : voiceTierLabel === 'Cloud Neural'
                            ? 'Cloud Neural'
                            : activeVoiceName.replace(/Microsoft\s+/i, '').replace(/\s*Online\s*\(Natural\)\s*-\s*Hindi\s*\(India\)/i, ' · HI')}
                        </span>
                      </button>
                      <div className="inline-flex items-center rounded-lg bg-white/10 p-0.5" title="Subtitle language">
                        <Subtitles className="mx-1 hidden h-3 w-3 text-[#EADFD5]/80 sm:inline" strokeWidth={1.65} />
                        {(['hi', 'en', 'both'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSubtitleMode(m)}
                            className={`relative rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                              subtitleMode === m ? 'text-[#180E0A]' : 'text-[#EADFD5] hover:text-white'
                            }`}
                          >
                            {subtitleMode === m && (
                              <motion.span
                                layoutId="subtitle-mode-pill"
                                transition={SPRING_SNAP}
                                className="absolute inset-0 rounded-md bg-[#E3A02E]"
                              />
                            )}
                            <span className="relative z-10">{m === 'both' ? 'HI+EN' : m.toUpperCase()}</span>
                          </button>
                        ))}
                      </div>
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
        </motion.div>

        {/* MOBILE ACTIVE-SCENE COMPANION STRIP (< md) */}
        {mode === 'active' && playerMode === 'guided' && (activeChapter.kind === 'ingredients' || activeChapter.kind === 'step') && (
          <section className="mt-3 w-full max-w-[820px] rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-4 shadow-heirloom md:hidden">
            {activeChapter.kind === 'ingredients' && (
              <div className="space-y-3">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {recipe.ingredients.map((ing) => {
                    const applied = appliedAlternatives[ing.id];
                    const calc = applied
                      ? formatPairedMeasure({ ...applied, name: applied.title }, selectedVessel, scaleFactor)
                      : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                    return (
                      <button
                        key={ing.id}
                        type="button"
                        onClick={() => {
                          setManualIngId(ing.id);
                          setAddedIngs((p) => ({ ...p, [ing.id]: !p[ing.id] }));
                        }}
                        className={`flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left ${
                          ing.id === activeIngId ? 'border-[#C65D3B] bg-[#F8EBE4]' : 'border-[#E6DDD2] bg-[#FAF6F0]'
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
                        <div className="text-[11px] leading-tight">
                          <p className="max-w-[110px] truncate font-semibold text-[#201612]">{applied ? applied.title : ing.name}</p>
                          <p className="font-semibold text-[#264222] tabular-nums">{calc.metric} · {calc.household}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {focusedIngredient?.alternatives[0] && (() => {
                  const alt = focusedIngredient.alternatives[0];
                  const calc = formatPairedMeasure({ ...alt, name: alt.title }, selectedVessel, scaleFactor);
                  return (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DFB6A5] bg-[#F8EBE4]/65 px-3 py-2 text-[11.5px]">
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
              </div>
            )}

            {activeChapter.kind === 'step' && activeChapter.step && activeCoaching && (
              <div className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <RealPhotoPiP
                    imageKey={activeChapter.step.imageKey}
                    searchQuery={activeChapter.step.imageSearchQuery}
                    parentIngredientKey={activeChapter.step.parentIngredientKey || recipe.heroImageKey}
                    alt={activeChapter.step.title}
                    awsConfig={awsConfig}
                    className="aspect-[16/10] w-24 shrink-0 rounded-xl border-[#E6DDD2]"
                  />
                  <div className="min-w-0 flex-1 text-[12px]">
                    <p className="font-semibold text-[#201612]">{activeCoaching.checkpointPrompt}</p>
                    <p className="mt-1 text-[11px] text-[#5F534C]">{activeCoaching.microTipAnswer}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => jumpToChapter(chapterIndex + 1, true)} className="flex-1 rounded-xl bg-[#264222] py-1.5 text-[11.5px] font-semibold text-white">Yes, Next →</button>
                  <button type="button" onClick={() => { setStepTimerTotal((t) => t + 120); setStepTimerLeft((l) => l + 120); setStepTimerRunning(true); }} className="rounded-xl border border-[#E6DDD2] bg-[#FAF6F0] px-3 py-1.5 text-[11.5px] font-semibold text-[#201612]">Wait +2m</button>
                  <button type="button" onClick={() => { setIsPlaying(false); onPauseAudio(); setIsCheckPanOpen(true); }} className="rounded-xl bg-[#C65D3B] px-3 py-1.5 text-[11.5px] font-semibold text-white">Check Pan</button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* IDLE COMMAND BAR & QUICK-PICK CHIPS */}
        {mode === 'idle' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-4 w-full max-w-[820px]"
          >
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
                  <motion.button
                    key={dish.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING_SNAP}
                    onMouseEnter={() => setHoveredIdleDishId(dish.id)}
                    onMouseLeave={() => setHoveredIdleDishId(null)}
                    onClick={() => onOpenDish(dish)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DDD2] bg-[#FDFBF8] py-1 pr-2.5 pl-1 text-[11.5px] font-semibold text-[#201612] shadow-xs transition-colors hover:border-[#C65D3B] hover:bg-[#F8EBE4]/60"
                  >
                    {thumb?.url && (
                      <img src={thumb.url} alt={dish.name} className="h-5 w-5 rounded-full object-cover ring-1 ring-[#E6DDD2]" />
                    )}
                    <span>{dish.name}</span>
                    <span className="rounded-full bg-[#F4ECE2] px-1.5 py-0.5 text-[10px] font-bold text-[#C65D3B] tabular-nums">
                      {getPrepMinutes(dish)}m
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </main>

      {/* SLIDE-OVER FULL LIST DRAWER */}
      <AnimatePresence>
        {isDrawerOpen && mode === 'active' && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-[#201612]/38 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={DRAWER_SPRING}
              className="fixed top-0 right-0 z-50 flex h-full w-full max-w-[390px] flex-col border-l border-[#E6DDD2] bg-[#FAF6F0] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E6DDD2] px-5 py-4">
                <div>
                  <h2 className="font-editorial text-[20px] font-semibold text-[#201612]">
                    Full Ingredients &amp; Chapters
                  </h2>
                  <p className="text-[11.5px] text-[#6B5A4E] tabular-nums">
                    {addedCount}/{recipe.ingredients.length} added · {servings} srv · {selectedVessel.name}
                  </p>
                </div>
                <button type="button" onClick={() => setIsDrawerOpen(false)} className="rounded-lg p-1.5 text-[#5F534C] hover:bg-[#F4ECE2]">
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
                            <p className={`truncate text-[13px] font-semibold ${addedIngs[ing.id] ? 'text-[#8C7E74] line-through' : 'text-[#201612]'}`}>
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
                                appliedAlternatives[ing.id]?.id === alt.id ? 'bg-[#264222] text-white' : 'bg-[#F8EBE4] text-[#9E462A]'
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
                  <h3 className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">Jump to Chapter</h3>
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
                          idx === chapterIndex ? 'bg-[#264222] text-white' : 'bg-[#FDFBF8] text-[#201612] hover:bg-[#F4ECE2]'
                        }`}
                      >
                        <span className="truncate">{ch.title}</span>
                        <span className="ml-2 text-[10.5px] opacity-75 tabular-nums">{fmtClock(chapterStartMs[idx] || 0)}</span>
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
                    {copiedNotice === 'Copied List!' ? (
                      <StrokeCheckmark className="h-3.5 w-3.5 text-[#9AD28E]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.65} />
                    )}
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
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* REAL-VS-REAL CHECK MY PAN MODAL */}
      <AnimatePresence>
        {isCheckPanOpen && activeStep && (
          <motion.div
            key="check-pan-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
            className="fixed inset-0 z-50"
          >
            <CheckMyPanOverlay
              step={activeStep}
              nextMeasureText={nextMeasureText}
              awsConfig={awsConfig}
              onVerdictChime={(status) => onPlayChime(status === 'ready' ? 'verdict_ready' : 'verdict_wait')}
              onClose={() => setIsCheckPanOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
