import React from 'react';
import { Flame, Home, QrCode, ScanLine, Users } from 'lucide-react';
import type { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
  upcomingRecoveryCount?: number;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'pass', label: 'Pass', icon: QrCode },
  { id: 'recovery', label: 'Recovery', icon: Flame },
  { id: 'guests', label: 'Guests', icon: Users },
  { id: 'staff', label: 'Staff', icon: ScanLine },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onChange,
  upcomingRecoveryCount = 0,
}) => {
  return (
    <nav
      aria-label="Primary app navigation"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-white/10 bg-[#070D19]/92 backdrop-blur-xl pb-safe"
    >
      <div className="grid grid-cols-5 px-1.5 pt-1.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              id={`nav-tab-${id}`}
              type="button"
              onClick={() => onChange(id)}
              className={`relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-all duration-200 active:scale-95 ${
                isActive
                  ? 'text-[#38BDF8]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2.5px] w-7 rounded-full bg-[#38BDF8] shadow-[0_0_12px_#38BDF8]"
                />
              )}
              <div className="relative">
                <Icon
                  className={`h-5 w-5 transition-transform duration-200 ${
                    isActive ? 'scale-105' : ''
                  }`}
                />
                {id === 'recovery' && upcomingRecoveryCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EAB308] px-1 text-[9px] font-bold text-[#070D19]">
                    {upcomingRecoveryCount}
                  </span>
                )}
              </div>
              <span
                className={`text-[10.5px] font-medium tracking-tight ${
                  isActive ? 'font-semibold text-[#F8FAFC]' : 'text-[#94A3B8]'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
