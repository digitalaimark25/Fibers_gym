import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CalendarCheck,
  Check,
  Clock,
  Copy,
  Crown,
  Maximize2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type { MemberProfile, MembershipTier } from '../types';
import { FIBERS_CLUB_INFO, TIER_META } from '../lib/clubData';
import { formatEgyptianPhone } from '../lib/phone';
import {
  get5MinBucket,
  getSecondsUntilNext5MinBucket,
  mintMemberQrToken,
} from '../lib/supabase';

interface MembershipPassScreenProps {
  member: MemberProfile;
  onSwitchTier: (tier: MembershipTier) => void;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MembershipPassScreen: React.FC<MembershipPassScreenProps> = ({
  member,
  onSwitchTier,
}) => {
  const [copied, setCopied] = useState(false);
  const [fullscreenQr, setFullscreenQr] = useState(false);
  const [legacyTurnstileMode, setLegacyTurnstileMode] = useState(false);
  const [dynamicToken, setDynamicToken] = useState<string>(
    () => `FIB1.${member.membership_id}.${get5MinBucket()}.DEMO`
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    getSecondsUntilNext5MinBucket()
  );
  const [refreshing, setRefreshing] = useState(false);

  const tierInfo = TIER_META[member.tier];

  const refreshToken = useCallback(async () => {
    setRefreshing(true);
    try {
      const minted = await mintMemberQrToken(member.membership_id);
      setDynamicToken(minted.token);
      setSecondsLeft(minted.expiresInSeconds);
    } finally {
      setRefreshing(false);
    }
  }, [member.membership_id]);

  // Mint initial token & refresh automatically whenever the 5-minute bucket rolls over
  useEffect(() => {
    void refreshToken();
    let lastBucket = get5MinBucket();

    const interval = window.setInterval(() => {
      const nowBucket = get5MinBucket();
      const remaining = getSecondsUntilNext5MinBucket();
      setSecondsLeft(remaining);

      if (nowBucket !== lastBucket) {
        lastBucket = nowBucket;
        void refreshToken();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [refreshToken]);

  const activeQrValue = legacyTurnstileMode ? member.membership_id : dynamicToken;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(member.membership_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const cardGradient =
    member.tier === 'VIP'
      ? 'from-[#18233B] via-[#101C32] to-[#231B0E] border-[#EAB308]/45'
      : member.tier === 'Platinum'
        ? 'from-[#103778] via-[#0E1A2F] to-[#0A2540] border-[#38BDF8]/45'
        : 'from-[#142952] via-[#0E1A2F] to-[#0A1324] border-white/15';

  const formattedRenewal = new Date(`${member.renewal_date}T00:00:00`).toLocaleDateString(
    'en-EG',
    { month: 'short', day: 'numeric', year: 'numeric' }
  );

  return (
    <div className="tab-enter space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-[#F8FAFC]">
            Digital Club Pass
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Scan at Heliopolis reception turnstiles
          </p>
        </div>
        <button
          id="open-fullscreen-qr-btn"
          type="button"
          onClick={() => setFullscreenQr(true)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 text-xs font-semibold text-[#38BDF8] transition active:scale-95"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Bright QR
        </button>
      </div>

      {/* Apple-Wallet-Style Digital Membership Card */}
      <section
        aria-label="Fibers Club Heliopolis Membership Card"
        className={`relative overflow-hidden rounded-[28px] border bg-gradient-to-br p-5 shadow-[0_24px_50px_-20px_rgba(2,6,23,0.95)] ${cardGradient}`}
      >
        {/* Subtle metallic sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-[#38BDF8]/12 blur-3xl"
        />
        {member.tier === 'VIP' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#EAB308]/16 blur-3xl"
          />
        )}

        {/* Top Row: Brand & Tier Badge */}
        <div className="relative flex items-start justify-between gap-2">
          <div>
            <p className="font-display text-lg font-extrabold lowercase tracking-tight text-[#F8FAFC]">
              fibers
              <span className="ml-2 rounded-full border border-white/15 bg-white/8 px-2 py-0.5 text-[9px] font-semibold tracking-[0.14em] text-[#38BDF8] uppercase">
                Heliopolis
              </span>
            </p>
            <p className="mt-0.5 text-[10px] tracking-[0.16em] text-[#94A3B8] lowercase">
              the wellbeing club
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase ${
              member.tier === 'VIP'
                ? 'bg-[#EAB308]/20 text-[#FACC15] ring-1 ring-[#EAB308]/40'
                : member.tier === 'Platinum'
                  ? 'bg-[#38BDF8]/20 text-[#38BDF8] ring-1 ring-[#38BDF8]/40'
                  : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30'
            }`}
          >
            {member.tier === 'VIP' && <Crown className="h-3 w-3" />}
            {tierInfo.badgeText}
          </span>
        </div>

        {/* Center QR Container */}
        <div className="relative mt-5 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setFullscreenQr(true)}
            aria-label="Tap to enlarge QR code for reception scanning"
            className="group relative rounded-3xl bg-white p-4 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.7)] transition active:scale-[0.98]"
          >
            <QRCodeSVG
              value={activeQrValue}
              size={184}
              bgColor="#FFFFFF"
              fgColor="#070D19"
              level="M"
            />
            <span className="mt-2.5 block text-center font-mono text-xs font-bold tracking-[0.18em] text-[#070D19]">
              {member.membership_id}
            </span>
          </button>

          {/* Ice Cyan 5-Minute Countdown Timer or Legacy Turnstile Indicator */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {legacyTurnstileMode ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-300">
                <QrCode className="h-3.5 w-3.5" />
                Legacy Turnstile ID Mode
              </span>
            ) : (
              <span
                id="qr-refresh-countdown"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 py-1 font-mono text-[11px] font-semibold text-[#38BDF8]"
              >
                <Clock className="h-3.5 w-3.5" />
                Refreshes in {formatCountdown(secondsLeft)}
              </span>
            )}

            {!legacyTurnstileMode && (
              <button
                type="button"
                onClick={() => void refreshToken()}
                disabled={refreshing}
                aria-label="Refresh QR token now"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-[#070D19]/70 text-[#94A3B8] transition hover:text-[#38BDF8] active:scale-95"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          <p className="mt-2 text-center text-[11px] text-[#94A3B8]">
            {legacyTurnstileMode
              ? 'Outputs raw membership ID for legacy turnstile scanners'
              : 'Dynamic 5-min anti-screenshot token · Tap QR for bright screen'}
          </p>
        </div>

        {/* Member Details Grid */}
        <div className="relative mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
          <div>
            <p className="text-[10px] font-medium tracking-wider text-[#94A3B8] uppercase">
              Member Name
            </p>
            <p className="mt-0.5 truncate font-display text-sm font-bold text-[#F8FAFC]">
              {member.full_name}
            </p>
            <p className="mt-0.5 text-[11px] text-[#94A3B8]">
              {formatEgyptianPhone(member.phone)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-medium tracking-wider text-[#94A3B8] uppercase">
              Renewal Date
            </p>
            <p className="mt-0.5 inline-flex items-center justify-end gap-1 font-display text-sm font-bold text-[#F8FAFC]">
              <CalendarCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
              {formattedRenewal}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-400">Active Standing</p>
          </div>
        </div>

        {/* QR Check-In Badge + Copy Membership ID */}
        <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-500/12 px-3 py-1.5 text-[11px] font-semibold text-emerald-300">
            <QrCode className="h-3.5 w-3.5" />
            QR Check-In Active
          </span>

          <button
            id="copy-membership-id-btn"
            type="button"
            onClick={handleCopyId}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-[#070D19]/70 px-3 text-xs font-semibold text-[#F8FAFC] transition active:scale-95"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#38BDF8]" />
                Copy ID
              </>
            )}
          </button>
        </div>
      </section>

      {/* Legacy Turnstile Hardware Toggle */}
      <section className="fibers-surface flex items-center justify-between gap-3 rounded-2xl p-3.5">
        <div>
          <p className="text-xs font-semibold text-[#F8FAFC]">
            Legacy Turnstile Compatibility
          </p>
          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
            Output static {member.membership_id} for older gate readers
          </p>
        </div>
        <button
          id="legacy-turnstile-toggle"
          type="button"
          role="switch"
          aria-checked={legacyTurnstileMode}
          onClick={() => setLegacyTurnstileMode((prev) => !prev)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
            legacyTurnstileMode ? 'bg-[#38BDF8]' : 'bg-white/15'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              legacyTurnstileMode ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </section>

      {/* Tier Perks Summary */}
      <div className="fibers-surface flex items-start gap-3 rounded-2xl p-3.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
        <div>
          <p className="text-xs font-semibold text-[#F8FAFC]">
            {tierInfo.label} Privileges
          </p>
          <p className="mt-0.5 text-xs text-[#94A3B8]">{tierInfo.perks}</p>
        </div>
      </div>

      {/* Demo Tier Switcher */}
      <section
        aria-label="Demo Tier Switcher"
        className="fibers-surface rounded-2xl p-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
            Demo Tier Switcher
          </h2>
          <span className="text-[11px] text-[#38BDF8]">Preview Wallet Card</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(['Gold', 'Platinum', 'VIP'] as MembershipTier[]).map((tier) => {
            const active = member.tier === tier;
            return (
              <button
                key={tier}
                id={`switch-tier-${tier.toLowerCase()}`}
                type="button"
                onClick={() => onSwitchTier(tier)}
                className={`min-h-11 rounded-xl text-xs font-semibold transition active:scale-95 ${
                  active
                    ? tier === 'VIP'
                      ? 'bg-[#EAB308] text-[#070D19] shadow-md'
                      : 'bg-[#1D4ED8] text-white shadow-md'
                    : 'border border-white/10 bg-[#070D19]/70 text-[#94A3B8] hover:text-white'
                }`}
              >
                {tier}
              </button>
            );
          })}
        </div>
      </section>

      {/* Fullscreen Bright-Screen QR Modal */}
      {fullscreenQr && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen Reception QR Pass"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-white px-6 pt-[max(calc(env(safe-area-inset-top)+0.75rem),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)] text-[#070D19]"
        >
          <div className="flex w-full max-w-md items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Sun className="h-4 w-4 text-amber-500" />
              Max Contrast Reception Mode
            </div>
            <button
              id="close-fullscreen-qr-btn"
              type="button"
              onClick={() => setFullscreenQr(false)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-900 active:scale-95"
              aria-label="Close fullscreen QR"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-col items-center text-center">
            <p className="font-display text-lg font-extrabold lowercase tracking-tight text-[#070D19]">
              fibers · heliopolis
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">
              {member.full_name} · {member.tier}
            </p>
            <div className="mt-6 rounded-3xl border-2 border-slate-200 bg-white p-5 shadow-xl">
              <QRCodeSVG
                value={activeQrValue}
                size={240}
                bgColor="#FFFFFF"
                fgColor="#070D19"
                level="H"
              />
            </div>
            <p className="mt-4 font-mono text-lg font-bold tracking-[0.22em] text-[#070D19]">
              {member.membership_id}
            </p>
            <p className="mt-1.5 font-mono text-xs font-semibold text-sky-600">
              {legacyTurnstileMode
                ? 'Legacy Turnstile ID Mode'
                : `Dynamic QR · Refreshes in ${formatCountdown(secondsLeft)}`}
            </p>
            <p className="mt-1 text-xs text-slate-500">{FIBERS_CLUB_INFO.address}</p>
          </div>

          <button
            type="button"
            onClick={() => setFullscreenQr(false)}
            className="min-h-12 w-full max-w-md rounded-2xl bg-[#070D19] text-sm font-semibold text-white active:scale-[0.98]"
          >
            Done Scanning
          </button>
        </div>
      )}
    </div>
  );
};
