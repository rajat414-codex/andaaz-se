import React from 'react';
import { AppRoute } from '../../types/heirloom';
import { BrandMark } from './BrandMark';

interface FooterProps {
  onNavigate: (next: AppRoute) => void;
  onScrollHowItWorks: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onScrollHowItWorks }) => {
  return (
    <footer className="mt-auto bg-[#2A1B15] text-[#FAF6F0]">
      <div className="mx-auto max-w-[1200px] px-5 pt-14 pb-8 sm:px-8">
        <div className="grid gap-10 border-b border-[#47332A] pb-12 md:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
          <div>
            <BrandMark inverted onClick={() => onNavigate({ view: 'home' })} />
            <p className="mt-4 max-w-[280px] text-[13px] leading-relaxed text-[#D5C8BC]">
              A culinary heirloom platform dedicated to preserving traditional Indian family
              recipes, sensory cues, and kitchen wisdom through thoughtful AI.
            </p>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold tracking-wide text-[#FAF6F0]">Explore</h3>
            <ul className="mt-3.5 space-y-2.5 text-[13px] text-[#D5C8BC]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'explore' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Recipes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'explore' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Categories
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'dashboard' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Collections
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'explore' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Seasonal
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold tracking-wide text-[#FAF6F0]">How It Works</h3>
            <ul className="mt-3.5 space-y-2.5 text-[13px] text-[#D5C8BC]">
              <li>
                <button type="button" onClick={onScrollHowItWorks} className="hover:text-[#FAF6F0]">
                  Process
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'record' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Smart Capture
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'cook', recipeId: 'gajar-ka-halwa' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Cooking Mode
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold tracking-wide text-[#FAF6F0]">About</h3>
            <ul className="mt-3.5 space-y-2.5 text-[13px] text-[#D5C8BC]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'home' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Our Story
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'home' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Mission
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'record' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Preserve Memories
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-[13px] font-semibold tracking-wide text-[#FAF6F0]">Contact</h3>
            <ul className="mt-3.5 space-y-2.5 text-[13px] text-[#D5C8BC]">
              <li>
                <a href="mailto:hello@andaazse.com" className="hover:text-[#FAF6F0]">
                  Support
                </a>
              </li>
              <li>
                <a href="mailto:hello@andaazse.com" className="hover:text-[#FAF6F0]">
                  Inquiries
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'home' })}
                  className="hover:text-[#FAF6F0]"
                >
                  Privacy Policy
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-6 text-[12px] text-[#B9ABA0]">
          <p>© 2026 AndaaZ Se. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <span>Privacy Policy</span>
            <span>Terms of Service</span>
            <span>Support</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
