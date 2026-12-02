import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { GuestPass } from '../types';
import { FIBERS_CLUB_INFO } from '../lib/clubData';
import { fetchGuestPassByCode } from '../lib/supabase';
import { FibersLogo } from './FibersLogo';

interface GuestPassPublicViewProps {
  passCode: string;
  onOpenMemberApp: () => void;
}

function formatRemaining(expiresAtIso: string, nowMs: number): {
  expired: boolean;
  label: string;
} {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (diffMs <= 0) return { expired: true, label: 'Expired' };
  const totalSecs = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) return { expired: false, label: `${hours}h ${String(mins).padStart(2, '0')}m left` };
  return { expired: false, label: `${mins}m ${String(secs).padStart(2, '0')}s left` };
}

export const GuestPassPublicView: React.FC<GuestPassPublicViewProps> = ({
  passCode,
  onOpenMemberApp,
}) => {
  const [pass, setPass] = useState<GuestPass | null>(null);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void fetchGuestPassByCode(passCode).then((found) => {
      if (active) {
        setPass(found);
        setLoading(false);
      }
    });
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [passCode]);

  const countdown = pass ? formatRemaining(pass.expires_at, nowMs) : null;
  const isRedeemed = pass?.status === 'redeemed';
  const isExpired =
    pass && !isRedeemed && (pass.status === 'expired' || Boolean(countdown?.expired));

  return (
    <div className="fibers-ambient min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 pt-safe-hero pb-[max(env(safe-area-inset-bottom),2rem)]">
        <div>
          <header className="flex items-center justify-between">
            <FibersLogo size="compact" />
            <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-2.5 py-1 text-[10px] font-semibold text-[#38BDF8]">
              Guest Entry Pass
            </span>
          </header>

          <main className="mt-6">
            {loading ? (
              <div className="fibers-surface rounded-3xl p-8 text-center text-sm text-[#94A3B8]">
                Loading your Fibers Club guest pass...
              </div>
            ) : !pass ? (
              <div className="fibers-surface rounded-3xl p-6 text-center">
                <XCircle className="mx-auto h-10 w-10 text-rose-400" />
                <h1 className="mt-3 font-display text-lg font-bold text-[#F8FAFC]">
                  Guest Pass Not Found
                </h1>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Code <span className="font-mono text-[#F8FAFC]">{passCode}</span> could not be located. Ask your host member to resend the invite.
                </p>
              </div>
            ) : (
              <section className="fibers-surface rounded-[28px] p-5 text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 py-1 text-[11px] font-semibold text-[#38BDF8]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Valid for 24 Hours • Single Entry
                </div>

                <h1 className="mt-4 font-display text-2xl font-bold text-[#F8FAFC]">
                  {pass.guest_name}
                </h1>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Invited by <span className="font-semibold text-[#F8FAFC]">{pass.member_name}</span>
                </p>

                <div className="mt-5 flex justify-center">
                  <div className="rounded-3xl bg-white p-4 shadow-xl">
                    <QRCodeSVG
                      value={pass.pass_code}
                      size={220}
                      bgColor="#FFFFFF"
                      fgColor="#070D19"
                      level="H"
                    />
                    <p className="mt-2.5 font-mono text-sm font-bold tracking-[0.18em] text-[#070D19]">
                      {pass.pass_code}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-center gap-2">
                  {isRedeemed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-xs font-semibold text-[#94A3B8]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Already Redeemed
                    </span>
                  ) : isExpired ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300">
                      <XCircle className="h-3.5 w-3.5" />
                      Expired
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAB308]/35 bg-[#EAB308]/12 px-3 py-1 font-mono text-xs font-semibold text-[#EAB308]">
                      <Clock className="h-3.5 w-3.5" />
                      {countdown?.label}
                    </span>
                  )}
                </div>

                <div className="mt-5 space-y-1.5 border-t border-white/10 pt-4 text-xs text-[#94A3B8]">
                  <p className="flex items-center justify-center gap-1.5 text-[#F8FAFC]">
                    <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" />
                    {FIBERS_CLUB_INFO.address}
                  </p>
                  <p>Open Daily · {FIBERS_CLUB_INFO.hours}</p>
                </div>
              </section>
            )}
          </main>
        </div>

        <footer className="mt-6 text-center">
          <button
            type="button"
            onClick={onOpenMemberApp}
            className="text-xs font-medium text-[#38BDF8] hover:underline"
          >
            Are you a Fibers Club member? Open Member App →
          </button>
        </footer>
      </div>
    </div>
  );
};
