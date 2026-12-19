import React from 'react';
import { Bell, ChevronDown } from 'lucide-react';
import { AppRoute } from '../../types/heirloom';
import { BrandMark } from './BrandMark';

interface NavbarProps {
  route: AppRoute;
  isSignedIn: boolean;
  onNavigate: (next: AppRoute) => void;
  onOpenSignIn: () => void;
  onScrollHowItWorks: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  route,
  isSignedIn,
  onNavigate,
  onOpenSignIn,
  onScrollHowItWorks,
}) => {
  const activeView = route.view;

  const isAppMode = isSignedIn || activeView === 'dashboard' || activeView === 'record' || activeView === 'recipe';

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6DDD2]/90 bg-[#FAF6F0]/94 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <BrandMark onClick={() => onNavigate({ view: 'home' })} />

        <nav className="hidden items-center gap-7 text-[13.5px] font-medium md:flex">
          {isAppMode ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard' })}
                className={`relative py-1 transition ${
                  activeView === 'dashboard'
                    ? 'font-semibold text-[#201612]'
                    : 'text-[#5F534C] hover:text-[#201612]'
                }`}
              >
                Dashboard
                {activeView === 'dashboard' && (
                  <span className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#264222]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'explore' })}
                className={`relative py-1 transition ${
                  activeView === 'explore'
                    ? 'font-semibold text-[#201612]'
                    : 'text-[#5F534C] hover:text-[#201612]'
                }`}
              >
                Explore Recipes
                {activeView === 'explore' && (
                  <span className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#264222]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard' })}
                className="relative py-1 text-[#5F534C] transition hover:text-[#201612]"
              >
                My Recipes
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'home' })}
                className={`relative py-1 transition ${
                  activeView === 'home'
                    ? 'font-semibold text-[#201612]'
                    : 'text-[#5F534C] hover:text-[#201612]'
                }`}
              >
                Home
                {activeView === 'home' && (
                  <span className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#264222]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'explore' })}
                className={`relative py-1 transition ${
                  activeView === 'explore'
                    ? 'font-semibold text-[#201612]'
                    : 'text-[#5F534C] hover:text-[#201612]'
                }`}
              >
                Explore Recipes
                {activeView === 'explore' && (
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
              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard' })}
                className="py-1 text-[#5F534C] transition hover:text-[#201612]"
              >
                My Recipes
              </button>
            </>
          )}
        </nav>

        <div className="flex items-center gap-2.5">
          {isAppMode ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'record' })}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E6DDD2] bg-[#FDFBF8] text-[#5F534C] transition hover:border-[#C65D3B] hover:text-[#201612]"
                title="Activity & Recordings"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard' })}
                className="inline-flex items-center gap-2 rounded-full border border-[#E6DDD2] bg-[#FDFBF8] py-1 pr-3 pl-1 text-[13px] font-medium text-[#201612] shadow-xs transition hover:border-[#C65D3B]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F8EBE4] text-[11px] font-bold text-[#C65D3B]">
                  AS
                </span>
                <span className="hidden sm:inline">Anjali Sharma</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#75655C]" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenSignIn}
                className="rounded-lg border border-[#E6DDD2] bg-[#FDFBF8] px-4 py-2 text-[13px] font-semibold text-[#201612] transition hover:border-[#C65D3B] hover:bg-[#F8EBE4]/50"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'record' })}
                className="rounded-lg bg-[#264222] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#1C3119]"
              >
                Get Started
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
