import React from 'react';

interface BrandMarkProps {
  inverted?: boolean;
  compact?: boolean;
  onClick?: () => void;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  inverted = false,
  compact = true,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex shrink-0 items-baseline gap-1 rounded-md text-left whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#264222]/35"
      aria-label="AndaaZ Se Home"
    >
      <span
        className={`font-editorial text-[20px] font-semibold tracking-[-0.025em] leading-none transition-opacity group-hover:opacity-80 ${
          inverted ? 'text-[#FAF6F0]' : 'text-[#1F1612]'
        }`}
      >
        AndaaZ Se
      </span>
      <span
        className="mb-[2px] inline-block h-1.5 w-1.5 rounded-full bg-[#C65D3B]"
        aria-hidden="true"
      />
      {!compact && (
        <span
          className={`ml-1.5 text-[12px] font-medium ${
            inverted ? 'text-[#D5C8BC]' : 'text-[#8A7E75]'
          }`}
        >
          Exact metric + ghar ka naap
        </span>
      )}
    </button>
  );
};
