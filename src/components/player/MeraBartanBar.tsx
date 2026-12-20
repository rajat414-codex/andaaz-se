import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Minus, Plus, Scale } from 'lucide-react';
import { BartanVessel, MERA_BARTAN_VESSELS, VesselId } from '../../utils/measurements';
import { AwsConfigState } from '../../types/cooking';
import { RealPhotoPiP } from '../media/RealPhotoPiP';

interface MeraBartanBarProps {
  selectedVessel: BartanVessel;
  servings: number;
  baseServings: number;
  awsConfig: AwsConfigState;
  variant?: 'dark' | 'light';
  onSelectVessel: (vesselId: VesselId) => void;
  onChangeServings: (next: number) => void;
}

/**
 * Refined SaaS "Mera Bartan" dropdown popover + crisp tabular-nums servings control.
 * Supports click-outside and Escape key dismissal.
 */
export const MeraBartanBar: React.FC<MeraBartanBarProps> = ({
  selectedVessel,
  servings,
  baseServings,
  awsConfig,
  onSelectVessel,
  onChangeServings,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
          open
            ? 'border-[#1F1612]/25 bg-[#F4ECE2] text-[#1F1612]'
            : 'border-[#E8E0D6] bg-white text-[#1F1612] hover:bg-[#F4ECE2]/70'
        }`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Scale className="h-3.5 w-3.5 shrink-0 text-[#5D5149]" strokeWidth={1.75} />
        <span className="hidden sm:inline">{selectedVessel.name}</span>
        <span className="rounded bg-[#F4ECE2] px-1.5 py-0.5 text-[11px] font-medium text-[#5D5149] tabular-nums">
          {servings} srv
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#8A7E75] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="shadow-stage absolute right-0 top-11 z-50 w-[320px] max-w-[calc(100vw-24px)] rounded-xl border border-[#E8E0D6] bg-white p-3.5 text-[#1F1612]"
        >
          {/* Servings Calibration Row */}
          <div className="flex items-center justify-between border-b border-[#E8E0D6] pb-3">
            <div>
              <p className="text-[12px] font-semibold text-[#1F1612]">Servings</p>
              <p className="text-[11px] text-[#8A7E75]">
                Auto-scales every metric &amp; household unit
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#E8E0D6] bg-[#FAF6F0] p-0.5">
              <button
                type="button"
                onClick={() => onChangeServings(Math.max(1, servings - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#1F1612] hover:bg-white"
                aria-label="Decrease servings"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[32px] text-center text-[13px] font-semibold tabular-nums">
                {servings}
              </span>
              <button
                type="button"
                onClick={() => onChangeServings(Math.min(12, servings + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#1F1612] hover:bg-white"
                aria-label="Increase servings"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Mera Bartan Vessel Grid */}
          <div className="pt-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-[0.06em] text-[#8A7E75] uppercase">
                Household Vessel (Liquids)
              </p>
              {servings !== baseServings && (
                <button
                  type="button"
                  onClick={() => onChangeServings(baseServings)}
                  className="text-[11px] font-medium text-[#C65D3B] hover:underline"
                >
                  Reset {baseServings} srv
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {MERA_BARTAN_VESSELS.map((v) => {
                const active = v.id === selectedVessel.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onSelectVessel(v.id);
                      setOpen(false);
                    }}
                    className={`flex items-center gap-2 rounded-lg border p-1.5 text-left transition-colors ${
                      active
                        ? 'border-[#264222] bg-[#F4ECE2]/70'
                        : 'border-[#E8E0D6] bg-white hover:bg-[#FAF6F0]'
                    }`}
                  >
                    <RealPhotoPiP
                      imageKey={v.vaultKey}
                      searchQuery={v.imageSearchQuery}
                      alt={v.name}
                      awsConfig={awsConfig}
                      className="h-9 w-9 shrink-0 rounded-md border-[#E8E0D6] shadow-none"
                      showAttribution={false}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-semibold text-[#1F1612]">{v.name}</p>
                      <p className="text-[10.5px] text-[#5D5149] tabular-nums">{v.scaleLabel}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="font-hindi mt-2.5 text-[10.5px] text-[#8A7E75]">
              तेल/घी/मसाले हमेशा चम्मच से, दूध/पानी बर्तन से।
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
