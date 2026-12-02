import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Clock,
  MessageCircle,
  MessageSquare,
  Phone,
  Share2,
  ShieldCheck,
  Ticket,
  User,
  UserPlus,
} from 'lucide-react';
import type { GuestPass, MemberProfile } from '../types';
import { FIBERS_CLUB_INFO, TIER_GUEST_ALLOWANCE } from '../lib/clubData';
import {
  formatEgyptianPhone,
  normalizeEgyptianPhone,
  toWhatsAppDigits,
} from '../lib/phone';

interface GuestPassHubProps {
  member: MemberProfile;
  allPasses: GuestPass[];
  onCreatePass: (input: { guestName: string; guestPhone: string }) => Promise<GuestPass>;
}

function formatExpiryCountdown(expiresAtIso: string, nowMs: number): {
  expired: boolean;
  label: string;
} {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (diffMs <= 0) {
    return { expired: true, label: 'Expired' };
  }
  const totalSecs = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) {
    return { expired: false, label: `${hours}h ${String(mins).padStart(2, '0')}m left` };
  }
  return { expired: false, label: `${mins}m ${String(secs).padStart(2, '0')}s left` };
}

export const GuestPassHub: React.FC<GuestPassHubProps> = ({
  member,
  allPasses,
  onCreatePass,
}) => {
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Live 1-second tick for 24-hour guest pass expiration countdowns
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const monthlyAllowance = TIER_GUEST_ALLOWANCE[member.tier];

  const myPasses = useMemo(
    () =>
      allPasses
        .filter((p) => p.member_id === member.membership_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [allPasses, member.membership_id]
  );

  // Count passes issued in the current calendar month
  const usedThisMonth = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return myPasses.filter((p) => p.created_at.startsWith(ym)).length;
  }, [myPasses]);

  const remaining = Math.max(0, monthlyAllowance - usedThisMonth);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (remaining <= 0) {
      setError(`You have used all ${monthlyAllowance} monthly guest passes for your ${member.tier} tier.`);
      return;
    }

    if (guestName.trim().length < 2) {
      setError('Enter your guest’s full name.');
      return;
    }

    const normalized = normalizeEgyptianPhone(guestPhone);
    if (!normalized) {
      setError('Enter a valid Egyptian mobile number (e.g. 010XXXXXXXX).');
      return;
    }

    setCreating(true);
    try {
      await onCreatePass({ guestName: guestName.trim(), guestPhone: normalized });
      setGuestName('');
      setGuestPhone('');
    } catch {
      setError('Could not generate guest pass. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const getGuestPassUrl = (passCode: string) => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?guest=${encodeURIComponent(passCode)}`;
  };

  const buildInviteText = (pass: GuestPass) => {
    const expDate = new Date(pass.expires_at).toLocaleString('en-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const passUrl = getGuestPassUrl(pass.pass_code);
    return [
      `Hi ${pass.guest_name}! ${pass.member_name} invited you to train at ${FIBERS_CLUB_INFO.name} ("${FIBERS_CLUB_INFO.tagline}").`,
      `Open your QR Entry Pass: ${passUrl}`,
      `Guest Pass Code: ${pass.pass_code}`,
      `Pass Type: Valid for 24 Hours • Single Entry`,
      `Expires: ${expDate}`,
      `Address: ${FIBERS_CLUB_INFO.address}`,
      `Hours: Daily ${FIBERS_CLUB_INFO.hours}`,
      `Show the QR code at Heliopolis reception for single-entry check-in.`,
    ].join('\n');
  };

  const getWhatsAppHref = (pass: GuestPass) => {
    const digits = toWhatsAppDigits(pass.guest_phone);
    return `https://wa.me/${digits}?text=${encodeURIComponent(buildInviteText(pass))}`;
  };

  const getSmsHref = (pass: GuestPass) => {
    return `sms:${pass.guest_phone}?body=${encodeURIComponent(buildInviteText(pass))}`;
  };

  const handleShareQrImage = async (pass: GuestPass) => {
    const svgEl = document.getElementById(`guest-qr-${pass.pass_code}`);
    if (!svgEl) return;

    const svgData = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);

    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to render QR'));
        img.src = svgUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 760;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Crisp dark-bordered white pass card
      ctx.fillStyle = '#070D19';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(28, 28, 584, 704, 36);
      ctx.fill();

      ctx.fillStyle = '#070D19';
      ctx.textAlign = 'center';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('FIBERS CLUB — HELIOPOLIS', 320, 92);

      ctx.fillStyle = '#0284C7';
      ctx.font = '600 20px sans-serif';
      ctx.fillText('Valid for 24 Hours • Single Entry', 320, 128);

      ctx.drawImage(img, 120, 160, 400, 400);

      ctx.fillStyle = '#070D19';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(pass.pass_code, 320, 610);

      ctx.fillStyle = '#475569';
      ctx.font = '600 22px sans-serif';
      ctx.fillText(`Guest: ${pass.guest_name}`, 320, 654);
      ctx.font = '500 18px sans-serif';
      ctx.fillText('22 Ahmed Tayseer St, Al Golf · 6 AM – 12 AM', 320, 692);

      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!pngBlob) return;

      const file = new File([pngBlob], `${pass.pass_code}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title: `Fibers Club Guest Pass — ${pass.guest_name}`,
          text: buildInviteText(pass),
          files: [file],
        });
      } else {
        const dlUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `${pass.pass_code}.png`;
        a.click();
        URL.revokeObjectURL(dlUrl);
      }
    } catch {
      // User cancelled share sheet
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  };

  return (
    <div className="tab-enter space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-display text-xl font-bold text-[#F8FAFC]">
            Guest Pass Hub
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Static 24-hour single-entry passes · Heliopolis
          </p>
        </div>
        <span className="rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/12 px-3 py-1 text-xs font-semibold text-[#38BDF8]">
          {remaining} / {monthlyAllowance} left
        </span>
      </div>

      {/* Monthly Tier Allowance Tracker */}
      <section
        aria-label="Monthly Guest Pass Allowance"
        className="fibers-surface rounded-2xl p-4"
      >
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#F8FAFC]">
            {member.tier} Monthly Allowance
          </span>
          <span className="text-[#94A3B8]">
            {usedThisMonth} used of {monthlyAllowance}
          </span>
        </div>
        <div className="mt-2.5 flex gap-1.5">
          {Array.from({ length: monthlyAllowance }).map((_, idx) => {
            const isUsed = idx < usedThisMonth;
            return (
              <div
                key={idx}
                className={`h-2 flex-1 rounded-full transition-all ${
                  isUsed
                    ? 'bg-[#38BDF8]/30'
                    : member.tier === 'VIP'
                      ? 'bg-[#EAB308]'
                      : 'bg-[#38BDF8]'
                }`}
              />
            );
          })}
        </div>
      </section>

      {/* Create Named Guest Pass Form */}
      <section
        aria-label="Issue New Guest Pass"
        className="fibers-surface rounded-3xl p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#38BDF8]" />
            <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
              Create 24-Hour Guest Pass
            </h2>
          </div>
          <span className="rounded-full border border-[#EAB308]/30 bg-[#EAB308]/10 px-2 py-0.5 text-[10px] font-semibold text-[#EAB308]">
            Single Entry
          </span>
        </div>

        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
          <div>
            <label
              htmlFor="guest-name-input"
              className="mb-1 block text-xs font-medium text-[#94A3B8]"
            >
              Guest Full Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="guest-name-input"
                type="text"
                placeholder="e.g. Omar Sherif"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="min-h-12 w-full rounded-2xl border border-white/10 bg-[#070D19]/85 py-3 pr-4 pl-10 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none focus:border-[#38BDF8]/70 focus:ring-2 focus:ring-[#38BDF8]/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="guest-phone-input"
              className="mb-1 block text-xs font-medium text-[#94A3B8]"
            >
              Guest Egyptian Mobile
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                id="guest-phone-input"
                type="tel"
                inputMode="tel"
                placeholder="010 9876 5432"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                className="min-h-12 w-full rounded-2xl border border-white/10 bg-[#070D19]/85 py-3 pr-4 pl-10 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none focus:border-[#38BDF8]/70 focus:ring-2 focus:ring-[#38BDF8]/20"
              />
            </div>
            {normalizeEgyptianPhone(guestPhone) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-[#38BDF8]">
                <CheckCircle2 className="h-3 w-3" />
                {formatEgyptianPhone(normalizeEgyptianPhone(guestPhone)!)}
              </p>
            )}
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <button
            id="generate-guest-pass-btn"
            type="submit"
            disabled={creating || remaining <= 0}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#103778] via-[#1D4ED8] to-[#0EA5E9] px-4 text-sm font-semibold text-white shadow-[0_10px_26px_-10px_rgba(29,78,216,0.85)] transition active:scale-[0.98] disabled:opacity-45"
          >
            <Ticket className="h-4 w-4" />
            {creating
              ? 'Generating Static Pass...'
              : remaining > 0
                ? 'Generate 24h Static QR Pass'
                : 'Monthly Allowance Reached'}
          </button>
        </form>
      </section>

      {/* Issued Guest Passes List */}
      <section aria-label="Issued Guest Passes" className="space-y-2.5">
        <h2 className="px-1 font-display text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
          Issued Guest Passes ({myPasses.length})
        </h2>

        {myPasses.length === 0 ? (
          <div className="fibers-surface rounded-2xl p-5 text-center text-xs text-[#94A3B8]">
            No guest passes issued yet. Create one above to share a 24-hour WhatsApp or SMS invite.
          </div>
        ) : (
          <div className="space-y-3">
            {myPasses.map((pass) => {
              const isRedeemed = pass.status === 'redeemed';
              const countdown = formatExpiryCountdown(pass.expires_at, nowMs);
              const isExpired = !isRedeemed && (pass.status === 'expired' || countdown.expired);

              const statusBadge = isRedeemed
                ? 'border-white/15 bg-white/8 text-[#94A3B8]'
                : isExpired
                  ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                  : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300';

              const statusText = isRedeemed
                ? 'redeemed'
                : isExpired
                  ? 'expired'
                  : 'active';

              return (
                <article
                  key={pass.id}
                  className="fibers-surface rounded-3xl p-4"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="shrink-0 rounded-2xl bg-white p-2">
                      <QRCodeSVG
                        id={`guest-qr-${pass.pass_code}`}
                        value={pass.pass_code}
                        size={74}
                        bgColor="#FFFFFF"
                        fgColor="#070D19"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-display text-sm font-bold text-[#F8FAFC]">
                          {pass.guest_name}
                        </p>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadge}`}
                        >
                          {statusText}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        {formatEgyptianPhone(pass.guest_phone)}
                      </p>

                      {/* Valid for 24 Hours • Single Entry Badge */}
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                        <ShieldCheck className="h-3 w-3" />
                        Valid for 24 Hours • Single Entry
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-[#070D19]/85 px-2 py-0.5 font-mono text-xs font-bold text-[#F8FAFC]">
                          {pass.pass_code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-medium ${
                            isRedeemed
                              ? 'text-[#94A3B8]'
                              : isExpired
                                ? 'text-rose-300'
                                : 'text-[#EAB308]'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {isRedeemed ? 'Used' : countdown.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 1-Tap Share Actions */}
                  <div className="mt-3.5 space-y-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => void handleShareQrImage(pass)}
                      className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#103778] to-[#1D4ED8] px-3 text-xs font-semibold text-white ring-1 ring-[#38BDF8]/30 transition active:scale-95"
                    >
                      <Share2 className="h-4 w-4 text-[#38BDF8]" />
                      Share QR Image (WhatsApp / Messages)
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={getWhatsAppHref(pass)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/18 px-3 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30 transition active:scale-95"
                      >
                        <MessageCircle className="h-4 w-4" />
                        WhatsApp Link
                      </a>
                      <a
                        href={getSmsHref(pass)}
                        className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#38BDF8]/15 px-3 text-xs font-semibold text-[#38BDF8] ring-1 ring-[#38BDF8]/30 transition active:scale-95"
                      >
                        <MessageSquare className="h-4 w-4" />
                        SMS Link
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
