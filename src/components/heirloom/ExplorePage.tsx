import React, { useMemo, useState } from 'react';
import { ArrowRight, Clock, Search, Sparkles } from 'lucide-react';
import { AppRoute, HeirloomRecipe } from '../../types/heirloom';

interface ExplorePageProps {
  recipes: HeirloomRecipe[];
  isGenerating: boolean;
  onNavigate: (next: AppRoute) => void;
  onGenerateCustomDish: (query: string) => Promise<void>;
}

const CATEGORIES = ['All', 'Winter Dessert', 'Winter Classic', 'Festive Sweet', 'Breakfast', 'Main Course', 'Comfort Bowl', 'Beverage'];

export const ExplorePage: React.FC<ExplorePageProps> = ({
  recipes,
  isGenerating,
  onNavigate,
  onGenerateCustomDish,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const filtered = useMemo(() => {
    return recipes.filter((r) => {
      const catOk = category === 'All' || r.categoryLabel === category;
      const q = search.trim().toLowerCase();
      const qOk =
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.shortTitle.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.regionalStyle.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [category, recipes, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!search.trim()) return;
    void onGenerateCustomDish(search.trim());
  };

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-10 sm:px-8 lg:py-12">
      <div className="mx-auto max-w-[680px] text-center">
        <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
          HEIRLOOM COLLECTION
        </p>
        <h1 className="font-editorial mt-2.5 text-[34px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[42px]">
          Explore Recipes
        </h1>
        <p className="mt-2 text-[15px] text-[#5F534C]">
          Browse treasured Indian dishes—or type any dish name to structure exact metric and
          household measurements instantly.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex items-center gap-2 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-2 shadow-heirloom">
          <Search className="ml-2.5 h-4 w-4 shrink-0 text-[#7A6B60]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Search or generate any dish (e.g. "Mixed Fried Potato and Onion", "Dal Tadka")'
            className="flex-1 bg-transparent px-2 py-2 text-[14px] text-[#201612] placeholder:text-[#8E7F74] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isGenerating || !search.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#264222] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#1C3119] disabled:opacity-55"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isGenerating ? 'Structuring...' : 'Structure Dish'}</span>
          </button>
        </form>
      </div>

      {/* Category Filter Pills */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              category === cat
                ? 'border-[#264222] bg-[#264222] text-white'
                : 'border-[#E6DDD2] bg-[#FDFBF8] text-[#5F534C] hover:border-[#C65D3B] hover:text-[#201612]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Recipe Grid */}
      {filtered.length > 0 ? (
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {filtered.map((recipe) => (
            <article
              key={recipe.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] shadow-heirloom transition hover:-translate-y-0.5 hover:shadow-heirloom-hover"
            >
              <div className="overflow-hidden border-b border-[#E6DDD2]/60">
                <img
                  src={recipe.heroPhoto}
                  alt={recipe.shortTitle}
                  className="aspect-[16/11] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-[10.5px] font-bold tracking-[0.12em] text-[#C65D3B] uppercase">
                  {recipe.categoryLabel}
                </p>
                <h2 className="font-editorial mt-1 text-[21px] font-semibold text-[#201612]">
                  {recipe.shortTitle}
                </h2>
                <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-[#5F534C]">
                  {recipe.description}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-[#E6DDD2]/70 pt-3.5 text-[12px]">
                  <span className="inline-flex items-center gap-1.5 text-[#5F534C]">
                    <Clock className="h-3.5 w-3.5 text-[#C65D3B]" />
                    <span>
                      {recipe.totalTimeLabel} • {recipe.regionalStyle}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'recipe', recipeId: recipe.id })}
                    className="inline-flex items-center gap-1 font-semibold text-[#264222] hover:text-[#1C3119]"
                  >
                    <span>View</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-2xl border border-[#DFB6A5] bg-[#F8EBE4] p-8 text-center">
          <h3 className="font-editorial text-[22px] font-semibold text-[#201612]">
            Not in your heirloom book yet — let&apos;s structure &ldquo;{search}&rdquo;!
          </h3>
          <p className="mt-1.5 text-[14px] text-[#5F534C]">
            Click below to generate a complete step-by-step recipe with exact metric and household
            equivalents using our 3-tier recipe engine.
          </p>
          <button
            type="button"
            onClick={() => void onGenerateCustomDish(search.trim())}
            disabled={isGenerating}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#264222] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#1C3119]"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isGenerating ? 'Structuring Recipe...' : `Create "${search.trim()}"`}</span>
          </button>
        </div>
      )}
    </div>
  );
};
