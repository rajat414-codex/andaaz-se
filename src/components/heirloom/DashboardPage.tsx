import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Mic,
  Plus,
  Upload,
  Users,
} from 'lucide-react';
import { AppRoute, HeirloomRecipe } from '../../types/heirloom';

interface DashboardPageProps {
  recipes: HeirloomRecipe[];
  stats: {
    totalRecipesSaved: number;
    familyRecipes: number;
    recentlyAdded: number;
  };
  onNavigate: (next: AppRoute) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  recipes,
  stats,
  onNavigate,
}) => {
  const recentFour = recipes.slice(0, 4);

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-10 sm:px-8 lg:py-12">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-[34px] leading-tight font-semibold tracking-[-0.02em] text-[#201612] sm:text-[40px]">
            Welcome Back, Anjali!
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[#5F534C]">
            Every family recipe holds a beautiful memory. Let&apos;s preserve another one.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'record', initialTab: 'audio' })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#264222] px-4 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1C3119]"
          >
            <Plus className="h-4 w-4" />
            <span>Record New Recipe</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'record', initialTab: 'video' })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFB6A5] bg-[#FDFBF8] px-4 py-2.5 text-[13.5px] font-semibold text-[#201612] transition hover:border-[#C65D3B] hover:bg-[#F8EBE4]/60"
          >
            <Upload className="h-4 w-4 text-[#C65D3B]" />
            <span>Upload Audio / Video</span>
          </button>
        </div>
      </div>

      {/* 3 KPI Stat Cards with DEMO DATA badge */}
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {[
          {
            icon: BookOpen,
            label: 'Total Recipes Saved',
            value: stats.totalRecipesSaved,
            sub: 'All preserved recipes',
          },
          {
            icon: Users,
            label: 'Family Recipes',
            value: stats.familyRecipes,
            sub: 'Recorded from grandparents',
          },
          {
            icon: Calendar,
            label: 'Recently Added',
            value: stats.recentlyAdded,
            sub: 'This week',
          },
        ].map(({ icon: Icon, label, value, sub }) => (
          <div
            key={label}
            className="relative rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-5 shadow-heirloom"
          >
            <span className="absolute top-4 right-4 rounded-full bg-[#F4ECE2] px-2 py-0.5 text-[9.5px] font-bold tracking-[0.08em] text-[#7A6B60] uppercase">
              DEMO DATA
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8EBE4] text-[#C65D3B]">
              <Icon className="h-4.5 w-4.5" />
            </span>
            <p className="mt-4 text-[13px] font-medium text-[#5F534C]">{label}</p>
            <p className="font-editorial mt-1 text-[34px] leading-none font-semibold text-[#201612]">
              {value}
            </p>
            <p className="mt-1.5 text-[12px] text-[#7A6B60]">{sub}</p>
          </div>
        ))}
      </div>

      {/* Recent Recipes 2x2 Grid */}
      <section className="mt-12">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-[26px] font-semibold tracking-[-0.02em] text-[#201612]">
            Recent Recipes
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'explore' })}
            className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#C65D3B] hover:text-[#9E462A]"
          >
            <span>See All Recipes</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-2">
          {recentFour.map((recipe) => (
            <article
              key={recipe.id}
              className="group overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] shadow-heirloom transition hover:-translate-y-0.5 hover:shadow-heirloom-hover"
            >
              <div className="overflow-hidden border-b border-[#E6DDD2]/60">
                <img
                  src={recipe.heroPhoto}
                  alt={recipe.shortTitle}
                  className="aspect-[16/9] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5">
                <p className="text-[11.5px] font-medium text-[#7A6B60]">
                  {recipe.categoryLabel} • {recipe.totalTimeLabel}
                </p>
                <h3 className="font-editorial mt-1 text-[22px] font-semibold text-[#201612]">
                  {recipe.shortTitle}
                </h3>
                <p className="mt-0.5 text-[12.5px] text-[#5F534C]">{recipe.sourceLabel}</p>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'recipe', recipeId: recipe.id })}
                  className="mt-4 w-full rounded-xl border border-[#E6DDD2] bg-[#FAF6F0] py-2.5 text-[13px] font-semibold text-[#201612] transition hover:border-[#264222] hover:bg-[#264222] hover:text-white"
                >
                  View Recipe
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Quick Actions */}
      <section className="mt-12">
        <h2 className="font-editorial text-[26px] font-semibold tracking-[-0.02em] text-[#201612]">
          Quick Actions
        </h2>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Mic,
              title: 'Record a New Recipe',
              body: 'Start recording audio or video of live cooking.',
              cta: 'Start Recording',
              action: () => onNavigate({ view: 'record', initialTab: 'audio' }),
            },
            {
              icon: Upload,
              title: 'Upload Existing Recording',
              body: 'Import video, audio, or handwritten recipe notes.',
              cta: 'Upload Files',
              action: () => onNavigate({ view: 'record', initialTab: 'video' }),
            },
            {
              icon: BookOpen,
              title: 'Browse Recipe Collection',
              body: 'Explore traditional recipes and generate custom dishes.',
              cta: 'Browse Now',
              action: () => onNavigate({ view: 'explore' }),
            },
          ].map(({ icon: Icon, title, body, cta, action }) => (
            <div
              key={title}
              className="flex flex-col rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-6 shadow-heirloom"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F8EBE4] text-[#C65D3B]">
                <Icon className="h-4.5 w-4.5" />
              </span>
              <h3 className="font-editorial mt-4 text-[18px] font-semibold text-[#201612]">
                {title}
              </h3>
              <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-[#5F534C]">{body}</p>
              <button
                type="button"
                onClick={action}
                className="mt-4 inline-flex items-center gap-1 self-start text-[13px] font-semibold text-[#C65D3B] hover:text-[#9E462A]"
              >
                <span>{cta}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Warm Peach Family Stories Banner */}
      <section className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4] px-7 py-6 shadow-heirloom">
        <div>
          <h3 className="font-editorial text-[24px] font-semibold text-[#201612]">
            Your Family&apos;s Kitchen Stories Matter
          </h3>
          <p className="mt-1 text-[14px] text-[#5F534C]">
            Start preserving the recipes that make your family special.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'record' })}
          className="inline-flex items-center gap-2 rounded-xl bg-[#264222] px-5 py-3 text-[13.5px] font-semibold text-white transition hover:bg-[#1C3119]"
        >
          <span>Preserve a Recipe Now</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
};
