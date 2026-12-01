import React from 'react';

interface FibersLogoProps {
  size?: 'compact' | 'hero';
  showLocationPill?: boolean;
  className?: string;
}

export const FibersLogo: React.FC<FibersLogoProps> = ({
  size = 'compact',
  showLocationPill = true,
  className = '',
}) => {
  const isHero = size === 'hero';

  return (
    <div className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <img
        src="/fibers-logo.png"
        alt="Fibers — the wellbeing club"
        width={1022}
        height={521}
        className={`aspect-[1022/521] w-auto shrink-0 object-contain select-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] ${
          isHero ? 'h-12 max-w-[140px]' : 'h-7 max-w-[80px]'
        }`}
      />

      {showLocationPill && (
        <span
          className={`inline-flex shrink-0 items-center rounded-full border border-[#38BDF8]/30 bg-[#103778]/55 font-semibold tracking-[0.12em] text-[#38BDF8] uppercase ${
            isHero ? 'px-2.5 py-1 text-[10px]' : 'px-2 py-0.5 text-[8.5px]'
          }`}
        >
          HELIOPOLIS
        </span>
      )}
    </div>
  );
};
