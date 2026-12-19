import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Eye,
  Hand,
  Heart,
  Mic,
  Play,
  Share2,
  Sparkles,
} from 'lucide-react';
import { AppRoute, HeirloomRecipe } from '../../types/heirloom';

interface HomePageProps {
  recipes: HeirloomRecipe[];
  onNavigate: (next: AppRoute) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ recipes, onNavigate }) => {
  const seasonalRecipes = recipes.filter((r) => r.seasonal).slice(0, 3);

  return (
    <div>
      {/* HERO SECTION (2-Column Editorial) */}
      <section className="mx-auto max-w-[1200px] px-5 pt-12 pb-16 sm:px-8 lg:pt-16 lg:pb-24">
        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="text-[11.5px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
              PRESERVE FAMILY HERITAGE
            </p>
            <h1 className="font-editorial mt-4 text-[42px] leading-[1.08] font-semibold tracking-[-0.025em] text-[#201612] sm:text-[54px] lg:text-[60px]">
              Some Recipes Are Measured. Some Are Felt.
            </h1>
            <p className="mt-5 max-w-[490px] text-[16px] leading-[1.68] text-[#5F534C]">
              Preserve your family&apos;s treasured cooking traditions. Turn everyday cooking
              moments into recipes anyone can follow.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'record' })}
                className="inline-flex items-center gap-2 rounded-xl bg-[#264222] px-6 py-3.5 text-[14px] font-semibold text-white shadow-sm transition hover:bg-[#1C3119]"
              >
                <span>Preserve a Recipe</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'explore' })}
                className="inline-flex items-center rounded-xl border border-[#DFB6A5] bg-[#FDFBF8] px-6 py-3.5 text-[14px] font-semibold text-[#201612] transition hover:border-[#C65D3B] hover:bg-[#F8EBE4]/60"
              >
                Explore Recipes
              </button>
            </div>
          </motion.div>

          {/* Right Arched-Top Real Indian Kitchen Photograph */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto w-full max-w-[490px]"
          >
            <div className="overflow-hidden rounded-t-[240px] rounded-b-[20px] border border-[#E6DDD2] bg-[#F4ECE2] shadow-heirloom">
              <img
                src="/photos/indian-cuisine.jpg"
                alt="Traditional Indian brass thali with homemade curries, dal, roti, and clay kulhad lassi"
                className="aspect-[4/4.2] w-full object-cover"
              />
            </div>
            <div className="absolute -bottom-3 -left-3 hidden rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-4 py-2.5 shadow-heirloom sm:block">
              <p className="text-[10.5px] font-bold tracking-[0.1em] text-[#C65D3B] uppercase">
                Heirloom Kitchen
              </p>
              <p className="font-editorial text-[14px] font-semibold text-[#201612]">
                Real food. Exact &amp; felt measures.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="border-y border-[#E6DDD2]/80 bg-[#F4ECE2]/60 py-18">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="text-center">
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
              HOW IT WORKS
            </p>
            <h2 className="font-editorial mt-2.5 text-[30px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
              Preserving Family Cooking, Made Simple
            </h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: Mic,
                title: 'Record Your Family Recipe',
                body: "Upload audio or video in your family's language as they cook.",
              },
              {
                icon: BookOpen,
                title: 'AI Understands Every Step',
                body: 'Converts spoken commentary, visual cues, and "andaaz" into clear structured steps with exact and household measurements.',
              },
              {
                icon: Share2,
                title: 'Save and Share Forever',
                body: 'Keep a private digital heirloom cookbook ready for anyone to cook from.',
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

      {/* SMART CAPTURE SECTION (2-column on #F4ECE2 warm linen band) */}
      <section className="bg-[#F4ECE2] py-18">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:gap-14">
            {/* Left: Real simmering kadhai preview + 4 compact callout pills */}
            <div className="relative">
              <div className="relative overflow-hidden rounded-2xl border border-[#E6DDD2] bg-[#201612] shadow-heirloom">
                <img
                  src="/photos/smart-capture-pot.jpg"
                  alt="Simmering Indian kadhai over blue flame with steel kitchen utensils"
                  className="aspect-video w-full object-cover opacity-95"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#201612]/55 via-transparent to-transparent" />
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'cook', recipeId: 'gajar-ka-halwa' })}
                  className="absolute bottom-4 left-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#FDFBF8]/95 text-[#264222] shadow-md transition hover:scale-105 hover:bg-[#264222] hover:text-white"
                  aria-label="Open Gajar Ka Halwa Cooking Mode"
                >
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </button>
                <div className="absolute inset-x-18 bottom-6 hidden h-1 overflow-hidden rounded-full bg-white/35 sm:block">
                  <div className="h-full w-2/5 rounded-full bg-[#C65D3B]" />
                </div>
              </div>

              <div className="mt-4 grid gap-2 sm:absolute sm:top-1/2 sm:-right-4 sm:mt-0 sm:w-[248px] sm:-translate-y-1/2">
                {[
                  { icon: Sparkles, label: 'Technique', text: 'Slow stir on low heat' },
                  { icon: Eye, label: 'Visual Cue', text: 'Bubbles turn golden' },
                  { icon: Hand, label: 'Hand Gesture', text: 'Pinch test for texture' },
                  { icon: Heart, label: 'Family Note', text: 'Add ghee until aromatic' },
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

            {/* Right: Copy */}
            <div className="lg:pl-6">
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
                SMART CAPTURE
              </p>
              <h2 className="font-editorial mt-2.5 text-[30px] leading-[1.15] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
                More Than Ingredients. It&apos;s the Little Details.
              </h2>
              <p className="mt-4 text-[15px] leading-[1.7] text-[#5F534C]">
                Traditional cooking isn&apos;t just about grams or milliliters—it&apos;s about
                &ldquo;andaaz.&rdquo; AndaaZ Se captures sensory cues, unspoken techniques, hand
                gestures, and family tips standard cookbooks miss, pairing exact metrics with
                familiar household measures.
              </p>

              <ul className="mt-6 space-y-3">
                {[
                  'Transcribes in Hindi, Hinglish, and regional languages',
                  'Tracks visual cooking benchmarks & exact katori/chamach equivalents',
                  'Preserves spoken kitchen stories and smart ingredient swaps',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[14px] text-[#201612]">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#264222]/10 text-[#264222]">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED WINTER RECIPES */}
      <section className="mx-auto max-w-[1200px] px-5 py-18 sm:px-8">
        <div className="text-center">
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#C65D3B] uppercase">
            SEASONAL CLASSICS
          </p>
          <h2 className="font-editorial mt-2.5 text-[30px] font-semibold tracking-[-0.02em] text-[#201612] sm:text-[36px]">
            Featured Winter Recipes
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {seasonalRecipes.map((recipe) => (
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
                <h3 className="font-editorial text-[21px] font-semibold text-[#201612]">
                  {recipe.shortTitle}
                </h3>
                <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-[#5F534C]">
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
                    className="inline-flex items-center gap-1 font-semibold text-[#264222] transition hover:gap-1.5 hover:text-[#1C3119]"
                  >
                    <span>View Recipe</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
