import React from 'react';

interface BrandMarkProps {
  inverted?: boolean;
  showHindi?: boolean;
  onClick?: () => void;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  inverted = false,
  showHindi = true,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-start text-left focus:outline-none"
      aria-label="AndaaZ Se Home"
    >
      <span className="flex items-baseline gap-1.5 leading-none">
        <span
          className={`font-editorial text-[22px] font-semibold tracking-[-0.02em] ${
            inverted ? 'text-[#FAF6F0]' : 'text-[#201612]'
          }`}
        >
          AndaaZ Se
        </span>
        <span className="mb-1 inline-block h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
        {showHindi && (
          <span
            className={`font-hindi text-[12px] font-semibold ${
              inverted ? 'text-[#DFB6A5]' : 'text-[#C65D3B]'
            }`}
          >
            अंदाज़ से
          </span>
        )}
      </span>
      <span
        className={`mt-0.5 text-[10.5px] italic tracking-[0.01em] ${
          inverted ? 'text-[#D5C8BC]' : 'text-[#75655C]'
        }`}
      >
        Exact Measurements. Zero Guesswork.
      </span>
    </button>
  );
};
