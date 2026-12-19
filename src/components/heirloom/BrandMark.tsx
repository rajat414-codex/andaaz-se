import React from 'react';

interface BrandMarkProps {
  inverted?: boolean;
  onClick?: () => void;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ inverted = false, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-start text-left focus:outline-none"
      aria-label="AndaaZ Se Home"
    >
      <span className="flex items-center gap-1.5 leading-none">
        <span
          className={`font-editorial text-[22px] font-semibold tracking-[-0.02em] ${
            inverted ? 'text-[#FAF6F0]' : 'text-[#201612]'
          }`}
        >
          AndaaZ Se
        </span>
        <span className="mt-0.5 inline-block h-1.5 w-1.5 rounded-full bg-[#C65D3B]" />
      </span>
      <span
        className={`font-editorial mt-0.5 text-[10.5px] italic tracking-[0.01em] ${
          inverted ? 'text-[#D5C8BC]' : 'text-[#75655C]'
        }`}
      >
        Every Recipe Has a Story.
      </span>
    </button>
  );
};
