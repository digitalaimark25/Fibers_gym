import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Clock,
  FastForward,
  Flame,
  MapPin,
  QrCode,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  ActiveSession,
  AppTab,
  GymStatus,
  MemberProfile,
  RecoveryBooking,
} from '../types';
import {
  FIBERS_CLUB_INFO,
  formatSlotLabel,
  getOccupancyMeta,
  RECOVERY_FACILITIES,
} from '../lib/clubData';

interface HomeDashboardProps {
  member: MemberProfile;
  gymStatus: GymStatus;
  myBookings: RecoveryBooking[];
  activeSessions: ActiveSession[];
  remainingGuestPasses: number;
  onNavigate: (tab: AppTab) => void;
  onUpdateGymStatus: (
    patch: Partial<Pick<GymStatus, 'is_open' | 'current_capacity'>>
  ) => Promise<void>;
  onFastForwardSessions: () => Promise<void>;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  member,
  gymStatus,
  myBookings,
  activeSessions,
  remainingGuestPasses,
  onNavigate,
  onUpdateGymStatus,
  onFastForwardSessions,
}) => {
  const [simOpen, setSimOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [draftCapacity, setDraftCapacity] = useState(gymStatus.current_capacity);
  const isDraggingRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!isDraggingRef.current) {
      setDraftCapacity(gymStatus.current_capacity);
    }
  }, [gymStatus.current_capacity]);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const occupancy = getOccupancyMeta(
    draftCapacity,
    gymStatus.max_capacity
  );

  // Derive realistic zone statuses from overall live capacity
  const mainFloorPct = Math.min(100, Math.round(occupancy.pct * 1.06));
  const ladiesAreaPct = Math.min(100, Math.round(occupancy.pct * 0.78));
  const recoveryPct = Math.min(100, Math.round(occupancy.pct * 0.88));

  const zoneStatusLabel = (pct: number) => {
    if (!gymStatus.is_open) return { text: 'Closed', tone: 'text-[#94A3B8] bg-white/5' };
    if (pct < 45) return { text: 'Quiet', tone: 'text-emerald-300 bg-emerald-500/15' };
    if (pct <= 75) return { text: 'Moderate', tone: 'text-[#38BDF8] bg-[#38BDF8]/15' };
    return { text: 'Busy', tone: 'text-amber-300 bg-amber-500/15' };
  };

  const zones = [
    { name: 'Main Floor', status: zoneStatusLabel(mainFloorPct) },
    { name: 'Ladies Area', status: zoneStatusLabel(ladiesAreaPct) },
    { name: 'Sauna & Recovery', status: zoneStatusLabel(recoveryPct) },
  ];

  const nextConfirmedBooking = myBookings.find((b) => b.status === 'confirmed');

  const handleSimUpdate = async (
    patch: Partial<Pick<GymStatus, 'is_open' | 'current_capacity'>>
  ) => {
    if (typeof patch.current_capacity === 'number') {
      setDraftCapacity(patch.current_capacity);
    }
    setUpdating(true);
    try {
      await onUpdateGymStatus(patch);
    } finally {
      setUpdating(false);
    }
  };

  const handleSliderChange = (nextVal: number) => {
    setDraftCapacity(nextVal);
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      void onUpdateGymStatus({ current_capacity: nextVal });
    }, 180);
  };

  const commitSliderNow = (val: number) => {
    isDraggingRef.current = false;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    void onUpdateGymStatus({ current_capacity: val });
  };

  const firstName = member.full_name.split(' ')[0];

  return (
    <div className="tab-enter space-y-4">
      {/* Greeting & Branch Identity */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#94A3B8]">Welcome back,</p>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
            {firstName}
          </h1>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
            member.tier === 'VIP'
              ? 'border-[#EAB308]/40 bg-[#EAB308]/15 text-[#FACC15]'
              : member.tier === 'Platinum'
                ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]'
                : 'border-amber-400/30 bg-amber-500/10 text-amber-300'
          }`}
        >
          {member.tier}
          {member.member_since ? ` · '${member.member_since.slice(-2)}` : ''}
        </span>
      </div>

      {/* Open / Closed Status Banner */}
      <section
        aria-label="Club Operating Status"
        className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
          gymStatus.is_open
            ? 'border-emerald-400/25 bg-gradient-to-r from-emerald-500/12 via-[#0E1A2F] to-[#0E1A2F]'
            : 'border-rose-400/25 bg-gradient-to-r from-rose-500/12 via-[#0E1A2F] to-[#0E1A2F]'
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`relative flex h-2.5 w-2.5 shrink-0 rounded-full ${
              gymStatus.is_open ? 'bg-emerald-400' : 'bg-rose-400'
            }`}
          >
            {gymStatus.is_open && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
          </span>
          <div>
            <p className="text-xs font-semibold text-[#F8FAFC]">
              {gymStatus.is_open
                ? 'Heliopolis Club is Open Now'
                : 'Heliopolis Club is Closed'}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#94A3B8]">
              <Clock className="h-3 w-3 text-[#38BDF8]" />
              Daily {gymStatus.operating_hours}
            </p>
          </div>
        </div>
        <span className="rounded-lg border border-white/10 bg-[#070D19]/70 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#94A3B8] uppercase">
          Al Golf
        </span>
      </section>

      {/* Live Occupancy Meter Card */}
      <section
        aria-label="Live Club Occupancy"
        className="fibers-surface rounded-3xl p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
              <Activity className="h-3.5 w-3.5 text-[#38BDF8]" />
              Live Club Occupancy
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-display text-4xl font-extrabold text-[#F8FAFC]">
                {gymStatus.is_open ? `${occupancy.pct}%` : '0%'}
              </span>
              <span className="text-xs text-[#94A3B8]">
                {gymStatus.is_open
                  ? `${draftCapacity} / ${gymStatus.max_capacity} members`
                  : 'Club closed'}
              </span>
            </div>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              gymStatus.is_open
                ? occupancy.badgeClass
                : 'border-white/10 bg-white/5 text-[#94A3B8]'
            }`}
          >
            {gymStatus.is_open ? occupancy.label : 'Closed'}
          </span>
        </div>

        {/* Animated Occupancy Bar */}
        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#070D19] p-0.5 ring-1 ring-white/10">
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-all duration-150 ease-out ${
              gymStatus.is_open ? occupancy.barClass : 'from-slate-600 to-slate-700'
            }`}
            style={{ width: `${gymStatus.is_open ? Math.max(4, occupancy.pct) : 0}%` }}
          />
        </div>

        <p className="mt-3 text-xs text-[#94A3B8]">
          {gymStatus.is_open
            ? occupancy.summary
            : 'Opens tomorrow at 6:00 AM · 22 Ahmed Tayseer St, Al Golf.'}
        </p>

        {/* Zone-Level Status Pills */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {zones.map((zone) => (
            <div
              key={zone.name}
              className="rounded-2xl border border-white/8 bg-[#070D19]/75 px-2.5 py-2.5 text-center"
            >
              <p className="truncate text-[10.5px] font-medium text-[#94A3B8]">
                {zone.name}
              </p>
              <span
                className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${zone.status.tone}`}
              >
                {zone.status.text}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Upcoming Recovery Banner (if member has an active booking) */}
      {nextConfirmedBooking && (
        <button
          type="button"
          onClick={() => onNavigate('recovery')}
          className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-[#EAB308]/30 bg-gradient-to-r from-[#EAB308]/12 via-[#0E1A2F] to-[#0E1A2F] px-4 py-3 text-left transition active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAB308]/15 text-[#EAB308]">
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#F8FAFC]">
                Upcoming: {RECOVERY_FACILITIES[nextConfirmedBooking.facility].shortName}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                {formatSlotLabel(nextConfirmedBooking.time_slot)} · Code{' '}
                <span className="font-mono text-[#EAB308]">
                  {nextConfirmedBooking.booking_code}
                </span>
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[#EAB308]">View →</span>
        </button>
      )}

      {/* Quick Actions */}
      <section aria-label="Quick Actions" className="space-y-2.5">
        <h2 className="px-1 font-display text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
          Quick Actions
        </h2>

        <div className="grid grid-cols-1 gap-2.5">
          <button
            id="quick-action-qr"
            type="button"
            onClick={() => onNavigate('pass')}
            className="fibers-surface flex min-h-16 w-full items-center justify-between rounded-2xl p-4 text-left transition hover:border-[#38BDF8]/40 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white shadow-[0_6px_18px_-6px_rgba(56,189,248,0.7)]">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-[#F8FAFC]">
                  My QR Pass
                </p>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Instant front-desk entry · {member.membership_id}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#38BDF8]">Open</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              id="quick-action-recovery"
              type="button"
              onClick={() => onNavigate('recovery')}
              className="fibers-surface flex min-h-28 flex-col justify-between rounded-2xl p-4 text-left transition hover:border-[#EAB308]/40 active:scale-[0.99]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAB308]/15 text-[#EAB308]">
                <Flame className="h-5 w-5" />
              </div>
              <div className="mt-3">
                <p className="font-display text-sm font-bold text-[#F8FAFC]">
                  Book Recovery
                </p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                  Sauna, Steam & Jacuzzi
                </p>
              </div>
            </button>

            <button
              id="quick-action-guest"
              type="button"
              onClick={() => onNavigate('guests')}
              className="fibers-surface flex min-h-28 flex-col justify-between rounded-2xl p-4 text-left transition hover:border-[#38BDF8]/40 active:scale-[0.99]"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#38BDF8]/15 text-[#38BDF8]">
                  <UserPlus className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] font-semibold text-[#F8FAFC]">
                  {remainingGuestPasses} left
                </span>
              </div>
              <div className="mt-3">
                <p className="font-display text-sm font-bold text-[#F8FAFC]">
                  Send Guest Pass
                </p>
                <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                  WhatsApp or SMS invite
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Collapsible Live Occupancy & Open-Status Simulator */}
      <section
        aria-label="Live Occupancy Simulator"
        className="rounded-2xl border border-white/10 bg-[#0E1A2F]/70"
      >
        <button
          id="toggle-occupancy-simulator"
          type="button"
          onClick={() => setSimOpen((prev) => !prev)}
          className="flex min-h-12 w-full items-center justify-between px-4 py-3 text-left"
        >
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-[#38BDF8]" />
            <span className="text-xs font-semibold text-[#F8FAFC]">
              Live Occupancy & Open-Status Simulator
            </span>
          </div>
          {simOpen ? (
            <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
          )}
        </button>

        {simOpen && (
          <div className="space-y-4 border-t border-white/10 px-4 pt-3.5 pb-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#94A3B8]">Branch Status</span>
              <button
                id="sim-toggle-open"
                type="button"
                disabled={updating}
                onClick={() => handleSimUpdate({ is_open: !gymStatus.is_open })}
                className={`min-h-10 rounded-xl px-3.5 text-xs font-semibold transition ${
                  gymStatus.is_open
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35'
                    : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/35'
                }`}
              >
                {gymStatus.is_open ? 'Club Open (Tap to Close)' : 'Club Closed (Tap to Open)'}
              </button>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-[#94A3B8]">
                  <Users className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Members Inside
                </span>
                <span className="font-mono font-semibold text-[#F8FAFC]">
                  {draftCapacity} / {gymStatus.max_capacity}
                </span>
              </div>
              <input
                id="sim-capacity-slider"
                type="range"
                min={0}
                max={gymStatus.max_capacity}
                value={draftCapacity}
                onPointerDown={() => {
                  isDraggingRef.current = true;
                }}
                onPointerUp={(e) =>
                  commitSliderNow(Number((e.target as HTMLInputElement).value))
                }
                onTouchEnd={(e) =>
                  commitSliderNow(Number((e.target as HTMLInputElement).value))
                }
                onChange={(e) => handleSliderChange(Number(e.target.value))}
                className="h-3 w-full cursor-pointer appearance-none rounded-lg bg-[#070D19] accent-[#38BDF8] touch-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  handleSimUpdate({ is_open: true, current_capacity: 36 })
                }
                className="min-h-10 rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-xs font-semibold text-emerald-300 active:scale-95"
              >
                Quiet (26%)
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSimUpdate({ is_open: true, current_capacity: 84 })
                }
                className="min-h-10 rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/10 text-xs font-semibold text-[#38BDF8] active:scale-95"
              >
                Moderate (60%)
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSimUpdate({ is_open: true, current_capacity: 118 })
                }
                className="min-h-10 rounded-xl border border-amber-400/25 bg-amber-500/10 text-xs font-semibold text-amber-300 active:scale-95"
              >
                Busy (84%)
              </button>
            </div>

            {/* Active 75-Min Floor Sessions + Fast-Forward +75m (Demo) */}
            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#070D19]/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  Active 75-Min Floor Sessions
                </span>
                <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#38BDF8]">
                  {activeSessions.length} active
                </span>
              </div>

              {activeSessions.length > 0 ? (
                <div className="max-h-32 space-y-1.5 overflow-y-auto">
                  {activeSessions.map((sess) => {
                    const minsLeft = Math.max(
                      1,
                      Math.ceil((new Date(sess.expires_at).getTime() - nowMs) / 60_000)
                    );
                    return (
                      <div
                        key={sess.id}
                        className="flex items-center justify-between rounded-xl border border-white/8 bg-[#0E1A2F]/80 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-semibold text-[#F8FAFC]">
                            {sess.holder_name}
                          </span>
                          <span className="ml-1.5 text-[10px] text-[#94A3B8] uppercase">
                            ({sess.session_type})
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[10.5px] font-semibold text-[#EAB308]">
                          {minsLeft}m left
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-[#94A3B8]">
                  Scan any QR in Staff to start a 75-min floor session (+1 occupancy).
                </p>
              )}

              <button
                id="fast-forward-75m-btn"
                type="button"
                disabled={updating}
                onClick={() => void onFastForwardSessions()}
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#EAB308]/35 bg-[#EAB308]/12 px-3 text-xs font-semibold text-[#EAB308] transition active:scale-95 disabled:opacity-50"
              >
                <FastForward className="h-3.5 w-3.5" />
                Fast-Forward +75m (Demo)
              </button>
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
              <Sparkles className="h-3 w-3 text-[#38BDF8]" />
              Updates sync in real time to Supabase & localStorage.
            </p>
          </div>
        )}
      </section>

      {/* Club Address Footer Card */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-white/8 bg-[#0E1A2F]/40 px-3.5 py-2.5 text-[11px] text-[#94A3B8]">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
        <span>{FIBERS_CLUB_INFO.address}</span>
      </div>
    </div>
  );
};
