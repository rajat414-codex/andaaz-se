import React, { useState } from 'react';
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
 * Compact "Mera Bartan" calibration control:
 * Real photographed Indian vessels + live servings multiplier recalculating every line.
 */
export const MeraBartanBar: React.FC<MeraBartanBarProps> = ({
  selectedVessel,
  servings,
  baseServings,
  awsConfig,
  variant = 'dark',
  onSelectVessel,
  onChangeServings,
}) => {
  const [open, setOpen] = useState(false);
  const isLight = variant === 'light';

  return (
    <div className="relative flex items-center gap-1.5">
      {/* Compact Servings Counter */}
      <div
        className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${
          isLight
            ? 'border border-[#E6DDD2] bg-[#FDFBF8] text-[#201612]'
            : 'bg-[#FFF8EE]/16 text-[#FFF8EE] backdrop-blur-xs hover:scale-[1.03]'
        }`}
      >
        <button
          type="button"
          onClick={() => onChangeServings(Math.max(1, servings - 1))}
          className={`rounded-full p-0.5 transition active:scale-95 ${
            isLight ? 'hover:bg-[#F4ECE2]' : 'hover:bg-white/20'
          }`}
          aria-label="Decrease servings"
        >
          <Minus className="h-3 w-3" />
        </button>
        <span className="min-w-[46px] text-center tabular-nums">{servings} srv</span>
        <button
          type="button"
          onClick={() => onChangeServings(Math.min(12, servings + 1))}
          className={`rounded-full p-0.5 transition active:scale-95 ${
            isLight ? 'hover:bg-[#F4ECE2]' : 'hover:bg-white/20'
          }`}
          aria-label="Increase servings"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      {/* Mera Bartan Dropdown Trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-[0.98] ${
          isLight
            ? 'border border-[#E6DDD2] bg-[#FDFBF8] text-[#201612] hover:border-[#C65D3B] hover:bg-[#F8EBE4]/50'
            : 'bg-[#FFF8EE]/18 text-[#FFF8EE] backdrop-blur-xs hover:scale-[1.03] hover:bg-[#FFF8EE]/28'
        }`}
      >
        <Scale className={`h-3 w-3 ${isLight ? 'text-[#C65D3B]' : 'text-[#E3A02E]'}`} />
        <span className="max-w-[140px] truncate sm:max-w-none">
          {selectedVessel.name} ({selectedVessel.scaleLabel})
        </span>
        <ChevronDown className="h-3 w-3" />
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-40 w-[320px] rounded-2xl border border-[#DFCBB3] bg-[#FFFDF8]/96 p-3 text-[#2B211B] shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-[#EFE3D2] pb-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A5339]">
                Mera Bartan (Liquids & Bulk)
              </p>
              <p className="font-hindi text-[10.5px] text-[#6B5443]">
                तेल/घी/मसाले हमेशा चम्मच से, दूध/पानी बर्तन से
              </p>
            </div>
            {servings !== baseServings && (
              <button
                type="button"
                onClick={() => onChangeServings(baseServings)}
                className="text-[10px] font-semibold text-[#B8533B] underline"
              >
                Reset {baseServings} srv
              </button>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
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
                  className={`flex items-center gap-2 rounded-xl border p-1.5 text-left transition ${
                    active
                      ? 'border-[#C46D4E] bg-[#FDF5EC]'
                      : 'border-[#EFE3D2] bg-white hover:border-[#D7C0A4]'
                  }`}
                >
                  <RealPhotoPiP
                    imageKey={v.vaultKey}
                    searchQuery={v.imageSearchQuery}
                    alt={v.name}
                    awsConfig={awsConfig}
                    className="h-10 w-10 shrink-0 rounded-lg"
                    showAttribution={false}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[10.5px] font-bold text-[#2B211B]">{v.name}</p>
                    <p className="text-[9.5px] font-semibold text-[#9A5339]">{v.scaleLabel}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
