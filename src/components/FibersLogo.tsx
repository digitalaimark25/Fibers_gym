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
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <img
        src="/fibers-logo.png"
        alt="Fibers — the wellbeing club"
        className={`w-auto shrink-0 object-contain select-none drop-shadow-[0_0_12px_rgba(248,250,252,0.28)] ${
          isHero ? 'h-14' : 'h-8'
        }`}
      />

      {showLocationPill && (
        <span
          className={`inline-flex items-center rounded-full border border-[#38BDF8]/30 bg-[#103778]/55 font-semibold tracking-[0.14em] text-[#38BDF8] uppercase ${
            isHero ? 'px-2.5 py-1 text-[10.5px]' : 'px-2 py-0.5 text-[9px]'
          }`}
        >
          HELIOPOLIS
        </span>
      )}
    </div>
  );
};
