import React from 'react';
import { Mic, Scale } from 'lucide-react';
import { BrandMark } from './BrandMark';

export type AppView = 'home' | 'cook' | 'decode';

interface SiteNavbarProps {
  view: AppView;
  selectedVesselName: string;
  onGoHome: () => void;
  onGoCook: () => void;
  onGoDecode: () => void;
  onScrollHowItWorks: () => void;
  onScrollDishes: () => void;
  onOpenAudioSettings: () => void;
}

export const SiteNavbar: React.FC<SiteNavbarProps> = ({
  view,
  selectedVesselName,
  onGoHome,
  onGoCook,
  onGoDecode,
  onScrollHowItWorks,
  onScrollDishes,
  onOpenAudioSettings,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-[#E6DDD2]/90 bg-[#FAF6F0]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <BrandMark onClick={onGoHome} />

        <nav className="hidden items-center gap-7 text-[13.5px] font-medium md:flex">
          <button
            type="button"
            onClick={onGoHome}
            className={`relative py-1 transition ${
              view === 'home' ? 'font-semibold text-[#201612]' : 'text-[#5F534C] hover:text-[#201612]'
            }`}
          >
            Home
            {view === 'home' && (
              <span className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#264222]" />
            )}
          </button>
          <button
            type="button"
            onClick={onScrollDishes}
            className={`relative py-1 transition ${
              view === 'cook' ? 'font-semibold text-[#201612]' : 'text-[#5F534C] hover:text-[#201612]'
            }`}
          >
            Cook Any Dish
            {view === 'cook' && (
              <span className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#264222]" />
            )}
          </button>
          <button
            type="button"
            onClick={onGoDecode}
            className={`relative py-1 transition ${
              view === 'decode'
                ? 'font-semibold text-[#201612]'
                : 'text-[#5F534C] hover:text-[#201612]'
            }`}
          >
            Decode Video/Audio
            {view === 'decode' && (
              <span className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#264222]" />
            )}
          </button>
          <button
            type="button"
            onClick={onScrollHowItWorks}
            className="py-1 text-[#5F534C] transition hover:text-[#201612]"
          >
            How It Works
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGoCook}
            className="hidden items-center gap-1.5 rounded-xl border border-[#E6DDD2] bg-[#FDFBF8] px-3 py-1.5 text-[12px] font-semibold text-[#201612] transition hover:border-[#C65D3B] hover:bg-[#F8EBE4]/60 sm:inline-flex"
            title="Calibrate Mera Bartan inside Cooking Mode"
          >
            <Scale className="h-3.5 w-3.5 text-[#C65D3B]" />
            <span>{selectedVesselName}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAudioSettings}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#264222] px-3.5 py-2 text-[12px] font-semibold text-white transition hover:bg-[#1C3119]"
          >
            <Mic className="h-3.5 w-3.5" />
            <span>Audio &amp; AWS</span>
          </button>
        </div>
      </div>
    </header>
  );
};
