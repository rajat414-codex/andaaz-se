import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  Check,
  Clock,
  Eye,
  Repeat2,
  Scale,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { AwsConfigState, DishRecipe } from '../../types/cooking';
import { getVaultPhotoSync } from '../../services/mediaResolver';

interface HomeViewProps {
  verifiedDishes: DishRecipe[];
  awsConfig: AwsConfigState;
  isGenerating: boolean;
  onStartDish: (query: string) => Promise<void>;
  onOpenDish: (recipe: DishRecipe) => void;
  onScrollDishes: () => void;
}

function getPrepMinutes(r: DishRecipe): number {
  return r.prepMinutes || parseInt(r.prepTime, 10) || 20;
}

export const HomeView: React.FC<HomeViewProps> = ({
  verifiedDishes,
  awsConfig,
  isGenerating,
  onStartDish,
  onOpenDish,
  onScrollDishes,
}) => {
  const [dishInput, setDishInput] = useState('');
  const [hoveredDishId, setHoveredDishId] = useState<string | null>(null);

  const heroDish =
    verifiedDishes.find((d) => d.id === hoveredDishId) || verifiedDishes[0];
  const heroPhoto = heroDish
    ? getVaultPhotoSync(heroDish.heroImageKey, awsConfig.cloudFrontMediaUrl)?.url ||
      '/photos/gajar-ka-halwa-bowl.jpg'
    : '/photos/gajar-ka-halwa-bowl.jpg';
  const heroPrep = heroDish ? getPrepMinutes(heroDish) : 30;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dishInput.trim()) return;
    void onStartDish(dishInput.trim());
  };

  return (
    <div>
      {/* HERO SECTION (2-Column Editorial + Any-Dish Typing Input) */}
      <section className="mx-auto max-w-[1200px] px-5 pt-10 pb-16 sm:px-8 lg:pt-14 lg:pb-22">
        <div className="grid items-center gap-10 lg:grid-cols-[1.12fr_0.88fr] lg:gap-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="text-[11.5px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
              NO MORE GUESSWORK • EXACT + GHAR KA NAAP
            </p>
            <h1 className="font-editorial mt-3.5 text-[40px] leading-[1.08] font-semibold tracking-[-0.025em] text-[#201612] sm:text-[52px]">
              Aaj kya banane ka mann hai?
            </h1>
            <p className="mt-4 max-w-[530px] text-[15.5px] leading-[1.68] text-[#5F534C]">
              Type any dish and learn step by step with exact <strong className="font-semibold text-[#201612]">ml/g</strong> measurements
              paired with simple <strong className="font-semibold text-[#201612]">katori, chamach, and steel glass</strong> equivalents,
              smart substitutes, real photos, and clear Hindi voice.
            </p>

            {/* Clean Ivory Any-Dish Input Bar */}
            <form
              onSubmit={handleSubmit}
              className="mt-6 flex flex-col gap-2 rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] p-2 shadow-heirloom sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2 px-2">
                <Search className="h-4 w-4 shrink-0 text-[#8A7A6F]" />
                <input
                  type="text"
                  value={dishInput}
                  onChange={(e) => setDishInput(e.target.value)}
                  placeholder="e.g., Cold Coffee, Masala Chai, Gajar ka Halwa, mixed fried potato and onion..."
                  className="w-full bg-transparent py-2 text-[14px] text-[#201612] placeholder:text-[#96867B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isGenerating || !dishInput.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#264222] px-5 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-[#1C3119] disabled:opacity-60"
              >
                <span>{isGenerating ? 'Preparing...' : 'Start Cooking'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onScrollDishes}
                className="inline-flex items-center rounded-xl border border-[#DFB6A5] bg-[#FDFBF8] px-4 py-2 text-[13px] font-semibold text-[#201612] transition hover:border-[#C65D3B] hover:bg-[#F8EBE4]/60"
              >
                Explore Dishes
              </button>
              <span className="text-[12px] text-[#7A6B60]">
                or pick a verified dish below:
              </span>
            </div>

            {/* Quick-Pick Dish Chips with Tiny Circular Real Photos & Unified prepMinutes */}
            <div className="mt-3 flex flex-wrap gap-2">
              {verifiedDishes.map((dish) => {
                const thumb = getVaultPhotoSync(dish.heroImageKey, awsConfig.cloudFrontMediaUrl);
                const mins = getPrepMinutes(dish);
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onMouseEnter={() => setHoveredDishId(dish.id)}
                    onMouseLeave={() => setHoveredDishId(null)}
                    onClick={() => onOpenDish(dish)}
                    className="group inline-flex items-center gap-2 rounded-full border border-[#E6DDD2] bg-[#FDFBF8] py-1 pr-3 pl-1 text-[12px] font-semibold text-[#201612] shadow-xs transition hover:-translate-y-0.5 hover:border-[#C65D3B] hover:bg-[#F8EBE4]/50"
                  >
                    {thumb?.url && (
                      <img
                        src={thumb.url}
                        alt={dish.name}
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-[#E6DDD2] transition group-hover:scale-105"
                      />
                    )}
                    <span>{dish.name}</span>
                    <span className="rounded-full bg-[#F4ECE2] px-1.5 py-0.5 text-[10px] font-bold text-[#C65D3B] tabular-nums">
                      {mins}m
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>

          {/* Right Arched-Top Real Indian Cooking Hero Photograph */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto w-full max-w-[460px]"
          >
            <div className="overflow-hidden rounded-t-[230px] rounded-b-[20px] border border-[#E6DDD2] bg-[#F4ECE2] shadow-heirloom">
              <img
                src={heroPhoto}
                alt={heroDish?.name || 'Indian cooking'}
                className="aspect-[4/4.15] w-full object-cover transition duration-300"
              />
            </div>
            {heroDish && (
              <div className="absolute right-4 bottom-4 inline-flex items-center gap-2 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8]/95 px-3.5 py-2 shadow-heirloom backdrop-blur-xs">
                <Clock className="h-3.5 w-3.5 text-[#C65D3B]" />
                <span className="text-[12.5px] font-semibold text-[#201612]">
                  {heroDish.name} • {heroPrep} mins
                </span>
              </div>
            )}
          </motion.div>
        </div>
      </section>

      {/* HOW IT WORKS (3 Cream Cards) */}
      <section id="how-it-works" className="border-y border-[#E6DDD2]/80 bg-[#F4ECE2]/55 py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="text-center">
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
              HOW IT WORKS
            </p>
            <h2 className="font-editorial mt-2 text-[30px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
              Stop Guessing. Start Cooking with Confidence.
            </h2>
          </div>

          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Search,
                title: 'Type Any Dish',
                body: 'Enter anything from Chai to Chole Bhature or random combos like Aloo Pyaaz Fry; works instantaneously without errors.',
              },
              {
                icon: Scale,
                title: 'Exact + Ghar Ka Naap',
                body: 'Every ingredient shows exact ml / g / L alongside smart household units (chamach, katori, steel glass, bottle) calibrated to your own vessels.',
              },
              {
                icon: Volume2,
                title: 'Real Visuals & Hindi Voice',
                body: 'Follow real cooking photos, swap missing ingredients instantly, verify texture with Check My Pan, and listen in clear Indian Hindi.',
              },
            ].map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="flex flex-col items-center rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] px-7 py-8 text-center shadow-heirloom transition hover:-translate-y-0.5 hover:shadow-heirloom-hover"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F8EBE4] text-[#C65D3B]">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="font-editorial mt-5 text-[19px] font-semibold text-[#201612]">
                  {title}
                </h3>
                <p className="mt-2.5 text-[14px] leading-relaxed text-[#5F534C]">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SMART GUIDANCE PREVIEW (#F4ECE2 band) */}
      <section className="bg-[#F4ECE2] py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:gap-14">
            <div className="relative">
              <div className="overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#201612] shadow-heirloom">
                <img
                  src="/photos/smart-capture-pot.jpg"
                  alt="Indian cooking kadhai simmering over gas burner with steel kitchenware"
                  className="aspect-video w-full object-cover"
                />
              </div>

              <div className="mt-4 grid gap-2 sm:absolute sm:top-1/2 sm:-right-4 sm:mt-0 sm:w-[270px] sm:-translate-y-1/2">
                {[
                  { icon: Scale, label: 'Exact Measure', text: '45 g → 3 Bade Chamach' },
                  { icon: Repeat2, label: 'Smart Swap', text: 'No Milk? Use Milk Powder + Water' },
                  { icon: Eye, label: 'Visual Check', text: 'Glossy matte sheen before milk' },
                  { icon: Volume2, label: 'Hindi Voice', text: 'Step-by-step natural narration' },
                ].map(({ icon: Icon, label, text }) => (
                  <div
                    key={label}
                    className="flex items-start gap-2.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8]/96 px-3.5 py-2.5 shadow-heirloom backdrop-blur-xs"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#F8EBE4] text-[#C65D3B]">
                      <Icon className="h-3 w-3" />
                    </span>
                    <div className="text-[12px] leading-snug">
                      <span className="font-semibold text-[#201612]">{label}: </span>
                      <span className="text-[#5F534C]">{text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:pl-8">
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
                SMART COOKING GUIDE
              </p>
              <h2 className="font-editorial mt-2 text-[30px] leading-[1.15] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
                Exact Measurements. Zero Guesswork.
              </h2>
              <p className="mt-4 text-[15px] leading-[1.7] text-[#5F534C]">
                Vague instructions like &ldquo;thoda sa&rdquo; or &ldquo;andaaz se&rdquo; make
                cooking stressful for beginners and non-metric cooks. AndaaZ Se always pairs exact
                metric weights and volumes with familiar home vessels so every dish turns out
                right on the first try.
              </p>

              <ul className="mt-6 space-y-3">
                {[
                  { icon: Scale, text: 'Smart vessel & serving auto-scaling' },
                  { icon: Camera, text: 'Real-vs-real Check My Pan feedback' },
                  { icon: Sparkles, text: '100% real food photos & realistic Indian substitutes' },
                ].map(({ text }) => (
                  <li key={text} className="flex items-start gap-2.5 text-[14px] text-[#201612]">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#264222]/10 text-[#264222]">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* READY-TO-COOK DISHES GRID */}
      <section id="verified-dishes" className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
              VERIFIED DISHES
            </p>
            <h2 className="font-editorial mt-2 text-[30px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
              Ready-to-Cook Dishes
            </h2>
          </div>
          <p className="max-w-[360px] text-[13.5px] text-[#5F534C]">
            Every dish opens with exact metric units, smart substitutes, real photography, and
            Hindi voice steps.
          </p>
        </div>

        <div className="mt-9 grid gap-6 md:grid-cols-3">
          {verifiedDishes.map((dish) => {
            const photo =
              getVaultPhotoSync(dish.heroImageKey, awsConfig.cloudFrontMediaUrl)?.url ||
              '/photos/indian-cuisine.jpg';
            const mins = getPrepMinutes(dish);
            return (
              <article
                key={dish.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#FDFBF8] shadow-heirloom transition hover:-translate-y-0.5 hover:shadow-heirloom-hover"
              >
                <div className="overflow-hidden border-b border-[#E6DDD2]/60">
                  <img
                    src={photo}
                    alt={dish.name}
                    className="aspect-[16/11] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-editorial text-[20px] font-semibold text-[#201612]">
                      {dish.name}
                    </h3>
                    <span className="font-hindi text-[11.5px] font-medium text-[#C65D3B]">
                      {dish.hindiName}
                    </span>
                  </div>
                  <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-[#5F534C]">
                    {dish.tagline}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-[#E6DDD2]/70 pt-3.5 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-[#5F534C]">
                      <Clock className="h-3.5 w-3.5 text-[#C65D3B]" />
                      <span>
                        {mins} mins • {dish.cuisine}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenDish(dish)}
                      className="inline-flex items-center gap-1 font-semibold text-[#264222] transition hover:gap-1.5 hover:text-[#1C3119]"
                    >
                      <span>Start Cooking</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
