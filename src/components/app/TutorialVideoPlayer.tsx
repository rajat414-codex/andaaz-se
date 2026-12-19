import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  List,
  LogOut,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  Sparkles,
  Subtitles,
  Timer,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import {
  AwsConfigState,
  CookingStep,
  DishRecipe,
  IngredientAlternative,
} from '../../types/cooking';
import { BartanVessel, formatPairedMeasure, VesselId } from '../../utils/measurements';
import { getCategoryFallbackPhoto, getVaultPhotoSync } from '../../services/mediaResolver';
import { RealPhotoPiP } from '../media/RealPhotoPiP';
import { MeraBartanBar } from '../player/MeraBartanBar';
import { CheckMyPanOverlay } from '../player/CheckMyPanOverlay';
import { BrandMark } from './BrandMark';

interface TutorialVideoPlayerProps {
  recipe: DishRecipe;
  selectedVessel: BartanVessel;
  servings: number;
  awsConfig: AwsConfigState;
  appliedAlternatives: Record<string, IngredientAlternative>;
  isAudioPlaying: boolean;
  isMuted: boolean;
  audioBlocked: boolean;
  audioProgress: number;
  speechAmplitude: number;
  activeVoiceName: string;
  onSelectVessel: (id: VesselId) => void;
  onChangeServings: (next: number) => void;
  onApplyAlternative: (ingId: string, alt: IngredientAlternative, speak?: boolean) => void;
  onPlaySceneNarration: (req: {
    key: string;
    assetKey: string;
    devanagari: string;
    hinglish: string;
    durationMs: number;
    onFinished?: () => void;
  }) => void;
  onPauseAudio: () => void;
  onResumeAudio: () => void;
  onStopAudio: () => void;
  onToggleMute: () => void;
  onSetPlaybackSpeed: (speed: number) => void;
  onPlayChime: (kind?: 'step_done' | 'verdict_ready' | 'verdict_wait' | 'dish_ready') => void;
  onOpenAudioModal: () => void;
  onExit: () => void;
  onCookAnother?: () => void;
}

type ChapterKind = 'intro' | 'ingredients' | 'step' | 'serve';

interface Chapter {
  id: string;
  index: number;
  kind: ChapterKind;
  shortLabel: string;
  title: string;
  durationMs: number;
  step?: CookingStep;
  stepIdx?: number;
}

function fmtClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TutorialVideoPlayer: React.FC<TutorialVideoPlayerProps> = ({
  recipe,
  selectedVessel,
  servings,
  awsConfig,
  appliedAlternatives,
  isAudioPlaying,
  isMuted,
  audioBlocked,
  audioProgress,
  speechAmplitude,
  activeVoiceName,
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
  onCookAnother,
}) => {
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);

  const [chapterIndex, setChapterIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [playbackSpeed, setPlaybackSpeedState] = useState<0.75 | 1 | 1.25>(1);
  const [subtitleMode, setSubtitleMode] = useState<'both' | 'hi' | 'en'>('both');
  const [playerMode, setPlayerMode] = useState<'guided' | 'youtube'>('guided');
  const [isTheater, setIsTheater] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCheckPanOpen, setIsCheckPanOpen] = useState(false);

  const [hoveredChapter, setHoveredChapter] = useState<Chapter | null>(null);
  const [hoverX, setHoverX] = useState(0);

  // Track active highlighted ingredient during Scene 1 & checklist ticks
  const [manualIngId, setManualIngId] = useState<string | null>(null);
  const [checkedIngs, setCheckedIngs] = useState<Record<string, boolean>>({});

  // Independent mini-timer inside Step 2..N
  const [stepTimerSec, setStepTimerSec] = useState(180);
  const [stepTimerRunning, setStepTimerRunning] = useState(false);

  // Local smooth progress for non-audio chapters (Scene 0 intro, final Serve)
  const [localChapterProgress, setLocalChapterProgress] = useState(0);
  const introTimerRef = useRef<number | null>(null);
  const autoAdvancedForChapterRef = useRef<number>(-1);
  const prevChapterRef = useRef<number>(-1);

  const scaleFactor = servings / Math.max(1, recipe.baseServings || 2);

  // Build clickable YouTube-style chapters: Intro → Ingredients → Steps 1..N → Serve
  const chapters: Chapter[] = useMemo(() => {
    const list: Chapter[] = [
      {
        id: 'intro',
        index: 0,
        kind: 'intro',
        shortLabel: 'Intro',
        title: `${recipe.name} — Intro`,
        durationMs: 3600,
      },
      {
        id: 'ingredients',
        index: 1,
        kind: 'ingredients',
        shortLabel: 'Ingredients',
        title: 'Ingredients & Smart Swaps',
        durationMs: Math.max(11500, recipe.ingredients.length * 2200),
      },
    ];
    recipe.steps.forEach((st, idx) => {
      list.push({
        id: st.id,
        index: list.length,
        kind: 'step',
        shortLabel: `Step ${st.stepNumber}`,
        title: `Step ${st.stepNumber}: ${st.title}`,
        durationMs: Math.max(7000, st.durationMs || 9000),
        step: st,
        stepIdx: idx,
      });
    });
    list.push({
      id: 'serve',
      index: list.length,
      kind: 'serve',
      shortLabel: 'Serve',
      title: 'Garma-Garam Taiyaar!',
      durationMs: 5000,
    });
    return list;
  }, [recipe]);

  const totalDurationMs = useMemo(
    () => chapters.reduce((acc, c) => acc + c.durationMs, 0),
    [chapters]
  );

  const chapterStartMs = useMemo(() => {
    const offsets: number[] = [];
    let sum = 0;
    for (const c of chapters) {
      offsets.push(sum);
      sum += c.durationMs;
    }
    return offsets;
  }, [chapters]);

  const activeChapter = chapters[chapterIndex] || chapters[0];

  // Reset player cleanly when dish changes
  useEffect(() => {
    setChapterIndex(0);
    setLocalChapterProgress(0);
    setManualIngId(null);
    setIsPlaying(true);
    setPlayerMode('guided');
    setIsCheckPanOpen(false);
    autoAdvancedForChapterRef.current = -1;
    prevChapterRef.current = -1;
  }, [recipe.id]);

  // Reset step mini-timer on step switch
  useEffect(() => {
    if (activeChapter.kind === 'step' && activeChapter.step) {
      const sensibleMins = Math.max(60, Math.round((activeChapter.step.durationMs || 8000) / 1000) * 20);
      setStepTimerSec(sensibleMins);
      setStepTimerRunning(false);
    }
  }, [activeChapter.id, activeChapter.kind, activeChapter.step]);

  useEffect(() => {
    if (!stepTimerRunning) return;
    const id = window.setInterval(() => {
      setStepTimerSec((prev) => {
        if (prev <= 1) {
          setStepTimerRunning(false);
          onPlayChime('verdict_ready');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [onPlayChime, stepTimerRunning]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const advanceChapter = useCallback(
    (nextIdx: number, playImmediately = true) => {
      const clamped = Math.max(0, Math.min(chapters.length - 1, nextIdx));
      autoAdvancedForChapterRef.current = -1;
      setLocalChapterProgress(0);
      setManualIngId(null);
      setIsCheckPanOpen(false);
      setChapterIndex(clamped);
      setIsPlaying(playImmediately);
      if (!playImmediately) {
        onStopAudio();
      }
    },
    [chapters.length, onStopAudio]
  );

  // Trigger chapter narration or timed Scene 0 / Serve animation
  const triggerChapterPlayback = useCallback(
    (ch: Chapter) => {
      if (ch.kind === 'intro' || ch.kind === 'serve') {
        onStopAudio();
        setLocalChapterProgress(0);
        if (ch.kind === 'serve') {
          onPlayChime('dish_ready');
        }
        return;
      }

      if (ch.kind === 'ingredients') {
        onPlaySceneNarration({
          key: `${recipe.id}:intro`,
          assetKey: recipe.introVoice.audioAssetKey,
          devanagari: recipe.introVoice.devanagari,
          hinglish: recipe.introVoice.hinglish,
          durationMs: ch.durationMs,
          onFinished: () => {
            if (autoAdvance && autoAdvancedForChapterRef.current !== ch.index) {
              autoAdvancedForChapterRef.current = ch.index;
              setChapterIndex((curr) =>
                curr === ch.index && curr < chapters.length - 1 ? curr + 1 : curr
              );
            }
          },
        });
        return;
      }

      if (ch.kind === 'step' && ch.step) {
        const st = ch.step;
        onPlaySceneNarration({
          key: `${recipe.id}:${st.id}`,
          assetKey: st.voice.audioAssetKey,
          devanagari: st.voice.devanagari,
          hinglish: st.voice.hinglish,
          durationMs: ch.durationMs,
          onFinished: () => {
            if (autoAdvance && autoAdvancedForChapterRef.current !== ch.index) {
              autoAdvancedForChapterRef.current = ch.index;
              onPlayChime('step_done');
              setChapterIndex((curr) =>
                curr === ch.index && curr < chapters.length - 1 ? curr + 1 : curr
              );
            }
          },
        });
      }
    },
    [autoAdvance, chapters.length, onPlayChime, onPlaySceneNarration, onStopAudio, recipe]
  );

  // Start chapter whenever chapterIndex changes while playing (and clean up on unmount)
  useEffect(() => {
    if (playerMode !== 'guided') {
      onStopAudio();
      return;
    }
    if (!isPlaying) return;
    if (prevChapterRef.current === chapterIndex) return;
    prevChapterRef.current = chapterIndex;
    triggerChapterPlayback(activeChapter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapter, chapterIndex, isPlaying, playerMode]);

  useEffect(() => {
    return () => {
      if (introTimerRef.current) window.clearInterval(introTimerRef.current);
      onStopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Local timer loop strictly for Scene 0 (Intro) & final Serve card
  useEffect(() => {
    if (introTimerRef.current) {
      window.clearInterval(introTimerRef.current);
      introTimerRef.current = null;
    }
    if (
      playerMode !== 'guided' ||
      !isPlaying ||
      (activeChapter.kind !== 'intro' && activeChapter.kind !== 'serve')
    ) {
      return;
    }

    const tickMs = 50;
    const stepDelta = (tickMs * playbackSpeed) / activeChapter.durationMs;
    introTimerRef.current = window.setInterval(() => {
      setLocalChapterProgress((prev) => {
        const next = Math.min(1, prev + stepDelta);
        if (next >= 1) {
          if (introTimerRef.current) window.clearInterval(introTimerRef.current);
          if (activeChapter.kind === 'intro' && autoAdvance) {
            window.setTimeout(() => {
              setChapterIndex((curr) => (curr === 0 ? 1 : curr));
            }, 80);
          } else if (activeChapter.kind === 'serve') {
            setIsPlaying(false);
          }
        }
        return next;
      });
    }, tickMs);

    return () => {
      if (introTimerRef.current) {
        window.clearInterval(introTimerRef.current);
        introTimerRef.current = null;
      }
    };
  }, [activeChapter.durationMs, activeChapter.kind, autoAdvance, isPlaying, playbackSpeed, playerMode]);

  const effectiveChapterProgress =
    activeChapter.kind === 'intro' || activeChapter.kind === 'serve'
      ? localChapterProgress
      : Math.max(0, Math.min(1, audioProgress));

  const currentElapsedMs =
    (chapterStartMs[chapterIndex] || 0) +
    effectiveChapterProgress * activeChapter.durationMs;

  // Determine which ingredient is actively spoken/highlighted during Scene 1
  const syncedIngIdx = useMemo(() => {
    if (activeChapter.kind !== 'ingredients') return 0;
    const count = Math.max(1, recipe.ingredients.length);
    return Math.min(count - 1, Math.floor(effectiveChapterProgress * count));
  }, [activeChapter.kind, effectiveChapterProgress, recipe.ingredients.length]);

  const activeIngId =
    manualIngId || recipe.ingredients[syncedIngIdx]?.id || recipe.ingredients[0]?.id || '';
  const focusedIngredient =
    recipe.ingredients.find((i) => i.id === activeIngId) || recipe.ingredients[0];

  // Resolve full-bleed real stage background photograph (always real, zero blank boxes)
  const bgPhotoUrl = useMemo(() => {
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
    const heroVault = getVaultPhotoSync(recipe.heroImageKey, '');
    if (heroVault?.url && activeChapter.kind !== 'step') return heroVault.url;
    return getCategoryFallbackPhoto(`${key} ${query}`).url || '/photos/indian-cuisine.jpg';
  }, [activeChapter, awsConfig.cloudFrontMediaUrl, recipe.heroImageKey, recipe.imageSearchQuery]);

  // Active subtitle lines for current chapter
  const subtitleLines = useMemo(() => {
    if (activeChapter.kind === 'intro') {
      return {
        hi: recipe.hindiName,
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

  const handleTogglePlayPause = () => {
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
      if (activeChapter.kind === 'intro' || activeChapter.kind === 'serve') {
        if (localChapterProgress >= 0.99) {
          setLocalChapterProgress(0);
        }
      } else if (isAudioPlaying || audioProgress > 0.02) {
        onResumeAudio();
      } else {
        prevChapterRef.current = -1;
      }
    }
  };

  const handleReplayScene = () => {
    setPlayerMode('guided');
    autoAdvancedForChapterRef.current = -1;
    setLocalChapterProgress(0);
    setIsPlaying(true);
    prevChapterRef.current = chapterIndex;
    triggerChapterPlayback(activeChapter);
  };

  const handleCycleSpeed = () => {
    const order: (0.75 | 1 | 1.25)[] = [0.75, 1, 1.25];
    const next = order[(order.indexOf(playbackSpeed) + 1) % order.length];
    setPlaybackSpeedState(next);
    onSetPlaybackSpeed(next);
  };

  const handleToggleFullscreen = () => {
    const el = playerWrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => setIsTheater((v) => !v));
    } else {
      void document.exitFullscreen?.();
    }
  };

  const activeStep = activeChapter.kind === 'step' ? activeChapter.step : recipe.steps[0];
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

  const stepActiveIngredients = useMemo(() => {
    if (activeChapter.kind !== 'step' || !activeChapter.step) return [];
    const ids = activeChapter.step.ingredientIdsUsed || [];
    const matched = recipe.ingredients.filter((i) => ids.includes(i.id));
    return (matched.length ? matched : recipe.ingredients).slice(0, 3);
  }, [activeChapter, recipe.ingredients]);

  const sourceBadge =
    recipe.sourceType === 'smart_local'
      ? 'Smart Local Mode'
      : recipe.sourceType === 'themealdb'
      ? 'TheMealDB Live'
      : recipe.sourceType === 'aws_lambda'
      ? 'AWS Lambda Live'
      : 'Verified Recipe';

  const ytSearchQuery = encodeURIComponent(`${recipe.name} recipe hindi`);
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${ytSearchQuery}`;
  const ytEmbedUrl = `https://www.youtube-nocookie.com/embed?listType=search&list=${ytSearchQuery}&rel=0`;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#201612]">
      {/* TOP SLIM BAR (Outside/Above Player) */}
      <header className="sticky top-0 z-30 border-b border-[#E6DDD2] bg-[#FAF6F0]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark showHindi={false} onClick={onExit} />
            <div className="hidden h-6 w-px bg-[#E6DDD2] sm:block" />
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="font-editorial truncate text-[17px] font-semibold text-[#201612] sm:text-[19px]">
                {recipe.name}
              </h1>
              <span className="hidden shrink-0 rounded-full bg-[#F4ECE2] px-2 py-0.5 text-[10px] font-semibold text-[#6F5E52] md:inline">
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
              onClick={() => setIsDrawerOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold transition ${
                isDrawerOpen
                  ? 'border-[#264222] bg-[#264222] text-white'
                  : 'border-[#E6DDD2] bg-[#FDFBF8] text-[#201612] hover:border-[#C65D3B]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Full List</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onPauseAudio();
                setIsCheckPanOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C65D3B] px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-[#AE4B2C]"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Check My Pan</span>
            </button>

            <button
              type="button"
              onClick={onOpenAudioModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-1.5 text-[11.5px] font-semibold text-[#201612] hover:border-[#C65D3B]"
              title={activeVoiceName}
            >
              <Mic className="h-3.5 w-3.5 text-[#C65D3B]" />
              <span className="hidden xl:inline">Audio &amp; AWS</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onStopAudio();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-1.5 text-[11.5px] font-semibold text-[#201612] hover:border-[#C65D3B]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* CENTERED SINGLE-SCREEN 16:9 TUTORIAL VIDEO PLAYER */}
      <main className="flex flex-1 flex-col items-center justify-center px-3 py-3 sm:px-6 sm:py-4">
        <div
          ref={playerWrapperRef}
          className={`relative w-full overflow-hidden rounded-2xl border border-[#3B2A22]/55 bg-[#1B120D] shadow-[0_24px_60px_-20px_rgba(42,27,21,0.55)] transition-all duration-300 ${
            isTheater || isFullscreen
              ? 'max-w-[1440px] rounded-xl'
              : 'max-w-[1160px]'
          }`}
        >
          {/* LOCKED 16:9 VIDEO STAGE */}
          <div className="relative aspect-video w-full overflow-hidden bg-[#1B120D]">
            {playerMode === 'youtube' ? (
              <div className="relative h-full w-full bg-[#120C09]">
                <iframe
                  title={`${recipe.name} YouTube Tutorial`}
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
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1A120E]/88 px-3 py-1.5 text-[11.5px] font-semibold text-[#FAF6F0] backdrop-blur-sm hover:bg-[#C65D3B]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open on YouTube</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setPlayerMode('guided');
                      setIsPlaying(true);
                      prevChapterRef.current = -1;
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#264222] px-3.5 py-1.5 text-[11.5px] font-semibold text-white shadow-md hover:bg-[#1C3119]"
                  >
                    <span>Back to Guided Tutorial</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Full-Bleed Animated Real Visual Background */}
                <AnimatePresence mode="wait">
                  <motion.img
                    key={`${activeChapter.id}-${bgPhotoUrl}`}
                    src={bgPhotoUrl}
                    alt={activeChapter.title}
                    initial={{ opacity: 0.25 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0.2 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className={`absolute inset-0 h-full w-full object-cover ${
                      isPlaying ? 'animate-ken-burns' : 'animate-ken-burns-paused'
                    }`}
                  />
                </AnimatePresence>

                {/* Warm Studio Culinary Vignette & Side Text Scrims (Unboxed Legibility) */}
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(24,15,10,0.18)_0%,rgba(22,13,9,0.72)_100%)]" />
                <div className="pointer-events-none absolute inset-y-0 left-0 w-[44%] bg-gradient-to-r from-[#18100C]/88 via-[#18100C]/55 to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-[42%] bg-gradient-to-l from-[#18100C]/86 via-[#18100C]/50 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[40%] bg-gradient-to-t from-[#160E0A]/95 via-[#160E0A]/62 to-transparent" />

                {/* Subtle Culinary Steam Shimmer during Active Cooking Steps */}
                {activeChapter.kind === 'step' && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-[26%] flex justify-center gap-12 overflow-hidden">
                    {[0, 1.8, 3.4].map((delaySec) => (
                      <div
                        key={delaySec}
                        style={{ animationDelay: `${delaySec}s` }}
                        className="animate-steam h-28 w-20 rounded-full bg-[#FAF6F0]/22 blur-2xl"
                      />
                    ))}
                  </div>
                )}

                {/* TOP-LEFT & TOP-RIGHT IN-FRAME OVERLAYS */}
                <div className="absolute inset-x-4 top-3 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:top-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1B120D]/72 px-3 py-1 text-[11px] font-semibold text-[#FAF6F0] ring-1 ring-white/15 backdrop-blur-sm">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
                      {activeChapter.kind === 'intro' && 'Intro'}
                      {activeChapter.kind === 'ingredients' && 'Scene 1 · Ingredients & Swaps'}
                      {activeChapter.kind === 'step' && activeChapter.step &&
                        `Step ${activeChapter.step.stepNumber} of ${recipe.steps.length} · ${activeChapter.step.title}`}
                      {activeChapter.kind === 'serve' && 'Ready to Serve'}
                    </span>

                    {activeChapter.kind === 'step' && (
                      <button
                        type="button"
                        onClick={() => setStepTimerRunning((r) => !r)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 backdrop-blur-sm transition ${
                          stepTimerRunning
                            ? 'bg-[#C65D3B] text-white ring-[#DFB6A5]/40'
                            : 'bg-[#1B120D]/72 text-[#FAF6F0] ring-white/15 hover:bg-[#2A1B15]'
                        }`}
                        title="Toggle step countdown timer"
                      >
                        <Timer className="h-3 w-3" />
                        <span className="tabular-nums">
                          {fmtClock(stepTimerSec * 1000)}
                        </span>
                        {stepTimerRunning ? (
                          <Pause className="h-2.5 w-2.5" />
                        ) : (
                          <Play className="h-2.5 w-2.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Mode Switcher: Guided Tutorial | Real YouTube Ref */}
                  <div className="inline-flex items-center rounded-full bg-[#1B120D]/78 p-0.5 ring-1 ring-white/15 backdrop-blur-sm">
                    <button
                      type="button"
                      onClick={() => setPlayerMode('guided')}
                      className="rounded-full bg-[#C65D3B] px-2.5 py-1 text-[10.5px] font-semibold text-white"
                    >
                      Guided Tutorial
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
                      <span>Real YouTube Ref</span>
                    </button>
                  </div>
                </div>

                {/* ================= SCENE 0: INTRO TITLE CARD ================= */}
                {activeChapter.kind === 'intro' && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <motion.p
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4 }}
                      className="text-[11px] font-bold tracking-[0.2em] text-[#F1A384] uppercase"
                    >
                      ANDAAZ SE · EXACT + GHAR KA NAAP
                    </motion.p>
                    <motion.h2
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45, delay: 0.08 }}
                      className="font-editorial mt-2 text-[34px] leading-tight font-semibold text-[#FAF6F0] drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)] sm:text-[54px]"
                    >
                      {recipe.name}
                    </motion.h2>
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.16 }}
                      className="font-hindi mt-1 text-[16px] text-[#F6E6D4] sm:text-[19px]"
                    >
                      {recipe.hindiName}
                    </motion.p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-[12px] font-semibold text-[#FAF6F0]/90">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1B120D]/60 px-3 py-1 backdrop-blur-xs">
                        <Clock className="h-3.5 w-3.5 text-[#E8B15E]" />
                        {recipe.prepMinutes || parseInt(recipe.prepTime, 10) || 20} mins
                      </span>
                      <span className="rounded-full bg-[#1B120D]/60 px-3 py-1 backdrop-blur-xs">
                        {servings} servings · {selectedVessel.name}
                      </span>
                      <span className="rounded-full bg-[#1B120D]/60 px-3 py-1 backdrop-blur-xs">
                        {recipe.ingredients.length} ingredients · {recipe.steps.length} steps
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => advanceChapter(1, true)}
                      className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#C65D3B] px-5 py-2 text-[13px] font-semibold text-white shadow-lg transition hover:bg-[#AE4B2C]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Start Ingredients</span>
                    </button>
                  </div>
                )}

                {/* ================= SCENE 1: FLOATING UNBOXED INGREDIENTS & SWAPS ================= */}
                {activeChapter.kind === 'ingredients' && (
                  <div className="absolute inset-x-4 top-13 bottom-24 z-10 grid grid-cols-1 gap-4 sm:inset-x-6 md:grid-cols-[1.15fr_0.85fr]">
                    {/* LEFT: Unboxed Sequential Floating Ingredient Lines + Crisp 40px Real Thumbnails */}
                    <div className="flex flex-col justify-center overflow-hidden pr-2">
                      <p className="mb-1.5 text-[10px] font-bold tracking-[0.16em] text-[#E8B15E] uppercase drop-shadow">
                        What You Need · {servings} Servings
                      </p>
                      <ul className="space-y-1.5 overflow-y-auto pr-1">
                        {recipe.ingredients.map((ing, idx) => {
                          const applied = appliedAlternatives[ing.id];
                          const isCurrent = ing.id === activeIngId;
                          const visible = idx <= Math.max(syncedIngIdx + 1, 3) || !isPlaying;
                          const calc = applied
                            ? formatPairedMeasure(
                                { ...applied, name: applied.title },
                                selectedVessel,
                                scaleFactor
                              )
                            : formatPairedMeasure(ing, selectedVessel, scaleFactor);

                          return (
                            <motion.li
                              key={ing.id}
                              initial={{ opacity: 0, x: -12 }}
                              animate={{
                                opacity: visible ? (isCurrent ? 1 : 0.78) : 0.28,
                                x: 0,
                              }}
                              transition={{ duration: 0.32 }}
                            >
                              <button
                                type="button"
                                onMouseEnter={() => setManualIngId(ing.id)}
                                onClick={() => setManualIngId(ing.id)}
                                className={`flex w-full items-center gap-2.5 rounded-lg py-1 pr-2 text-left transition ${
                                  isCurrent ? 'pl-1.5' : 'pl-0 hover:opacity-100'
                                }`}
                              >
                                {isCurrent && (
                                  <span className="h-7 w-[3px] shrink-0 rounded-full bg-[#E8B15E]" />
                                )}
                                <RealPhotoPiP
                                  imageKey={applied?.imageKey || ing.imageKey}
                                  searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                  parentIngredientKey={recipe.heroImageKey}
                                  alt={applied ? applied.title : ing.name}
                                  awsConfig={awsConfig}
                                  className={`h-9 w-9 shrink-0 rounded-lg sm:h-10 sm:w-10 ${
                                    isCurrent ? 'border-[#E8B15E]/90 ring-1 ring-[#E8B15E]/40' : 'border-white/30'
                                  }`}
                                />
                                <div className="min-w-0 flex-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                                  <p
                                    className={`truncate text-[12.5px] leading-tight sm:text-[13.5px] ${
                                      isCurrent ? 'font-bold text-[#FFF7E6]' : 'font-semibold text-[#FAF6F0]/92'
                                    }`}
                                  >
                                    {applied ? applied.title : ing.name}
                                  </p>
                                  <p
                                    className={`truncate text-[11px] font-semibold sm:text-[11.5px] ${
                                      isCurrent ? 'text-[#F5C56B]' : 'text-[#EADFD5]/90'
                                    }`}
                                  >
                                    {calc.metric} · {calc.household}
                                  </p>
                                </div>
                              </button>
                            </motion.li>
                          );
                        })}
                      </ul>
                    </div>

                    {/* RIGHT: Unboxed Floating Swap Cue Synced to Active/Hovered Ingredient */}
                    <div className="hidden flex-col justify-center pl-4 text-right md:flex">
                      {focusedIngredient && focusedIngredient.alternatives[0] && (
                        <motion.div
                          key={focusedIngredient.id}
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.28 }}
                          className="ml-auto max-w-[330px] drop-shadow-[0_2px_8px_rgba(0,0,0,0.92)]"
                        >
                          <p className="inline-flex items-center justify-end gap-1.5 text-[10px] font-bold tracking-[0.16em] text-[#F1A384] uppercase">
                            <Repeat2 className="h-3 w-3" />
                            <span>Missing {focusedIngredient.name.split('(')[0].trim()}?</span>
                          </p>
                          {focusedIngredient.alternatives.slice(0, 1).map((alt) => {
                            const isApplied =
                              appliedAlternatives[focusedIngredient.id]?.id === alt.id;
                            const altCalc = formatPairedMeasure(
                              { ...alt, name: alt.title },
                              selectedVessel,
                              scaleFactor
                            );
                            return (
                              <div key={alt.id} className="mt-2">
                                <div className="flex items-center justify-end gap-2.5">
                                  <div>
                                    <p className="font-editorial text-[19px] leading-snug font-semibold text-[#FFF7E6]">
                                      → {alt.title}
                                    </p>
                                    <p className="text-[12px] font-semibold text-[#F5C56B]">
                                      {altCalc.metric} · {altCalc.household}
                                    </p>
                                  </div>
                                  <RealPhotoPiP
                                    imageKey={alt.imageKey || focusedIngredient.imageKey}
                                    searchQuery={alt.imageSearchQuery}
                                    parentIngredientKey={focusedIngredient.imageKey}
                                    alt={alt.title}
                                    awsConfig={awsConfig}
                                    className="h-11 w-11 shrink-0 rounded-xl border-[#F5C56B]/60"
                                  />
                                </div>
                                <p className="mt-2 text-[12px] leading-relaxed text-[#FAF6F0]/90">
                                  {alt.stepAdaptation}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => onApplyAlternative(focusedIngredient.id, alt, true)}
                                  className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-semibold transition ${
                                    isApplied
                                      ? 'bg-[#264222] text-white ring-1 ring-[#78A66E]'
                                      : 'bg-[#C65D3B]/92 text-white hover:bg-[#AE4B2C]'
                                  }`}
                                >
                                  <Check className="h-3 w-3" />
                                  <span>{isApplied ? 'Swap Active' : 'Use Swap'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </motion.div>
                      )}
                    </div>
                  </div>
                )}

                {/* ================= SCENE 2..N: DETAILED COOKING STEP OVERLAY ================= */}
                {activeChapter.kind === 'step' && activeChapter.step && (
                  <div className="absolute inset-x-4 top-14 bottom-24 z-10 grid grid-cols-1 gap-4 sm:inset-x-6 md:grid-cols-[1fr_1fr]">
                    {/* LEFT: Only Active Step's 1–3 Ingredients (Unboxed, Reflecting Active Swaps) */}
                    <div className="flex flex-col justify-center">
                      <p className="text-[10px] font-bold tracking-[0.16em] text-[#E8B15E] uppercase drop-shadow">
                        Add in This Step
                      </p>
                      <ul className="mt-2 space-y-2.5">
                        {stepActiveIngredients.map((ing) => {
                          const applied = appliedAlternatives[ing.id];
                          const calc = applied
                            ? formatPairedMeasure(
                                { ...applied, name: applied.title },
                                selectedVessel,
                                scaleFactor
                              )
                            : formatPairedMeasure(ing, selectedVessel, scaleFactor);
                          return (
                            <motion.li
                              key={ing.id}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.3 }}
                              className="flex items-center gap-3 drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]"
                            >
                              <RealPhotoPiP
                                imageKey={applied?.imageKey || ing.imageKey}
                                searchQuery={applied?.imageSearchQuery || ing.imageSearchQuery}
                                parentIngredientKey={recipe.heroImageKey}
                                alt={applied ? applied.title : ing.name}
                                awsConfig={awsConfig}
                                className="h-11 w-11 shrink-0 rounded-xl border-white/40"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-[13.5px] font-bold text-[#FFF8EE]">
                                  {applied ? applied.title : ing.name}
                                  {applied && (
                                    <span className="ml-1.5 rounded-full bg-[#264222] px-1.5 py-0.5 text-[9px] font-semibold text-[#D6F0CE]">
                                      Swapped
                                    </span>
                                  )}
                                </p>
                                <p className="text-[12px] font-semibold text-[#F5C56B]">
                                  {calc.metric} · {calc.household}
                                </p>
                              </div>
                            </motion.li>
                          );
                        })}
                      </ul>
                    </div>

                    {/* RIGHT: Unboxed Visual Checkpoint + Check My Pan Trigger */}
                    <div className="hidden flex-col items-end justify-center text-right md:flex">
                      <div className="max-w-[330px] drop-shadow-[0_2px_8px_rgba(0,0,0,0.94)]">
                        <p className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] text-[#F1A384] uppercase">
                          <Eye className="h-3 w-3" />
                          <span>Visual Checkpoint</span>
                        </p>
                        <p className="font-editorial mt-1.5 text-[20px] leading-snug font-semibold text-[#FFF8EE]">
                          {activeChapter.step.visualCue.label}
                        </p>
                        <p className="font-hindi mt-1 text-[12px] text-[#F5DFC6]">
                          {activeChapter.step.visualCue.hindiLabel}
                        </p>
                        <p className="mt-2 text-[11.5px] leading-relaxed text-[#EADFD5]/90">
                          {activeChapter.step.visualCue.checkpointText}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            onPauseAudio();
                            setIsCheckPanOpen(true);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#C65D3B] px-3.5 py-1.5 text-[11.5px] font-semibold text-white shadow-lg transition hover:bg-[#AE4B2C]"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>Check My Pan</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ================= FINAL SERVE SCREEN ================= */}
                {activeChapter.kind === 'serve' && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 pb-20 text-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#264222]/90 px-3.5 py-1 text-[11px] font-semibold text-[#E8F6E3]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Cooking Complete</span>
                    </span>
                    <h2 className="font-editorial mt-3 text-[34px] leading-tight font-semibold text-[#FFF8EE] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] sm:text-[48px]">
                      Garma-garam taiyaar!
                    </h2>
                    <p className="mt-1.5 text-[14px] text-[#F5DFC6]">
                      {recipe.name} ({servings} servings) is ready to plate and enjoy.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => advanceChapter(0, true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#C65D3B] px-5 py-2 text-[13px] font-semibold text-white shadow-md hover:bg-[#AE4B2C]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Replay Tutorial</span>
                      </button>
                      <button
                        type="button"
                        onClick={onCookAnother || onExit}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#FDFBF8] px-5 py-2 text-[13px] font-semibold text-[#201612] hover:bg-[#F4ECE2]"
                      >
                        <span>Cook Another Dish</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* ================= BOTTOM YOUTUBE-STYLE PLAYER CHROME ================= */}
                <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col px-3 pt-2 pb-2 sm:px-5 sm:pb-2.5">
                  {/* Live Subtitles Strip with Pulsing Waveform */}
                  <div className="mb-2 flex items-end justify-center gap-2.5 px-2 text-center">
                    <div className="inline-flex max-w-[92%] flex-col items-center rounded-lg bg-[#120C08]/72 px-3 py-1 backdrop-blur-xs">
                      <div className="flex items-center gap-2">
                        <div className="flex h-3 items-end gap-[2px]">
                          {[0.55, 1, 0.72].map((mult, idx) => (
                            <span
                              key={idx}
                              className="w-[2px] rounded-full bg-[#E8B15E] transition-all duration-75"
                              style={{
                                height: `${
                                  isAudioPlaying && !isMuted
                                    ? Math.max(25, Math.min(100, speechAmplitude * mult * 100))
                                    : 24
                                }%`,
                              }}
                            />
                          ))}
                        </div>
                        {(subtitleMode === 'both' || subtitleMode === 'hi') && (
                          <p className="font-hindi line-clamp-1 text-[12px] font-medium text-[#FFF8EE] sm:text-[13.5px]">
                            {subtitleLines.hi}
                          </p>
                        )}
                      </div>
                      {(subtitleMode === 'both' || subtitleMode === 'en') && (
                        <p className="line-clamp-1 text-[10.5px] text-[#E6D7C8] sm:text-[11.5px]">
                          {subtitleLines.en}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Interactive Chaptered Timeline Scrubber */}
                  <div
                    className="group/bar relative mb-2 flex h-3 cursor-pointer items-center gap-[3px]"
                    onMouseLeave={() => setHoveredChapter(null)}
                  >
                    {hoveredChapter && (
                      <div
                        style={{ left: `${Math.min(86, Math.max(8, hoverX))}%` }}
                        className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-[#1A120E]/95 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-[#FAF6F0] ring-1 ring-white/15"
                      >
                        {hoveredChapter.shortLabel} · {hoveredChapter.title.replace(/^Step \d+:\s*/, '')}
                      </div>
                    )}
                    {chapters.map((ch, idx) => {
                      const flexWeight = Math.max(0.6, ch.durationMs / totalDurationMs);
                      const fill =
                        idx < chapterIndex
                          ? 100
                          : idx === chapterIndex
                          ? Math.round(effectiveChapterProgress * 100)
                          : 0;
                      return (
                        <div
                          key={ch.id}
                          style={{ flexGrow: flexWeight }}
                          onMouseMove={(e) => {
                            const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
                            if (parentRect) {
                              setHoverX(((e.clientX - parentRect.left) / parentRect.width) * 100);
                            }
                            setHoveredChapter(ch);
                          }}
                          onClick={() => advanceChapter(idx, true)}
                          className="relative h-1.5 overflow-hidden rounded-full bg-white/25 transition-all group-hover/bar:h-2"
                        >
                          <div
                            className="h-full rounded-full bg-[#C65D3B] transition-[width] duration-100"
                            style={{ width: `${fill}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Control Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#FAF6F0]">
                    <div className="flex items-center gap-1 sm:gap-2">
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#C65D3B] text-white transition hover:bg-[#AE4B2C]"
                        title={isPlaying ? 'Pause' : 'Play'}
                      >
                        {isPlaying ? (
                          <Pause className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={chapterIndex === 0}
                        onClick={() => advanceChapter(chapterIndex - 1, true)}
                        className="rounded-lg p-1.5 text-[#FAF6F0]/90 hover:bg-white/10 disabled:opacity-35"
                        title="Previous Scene"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        disabled={chapterIndex >= chapters.length - 1}
                        onClick={() => advanceChapter(chapterIndex + 1, true)}
                        className="rounded-lg p-1.5 text-[#FAF6F0]/90 hover:bg-white/10 disabled:opacity-35"
                        title="Next Scene"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={handleReplayScene}
                        className="rounded-lg p-1.5 text-[#FAF6F0]/90 hover:bg-white/10"
                        title={audioBlocked ? 'Browser paused audio — click to replay' : 'Replay Scene'}
                      >
                        <RotateCcw className={`h-3.5 w-3.5 ${audioBlocked ? 'text-[#F1A384]' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={onToggleMute}
                        className="rounded-lg p-1.5 text-[#FAF6F0]/90 hover:bg-white/10"
                        title={isMuted ? 'Unmute Hindi Voice' : 'Mute'}
                      >
                        {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      </button>

                      <span className="ml-1 text-[11px] font-medium text-[#EADFD5] tabular-nums">
                        {fmtClock(currentElapsedMs)} / {fmtClock(totalDurationMs)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSubtitleMode((m) =>
                            m === 'both' ? 'hi' : m === 'hi' ? 'en' : 'both'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-semibold text-[#FAF6F0] hover:bg-white/20"
                        title="Toggle subtitle language"
                      >
                        <Subtitles className="h-3 w-3" />
                        <span>{subtitleMode === 'both' ? 'HI+EN' : subtitleMode.toUpperCase()}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCycleSpeed}
                        className="rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-semibold text-[#FAF6F0] tabular-nums hover:bg-white/20"
                        title="Playback speed"
                      >
                        {playbackSpeed}x
                      </button>

                      <button
                        type="button"
                        onClick={() => setAutoAdvance((a) => !a)}
                        className={`hidden rounded-lg px-2 py-1 text-[10.5px] font-semibold transition sm:inline ${
                          autoAdvance
                            ? 'bg-[#264222] text-[#E8F6E3]'
                            : 'bg-white/10 text-[#C8B9AB]'
                        }`}
                        title="Auto-advance chapters after narration finishes"
                      >
                        Auto {autoAdvance ? 'ON' : 'OFF'}
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleFullscreen}
                        className="rounded-lg p-1.5 text-[#FAF6F0]/90 hover:bg-white/10"
                        title={isFullscreen ? 'Exit Fullscreen' : 'Theater / Fullscreen'}
                      >
                        {isFullscreen ? (
                          <Minimize2 className="h-4 w-4" />
                        ) : (
                          <Maximize2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      {/* OPTIONAL COLLAPSIBLE FULL-LIST SIDE DRAWER (Does NOT replace 16:9 player) */}
      <AnimatePresence>
        {isDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-[#201612]/35 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.24 }}
              className="fixed top-0 right-0 z-50 flex h-full w-full max-w-[390px] flex-col border-l border-[#E6DDD2] bg-[#FAF6F0] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E6DDD2] px-5 py-4">
                <div>
                  <h2 className="font-editorial text-[20px] font-semibold text-[#201612]">
                    Full Ingredients &amp; Chapters
                  </h2>
                  <p className="text-[11.5px] text-[#6B5A4E]">
                    {servings} servings · {selectedVessel.name}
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

              <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
                <div>
                  <h3 className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
                    Ingredients ({recipe.ingredients.length})
                  </h3>
                  <ul className="mt-2.5 space-y-2.5">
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
                      const firstAlt = ing.alternatives[0];
                      return (
                        <li
                          key={ing.id}
                          className="rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] p-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setCheckedIngs((p) => ({ ...p, [ing.id]: !p[ing.id] }))
                              }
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
                                  checked ? 'text-[#8C7E74] line-through' : 'text-[#201612]'
                                }`}
                              >
                                {applied ? applied.title : ing.name}
                              </p>
                              <p className="text-[11.5px] font-semibold text-[#264222]">
                                {calc.metric} · {calc.household}
                              </p>
                            </div>
                          </div>
                          {firstAlt && (
                            <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#EFE6DA] pt-1.5 text-[11px]">
                              <span className="truncate text-[#6B5A4E]">
                                Swap: <strong>{firstAlt.title}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => onApplyAlternative(ing.id, firstAlt, true)}
                                className={`shrink-0 rounded-full px-2.5 py-0.5 font-semibold ${
                                  applied?.id === firstAlt.id
                                    ? 'bg-[#264222] text-white'
                                    : 'bg-[#F8EBE4] text-[#9E462A] hover:bg-[#F1DDD2]'
                                }`}
                              >
                                {applied?.id === firstAlt.id ? 'Active' : 'Use Swap'}
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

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
                          advanceChapter(idx, true);
                          setIsDrawerOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[12.5px] font-semibold transition ${
                          idx === chapterIndex
                            ? 'bg-[#264222] text-white'
                            : 'bg-[#FDFBF8] text-[#201612] hover:bg-[#F4ECE2]'
                        }`}
                      >
                        <span className="truncate">{ch.title}</span>
                        <span className="ml-2 shrink-0 text-[10.5px] opacity-75 tabular-nums">
                          {fmtClock(chapterStartMs[idx] || 0)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* REAL-VS-REAL CHECK MY PAN MODAL */}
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
