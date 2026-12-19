import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Edit3,
  Eye,
  MapPin,
  MessageSquareQuote,
  Minus,
  Play,
  Plus,
  Share2,
  Sparkles,
  Star,
  Users,
  Waves,
} from 'lucide-react';
import { AppRoute, HeirloomRecipe } from '../../types/heirloom';

interface RecipeDetailPageProps {
  recipe: HeirloomRecipe;
  justGenerated?: boolean;
  isSaved: boolean;
  onToggleSave: (recipeId: string) => void;
  onUpdateRecipe: (next: HeirloomRecipe) => void;
  onNavigate: (next: AppRoute) => void;
}

function scaleQty(val: number, factor: number, unit: string): string {
  const scaled = val * factor;
  if (unit === 'g' || unit === 'ml') {
    if (scaled >= 1000 && unit === 'ml') return `${+(scaled / 1000).toFixed(2)} L`;
    return `${Math.round(scaled)}${unit}`;
  }
  const rounded = Math.round(scaled * 2) / 2;
  return `${rounded % 1 === 0 ? rounded : rounded.toFixed(1)} ${unit}`;
}

export const RecipeDetailPage: React.FC<RecipeDetailPageProps> = ({
  recipe,
  justGenerated = false,
  isSaved,
  onToggleSave,
  onUpdateRecipe,
  onNavigate,
}) => {
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [servings, setServings] = useState(recipe.baseServings);
  const [copiedShare, setCopiedShare] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(recipe.title);
  const [draftNotes, setDraftNotes] = useState(recipe.familyNotes);

  const factor = servings / Math.max(1, recipe.baseServings);

  const toggleIng = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/#/recipe/${recipe.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts
    }
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2200);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateRecipe({
      ...recipe,
      title: draftTitle.trim() || recipe.title,
      familyNotes: draftNotes.trim() || recipe.familyNotes,
    });
    setIsEditing(false);
  };

  return (
    <div>
      {/* Warm Linen Header Band */}
      <section className="border-b border-[#E6DDD2] bg-[#F4ECE2]/75 px-5 pt-7 pb-10 sm:px-8">
        <div className="mx-auto max-w-[1040px]">
          <button
            type="button"
            onClick={() => onNavigate({ view: justGenerated ? 'record' : 'dashboard' })}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#C65D3B] hover:text-[#9E462A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{justGenerated ? 'Back to Recordings' : 'Back to Dashboard'}</span>
          </button>

          <div className="mt-5 text-center">
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
              {justGenerated ? 'AI GENERATION COMPLETE' : 'PRESERVED FAMILY RECIPE'}
            </p>
            <h1 className="font-editorial mt-2 text-[34px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[44px]">
              {justGenerated ? 'Your Family Recipe Is Ready!' : recipe.shortTitle}
            </h1>
            <p className="mx-auto mt-2 max-w-[540px] text-[14.5px] leading-relaxed text-[#5F534C]">
              We&apos;ve transformed your recording into an easy-to-follow recipe while preserving
              its original cooking style and household &ldquo;andaaz.&rdquo;
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1040px] px-5 py-8 sm:px-8">
        {/* Recipe Summary Header Card */}
        <section className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
            <div>
              <p className="text-[10.5px] font-bold tracking-[0.13em] text-[#C65D3B] uppercase">
                {recipe.categoryEyebrow}
              </p>
              <h2 className="font-editorial mt-1.5 text-[30px] leading-tight font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
                {recipe.title}
              </h2>
              <p className="mt-1.5 text-[13.5px] text-[#5F534C]">
                Recorded by <strong className="font-semibold text-[#201612]">{recipe.recordedBy}</strong>{' '}
                • Spoken by <strong className="font-semibold text-[#201612]">{recipe.spokenBy}</strong>
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#5F534C]">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DDD2] bg-[#FAF6F0] px-2.5 py-1">
                  <Clock className="h-3.5 w-3.5 text-[#C65D3B]" />
                  <span>Prep: {recipe.prepTime}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DDD2] bg-[#FAF6F0] px-2.5 py-1">
                  <Clock className="h-3.5 w-3.5 text-[#C65D3B]" />
                  <span>Cook: {recipe.cookTime}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DDD2] bg-[#FAF6F0] px-2.5 py-1">
                  <Users className="h-3.5 w-3.5 text-[#C65D3B]" />
                  <span>Servings: {servings}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DDD2] bg-[#FAF6F0] px-2.5 py-1">
                  <MapPin className="h-3.5 w-3.5 text-[#C65D3B]" />
                  <span>Family Style: {recipe.familyStyle}</span>
                </span>
              </div>
            </div>

            <div className="flex w-full flex-col gap-2 sm:w-[240px]">
              <button
                type="button"
                onClick={() => onToggleSave(recipe.id)}
                className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-[13px] font-semibold transition ${
                  isSaved
                    ? 'bg-[#264222] text-white hover:bg-[#1C3119]'
                    : 'border border-[#264222] bg-[#FDFBF8] text-[#264222] hover:bg-[#264222] hover:text-white'
                }`}
              >
                <Check className="h-4 w-4" />
                <span>{isSaved ? 'Saved Recipe' : 'Save Recipe'}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate({ view: 'cook', recipeId: recipe.id })}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C65D3B] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#AE4B2C]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Start Cooking Mode</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(recipe.title);
                    setDraftNotes(recipe.familyNotes);
                    setIsEditing((e) => !e);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FAF6F0] px-3 py-2 text-[12px] font-semibold text-[#201612] hover:border-[#C65D3B]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Recipe</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FAF6F0] px-3 py-2 text-[12px] font-semibold text-[#201612] hover:border-[#C65D3B]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{copiedShare ? 'Copied!' : 'Share'}</span>
                </button>
              </div>
            </div>
          </div>

          {isEditing && (
            <form
              onSubmit={handleSaveEdit}
              className="mt-5 space-y-3 rounded-xl border border-[#DFB6A5] bg-[#F8EBE4]/55 p-4"
            >
              <div>
                <label className="text-[11px] font-bold tracking-wider text-[#9E462A] uppercase">
                  Recipe Title
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-2 text-[14px] text-[#201612]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold tracking-wider text-[#9E462A] uppercase">
                  Original Family Notes
                </label>
                <textarea
                  rows={2}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-2 text-[13.5px] text-[#201612]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-[#5F534C] hover:bg-white/60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#264222] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#1C3119]"
                >
                  Save Changes
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Full-Width Real Hero Photograph */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#F4ECE2] shadow-heirloom">
          <img
            src={recipe.heroPhoto}
            alt={recipe.title}
            className="aspect-[16/9] max-h-[460px] w-full object-cover"
          />
        </div>

        {/* 2-Column Content Grid */}
        <div className="mt-7 grid gap-6 lg:grid-cols-[0.86fr_1.14fr]">
          {/* LEFT: Ingredients + AI Captured Cooking Cues */}
          <div className="space-y-6">
            <section className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom">
              <div className="flex items-center justify-between gap-2 border-b border-[#E6DDD2]/80 pb-3.5">
                <h3 className="font-editorial text-[22px] font-semibold text-[#201612]">
                  Ingredients
                </h3>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DDD2] bg-[#FAF6F0] px-2.5 py-1 text-[11.5px] font-medium text-[#5F534C]">
                  <button
                    type="button"
                    onClick={() => setServings((s) => Math.max(1, s - 1))}
                    className="rounded-full p-0.5 hover:bg-[#E6DDD2]/60"
                    aria-label="Decrease servings"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="min-w-[54px] text-center">{servings} srv</span>
                  <button
                    type="button"
                    onClick={() => setServings((s) => Math.min(16, s + 1))}
                    className="rounded-full p-0.5 hover:bg-[#E6DDD2]/60"
                    aria-label="Increase servings"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <ul className="mt-4 space-y-3">
                {recipe.ingredients.map((ing) => {
                  const checked = Boolean(checkedIds[ing.id]);
                  const qtyText =
                    factor === 1
                      ? ing.displayText
                      : `${scaleQty(ing.metricQty, factor, ing.metricUnit)} ${ing.label}`;
                  return (
                    <li key={ing.id}>
                      <label className="flex cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleIng(ing.id)}
                          className="mt-1 h-4 w-4 rounded border-[#CFC4B8] accent-[#264222]"
                        />
                        <div className="text-[13.5px] leading-snug">
                          <p
                            className={`font-medium ${
                              checked ? 'text-[#8C7E74] line-through' : 'text-[#201612]'
                            }`}
                          >
                            {qtyText}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-[#7A6B60]">
                            Household: {ing.householdNote}
                          </p>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* AI Captured Cooking Cues */}
            <section className="rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4]/80 p-6 shadow-heirloom">
              <h3 className="font-editorial flex items-center gap-2 text-[20px] font-semibold text-[#201612]">
                <Sparkles className="h-4.5 w-4.5 text-[#C65D3B]" />
                <span>AI Captured Cooking Cues</span>
              </h3>
              <ul className="mt-4 space-y-4 text-[13.5px]">
                {[
                  { icon: Sparkles, label: 'Technique', text: recipe.aiCues.technique },
                  { icon: Eye, label: 'Visual Cue', text: recipe.aiCues.visualCue },
                  { icon: Waves, label: 'Texture', text: recipe.aiCues.texture },
                  { icon: Star, label: 'Family Tip', text: recipe.aiCues.familyTip },
                ].map(({ icon: Icon, label, text }) => (
                  <li key={label} className="flex items-start gap-2.5">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#C65D3B]" />
                    <div>
                      <p className="font-semibold text-[#201612]">{label}</p>
                      <p className="mt-0.5 leading-relaxed text-[#5F534C]">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* RIGHT: Cooking Instructions + Original Family Notes */}
          <div className="space-y-6">
            <section className="rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom">
              <h3 className="font-editorial border-b border-[#E6DDD2]/80 pb-3.5 text-[22px] font-semibold text-[#201612]">
                Cooking Instructions
              </h3>

              <ol className="mt-5 space-y-5">
                {recipe.steps.map((step) => (
                  <li key={step.id} className="flex items-start gap-3.5">
                    <span className="font-editorial mt-0.5 text-[16px] font-semibold text-[#C65D3B]">
                      {step.stepNumber}.
                    </span>
                    <div>
                      <h4 className="text-[14.5px] font-bold text-[#201612]">{step.title}</h4>
                      <p className="mt-1 text-[13.5px] leading-relaxed text-[#5F534C]">
                        {step.instruction}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* Original Family Notes */}
            <section className="rounded-2xl border border-[#E6DDD2] bg-[#F4ECE2]/85 p-6 shadow-heirloom">
              <h3 className="font-editorial flex items-center gap-2 text-[20px] font-semibold text-[#201612]">
                <MessageSquareQuote className="h-4.5 w-4.5 text-[#7A6B60]" />
                <span>Original Family Notes</span>
              </h3>
              <p className="mt-3 text-[14px] leading-[1.7] italic text-[#4B3F38]">
                &ldquo;{recipe.familyNotes}&rdquo;
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
