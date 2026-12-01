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
  const uid = isHero ? 'hero' : 'compact';

  return (
    <div className={`inline-flex items-center ${isHero ? 'gap-3.5' : 'gap-2.5'} ${className}`}>
      {/* Minimalist chrome/cyan flowing figure emblem */}
      <div
        className={`relative flex shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#103778]/70 via-[#0E1A2F] to-[#070D19] shadow-[0_8px_24px_-8px_rgba(56,189,248,0.45)] ${
          isHero ? 'h-14 w-14' : 'h-10 w-10 rounded-xl'
        }`}
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={isHero ? 'h-10 w-10' : 'h-7 w-7'}
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={`fibersChrome-${uid}`}
              x1="14"
              y1="10"
              x2="50"
              y2="54"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="48%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
            <linearGradient
              id={`fibersCyan-${uid}`}
              x1="28"
              y1="26"
              x2="48"
              y2="52"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <circle cx="35.5" cy="14.5" r="4.2" fill={`url(#fibersChrome-${uid})`} />
          <path
            d="M19 27.5C25.5 21.5 36.5 21.2 46 16.5C40.5 25 33.8 29.6 27.6 34.4C23.2 37.8 20.8 45.2 22.8 53.5C17.2 46.4 16.2 34.6 19 27.5Z"
            fill={`url(#fibersChrome-${uid})`}
          />
          <path
            d="M29.2 37.2C35.8 32 43.2 29.4 48.8 27.8C45 36.8 38.6 44 31.6 53.2C32 46.6 31.6 41.6 29.2 37.2Z"
            fill={`url(#fibersCyan-${uid})`}
          />
        </svg>
      </div>

      {/* Geometric lowercase wordmark + subtitle + HELIOPOLIS pill */}
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-2">
          <span
            className={`font-display font-extrabold lowercase tracking-[-0.045em] text-[#F8FAFC] ${
              isHero ? 'text-[30px]' : 'text-[21px]'
            }`}
          >
            fibers
          </span>
          {showLocationPill && (
            <span className="inline-flex items-center rounded-full border border-[#38BDF8]/30 bg-[#103778]/50 px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.14em] text-[#38BDF8] uppercase">
              HELIOPOLIS
            </span>
          )}
        </div>
        <span
          className={`mt-0.5 font-medium tracking-[0.16em] text-[#94A3B8] lowercase ${
            isHero ? 'text-[11px]' : 'text-[9.5px]'
          }`}
        >
          the wellbeing club
        </span>
      </div>
    </div>
  );
};
