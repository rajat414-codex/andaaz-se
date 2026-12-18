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
  onSelectVessel: (vesselId: VesselId) => void;
  onChangeServings: (next: number) => void;
}

/**
 * Compact "Mera Bartan" calibration control inside the player header:
 * Real photographed Indian vessels + live servings multiplier recalculating every line.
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

  return (
    <div className="relative flex items-center gap-1.5">
      {/* Compact Servings Counter */}
      <div className="flex items-center gap-1 rounded-full bg-[#FFF8EE]/16 px-2 py-0.5 text-[10.5px] font-semibold text-[#FFF8EE] backdrop-blur-xs transition hover:scale-[1.03]">
        <button
          type="button"
          onClick={() => onChangeServings(Math.max(1, servings - 1))}
          className="rounded-full p-0.5 transition hover:bg-white/20 active:scale-95"
          aria-label="Decrease servings"
        >
          <Minus className="h-2.5 w-2.5" />
        </button>
        <span className="min-w-[44px] text-center">{servings} srv</span>
        <button
          type="button"
          onClick={() => onChangeServings(Math.min(10, servings + 1))}
          className="rounded-full p-0.5 transition hover:bg-white/20 active:scale-95"
          aria-label="Increase servings"
        >
          <Plus className="h-2.5 w-2.5" />
        </button>
      </div>

      {/* Mera Bartan Dropdown Trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8EE]/18 px-2.5 py-1 text-[10.5px] font-semibold text-[#FFF8EE] backdrop-blur-xs transition hover:scale-[1.03] hover:bg-[#FFF8EE]/28 active:scale-[0.98]"
      >
        <Scale className="h-3 w-3 text-[#E3A02E]" />
        <span>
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
