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
      <div
        className={`inline-flex shrink-0 items-center justify-center bg-white shadow-[0_8px_24px_-8px_rgba(56,189,248,0.4)] ring-1 ring-white/20 ${
          isHero ? 'rounded-2xl px-3.5 py-2' : 'rounded-xl px-2.5 py-1'
        }`}
      >
        <img
          src="/fibers-logo.png"
          alt="Fibers — the wellbeing club"
          className={`w-auto object-contain select-none ${
            isHero ? 'h-12' : 'h-7'
          }`}
        />
      </div>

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
