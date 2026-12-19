import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  LogOut,
  MessageSquareQuote,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { audioController } from '../../services/audioController';
import { AppRoute, HeirloomRecipe } from '../../types/heirloom';
import { BrandMark } from './BrandMark';

interface CookingModePageProps {
  recipe: HeirloomRecipe;
  onNavigate: (next: AppRoute) => void;
}

export const CookingModePage: React.FC<CookingModePageProps> = ({ recipe, onNavigate }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [checkedIngs, setCheckedIngs] = useState<Record<string, boolean>>({
    [recipe.ingredients[0]?.id || '']: true,
  });

  const step = recipe.steps[stepIdx] || recipe.steps[0];
  const nextStep = recipe.steps[stepIdx + 1];

  // Timer state synced cleanly to active step duration
  const [secondsLeft, setSecondsLeft] = useState(step.timerSeconds);
  const [timerRunning, setTimerRunning] = useState(false);

  // Voice instruction playback wired directly to our broadcast-clear audioController.js
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    setSecondsLeft(step.timerSeconds);
    setTimerRunning(false);
    audioController.stop();
    setIsSpeaking(false);
  }, [step.id, step.timerSeconds]);

  useEffect(() => {
    return () => {
      audioController.stop();
    };
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          audioController.playKitchenChime('verdict_ready');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const pct = Math.max(
    Math.round(((stepIdx + 1) / Math.max(1, recipe.steps.length)) * 100),
    0
  );

  const fmtTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const handleToggleVoice = () => {
    audioController.unlock();
    if (isSpeaking) {
      audioController.stop();
      setIsSpeaking(false);
      return;
    }
    void audioController.playScene({
      audioUrl: '',
      textDevanagari: step.hindiVoice,
      textHinglish: step.hinglishVoice,
      fallbackDurationMs: 8000,
      preferredVoiceURI: undefined,
      speechRate: 0.94,
      onStart: () => setIsSpeaking(true),
      onProgress: () => {},
      onAmplitude: () => {},
      onViseme: () => {},
      onEmphasis: () => {},
      onVoiceLabel: () => {},
      onEnd: () => setIsSpeaking(false),
      onBlocked: () => setIsSpeaking(false),
    });
  };

  const handleExit = () => {
    audioController.stop();
    onNavigate({ view: 'recipe', recipeId: recipe.id });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#201612]">
      {/* Minimal Distraction-Free Cooking Mode Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E6DDD2] bg-[#FAF6F0]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <BrandMark onClick={handleExit} />

          <div className="hidden items-center gap-3 md:flex">
            <h1 className="font-editorial text-[19px] font-semibold text-[#201612]">
              {recipe.title}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F8EBE4] px-3 py-1 text-[11.5px] font-semibold text-[#C65D3B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
              <span>Cooking Mode</span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3.5 py-2 text-[12.5px] font-semibold text-[#201612] transition hover:border-[#C65D3B]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Exit Cooking Mode</span>
          </button>
        </div>
      </header>

      {/* Main Split Cooking Workspace */}
      <main className="mx-auto grid w-full max-w-[1280px] flex-1 gap-7 px-5 py-7 sm:px-8 lg:grid-cols-[1fr_320px]">
        {/* LEFT MAIN STEP AREA */}
        <section className="flex flex-col">
          {/* Progress Header */}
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
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-1.5 text-right text-[11.5px] font-medium text-[#7A6B60]">
            {pct}% Completed
          </p>

          {/* Step Title & Instruction */}
          <div className="mt-2">
            <h2 className="font-editorial text-[30px] leading-tight font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
              {step.title}
            </h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[#5F534C]">
              {step.instruction}
            </p>
          </div>

          {/* Crisp 16:9 Real Cooking Stage Photo */}
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#201612] shadow-heirloom">
            <img
              src={step.photo}
              alt={step.title}
              className="aspect-[16/9] max-h-[410px] w-full object-cover"
            />
          </div>

          {/* Side-by-Side Cue & Family Tip Boxes */}
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4] p-4.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-[#C65D3B] uppercase">
                <Eye className="h-3.5 w-3.5" />
                <span>Important Cooking Cue</span>
              </p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#3B2E28]">
                {step.importantCue}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E6DDD2] bg-[#F4ECE2]/90 p-4.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-[#6B5A4E] uppercase">
                <MessageSquareQuote className="h-3.5 w-3.5" />
                <span>Family Tip</span>
              </p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#3B2E28]">
                {step.familyTip}
              </p>
            </div>
          </div>

          {/* Bottom Step Action Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DDD2] pt-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-4 py-2.5 text-[13px] font-semibold text-[#201612] transition hover:border-[#C65D3B] disabled:opacity-45"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Previous Step</span>
              </button>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[#201612]">
                <input
                  type="checkbox"
                  checked={Boolean(completedSteps[step.id])}
                  onChange={() =>
                    setCompletedSteps((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                  }
                  className="h-4 w-4 rounded border-[#CFC4B8] accent-[#264222]"
                />
                <span>Mark as Completed</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleToggleVoice}
                className="inline-flex items-center gap-2 rounded-xl px-2 py-1 text-[13px] font-semibold text-[#201612] transition hover:opacity-85"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-white shadow-sm transition ${
                    isSpeaking ? 'animate-pulse bg-[#264222]' : 'bg-[#C65D3B]'
                  }`}
                >
                  {isSpeaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </span>
                <span>{isSpeaking ? 'Stop Voice' : 'Voice Instruction'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioController.playKitchenChime('step_done');
                  setCompletedSteps((prev) => ({ ...prev, [step.id]: true }));
                  if (stepIdx < recipe.steps.length - 1) {
                    setStepIdx((i) => i + 1);
                  } else {
                    audioController.playKitchenChime('dish_ready');
                    handleExit();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#264222] px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#1C3119]"
              >
                <span>{stepIdx < recipe.steps.length - 1 ? 'Next Step' : 'Finish Recipe'}</span>
                {stepIdx < recipe.steps.length - 1 ? (
                  <ArrowRight className="h-4 w-4" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT SIDEBAR: Timer + Recipe Ingredients */}
        <aside className="space-y-5">
          {/* Cooking Timer Card */}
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
                className="rounded-lg bg-[#264222] px-4 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-[#1C3119]"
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
                  setSecondsLeft(step.timerSeconds);
                }}
                className="rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold text-[#5F534C] hover:text-[#201612]"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Recipe Ingredients Checklist */}
          <div className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom">
            <h3 className="font-editorial text-[19px] font-semibold text-[#201612]">
              Recipe Ingredients
            </h3>
            <p className="mt-0.5 text-[11.5px] text-[#7A6B60]">
              Step {step.stepNumber}
              {nextStep ? ` & ${nextStep.stepNumber}` : ''} items
            </p>

            <ul className="mt-4 space-y-3 border-t border-[#E6DDD2]/80 pt-4">
              {recipe.ingredients.map((ing) => {
                const checked = Boolean(checkedIngs[ing.id]);
                const inCurrent = step.ingredientIds.includes(ing.id);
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
                      <div className="text-[13px] leading-snug">
                        <span
                          className={`${
                            checked
                              ? 'text-[#8C7E74] line-through'
                              : inCurrent
                              ? 'font-semibold text-[#201612]'
                              : 'text-[#4B3F38]'
                          }`}
                        >
                          {ing.shortText}
                        </span>
                        <span className="block text-[11px] text-[#7A6B60]">
                          {ing.householdNote}
                        </span>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>

            <p className="mt-5 border-t border-[#E6DDD2]/80 pt-3 text-[11px] text-[#7A6B60]">
              Step {step.stepNumber}: {step.summaryLabel}
              {nextStep ? ` • Next up: ${nextStep.title}` : ' • Final step'}
            </p>
          </div>
        </aside>
      </main>

      <footer className="border-t border-[#E6DDD2] py-4 text-center text-[11.5px] text-[#7A6B60]">
        Enjoy cooking with your family&apos;s traditional andaaz! • AndaaZ Se Interactive Cooking
        Assistant
      </footer>
    </div>
  );
};
