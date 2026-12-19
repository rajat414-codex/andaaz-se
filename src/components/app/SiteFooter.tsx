import React from 'react';
import { BrandMark } from './BrandMark';

interface SiteFooterProps {
  onGoHome: () => void;
  onScrollDishes: () => void;
  onGoDecode: () => void;
  onGoCook: () => void;
  onOpenAudioSettings: () => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({
  onGoHome,
  onScrollDishes,
  onGoDecode,
  onGoCook,
  onOpenAudioSettings,
}) => {
  return (
    <footer className="mt-auto bg-[#2A1B15] text-[#FAF6F0]">
      <div className="mx-auto max-w-[1200px] px-5 pt-12 pb-7 sm:px-8">
        <div className="grid gap-9 border-b border-[#47332A] pb-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <BrandMark inverted onClick={onGoHome} />
            <p className="mt-3.5 max-w-[320px] text-[13px] leading-relaxed text-[#D5C8BC]">
              Exact measurements, familiar household units, real photos, and clear Hindi voice—no
              guesswork.
            </p>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold text-[#FAF6F0]">Cook</h3>
            <ul className="mt-3 space-y-2 text-[13px] text-[#D5C8BC]">
              <li>
                <button type="button" onClick={onGoHome} className="hover:text-[#FAF6F0]">
                  Cook Any Dish
                </button>
              </li>
              <li>
                <button type="button" onClick={onScrollDishes} className="hover:text-[#FAF6F0]">
                  Verified Dishes
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold text-[#FAF6F0]">Kitchen Tools</h3>
            <ul className="mt-3 space-y-2 text-[13px] text-[#D5C8BC]">
              <li>
                <button type="button" onClick={onGoCook} className="hover:text-[#FAF6F0]">
                  Mera Bartan
                </button>
              </li>
              <li>
                <button type="button" onClick={onGoCook} className="hover:text-[#FAF6F0]">
                  Check My Pan
                </button>
              </li>
              <li>
                <button type="button" onClick={onGoDecode} className="hover:text-[#FAF6F0]">
                  Decode Audio/Video
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold text-[#FAF6F0]">Audio &amp; Cloud</h3>
            <ul className="mt-3 space-y-2 text-[13px] text-[#D5C8BC]">
              <li>
                <button
                  type="button"
                  onClick={onOpenAudioSettings}
                  className="hover:text-[#FAF6F0]"
                >
                  Audio &amp; AWS Settings
                </button>
              </li>
              <li>
                <a
                  href="https://github.com/rajat414-codex/andaaz-se"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#FAF6F0]"
                >
                  GitHub Repo
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-5 text-[12px] text-[#B9ABA0]">
          <p>© 2026 AndaaZ Se</p>
          <p>100% Real Photos • Exact ml/g + Household Units</p>
        </div>
      </div>
    </footer>
  );
};
