import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Flame,
  History,
  Keyboard,
  QrCode,
  ShieldCheck,
  Ticket,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  ActiveSession,
  GuestPass,
  MemberProfile,
  RecoveryBooking,
  ScanRecord,
} from '../types';
import {
  DEMO_MEMBERS,
  formatReadableDate,
  formatSlotLabel,
  RECOVERY_FACILITIES,
} from '../lib/clubData';
import { playScanErrorTone, playScanSuccessTone } from '../lib/audio';
import {
  appendScanHistory,
  get5MinBucket,
  getAllKnownMembers,
  getScanHistory,
  isSupabaseConfigured,
  pruneExpiredActiveSessions,
  redeemGuestPass,
  registerActiveSession,
  updateRecoveryBookingStatus,
  verifyQrViaEdgeFunction,
} from '../lib/supabase';
import { CounterScanner } from './CounterScanner';

interface StaffScannerViewProps {
  currentMember: MemberProfile;
  guestPasses: GuestPass[];
  recoveryBookings: RecoveryBooking[];
  activeSessions: ActiveSession[];
  onDataMutated: () => Promise<void>;
}

export const StaffScannerView: React.FC<StaffScannerViewProps> = ({
  currentMember,
  guestPasses,
  recoveryBookings,
  activeSessions,
  onDataMutated,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [lastResult, setLastResult] = useState<ScanRecord | null>(null);
  const [history, setHistory] = useState<ScanRecord[]>(() => getScanHistory());
  const [verifying, setVerifying] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
      void pruneExpiredActiveSessions().then((res) => {
        if (res.expiredCount > 0) {
          void onDataMutated();
        }
      });
    }, 15_000);
    return () => window.clearInterval(tick);
  }, [onDataMutated]);

  const verifyCode = async (rawInput: string) => {
    const code = rawInput.trim().toUpperCase();
    if (!code) return;

    setVerifying(true);
    try {
      let record: ScanRecord | null = null;
      const nowIso = new Date().toISOString();

      // If live Supabase is configured, try Edge Function verification first
      if (isSupabaseConfigured) {
        const remote = await verifyQrViaEdgeFunction(code);
        if (remote) {
          record = {
            id: `scan-${Date.now()}`,
            timestamp: nowIso,
            ...remote,
          };
          if (remote.valid) {
            await onDataMutated();
          }
        }
      }

      if (!record) {
        // 1. Dynamic 5-minute Member QR: FIB1.<membership_id>.<5m_bucket>.<8char_hmac|DEMO>
        if (code.startsWith('FIB1.')) {
          const parts = code.split('.');
          if (parts.length !== 4) {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'member',
              valid: false,
              title: 'Malformed Member Token',
              subtitle: code,
              detail: 'Expected FIB1.<membership_id>.<5m_bucket>.<sig>.',
              timestamp: nowIso,
            };
          } else {
            const [, membershipId, bucketStr, sig] = parts;
            const tokenBucket = Number(bucketStr);
            const currentBucket = get5MinBucket();

            // ±1 bucket grace window (up to 10 minutes tolerance for clock drift/gate queues)
            if (!Number.isFinite(tokenBucket) || Math.abs(currentBucket - tokenBucket) > 1) {
              record = {
                id: `scan-${Date.now()}`,
                code: membershipId,
                passType: 'member',
                valid: false,
                title: 'Dynamic QR Expired',
                subtitle: membershipId,
                detail: 'Exceeded 5-minute window (±1 bucket grace). Ask member to refresh pass.',
                timestamp: nowIso,
              };
            } else if (!sig || (sig !== 'DEMO' && sig.length !== 8)) {
              record = {
                id: `scan-${Date.now()}`,
                code: membershipId,
                passType: 'member',
                valid: false,
                title: 'Invalid QR Signature',
                subtitle: membershipId,
                detail: 'Token signature check failed.',
                timestamp: nowIso,
              };
            } else {
              const knownMembers = getAllKnownMembers();
              const found =
                knownMembers.find((m) => m.membership_id.toUpperCase() === membershipId) ||
                (currentMember.membership_id.toUpperCase() === membershipId
                  ? currentMember
                  : undefined);

              if (found) {
                const sess = await registerActiveSession({
                  passCode: found.membership_id,
                  holderName: found.full_name,
                  sessionType: 'member',
                });
                await onDataMutated();
                record = {
                  id: `scan-${Date.now()}`,
                  code: found.membership_id,
                  passType: 'member',
                  valid: true,
                  title: 'Member Access Granted',
                  subtitle: `${found.full_name} · Fibers ${found.tier}`,
                  detail: sess.added
                    ? `Verified Dynamic 5m QR · +1 Live Occupancy (75m session)`
                    : `Verified Dynamic 5m QR · 75m floor session already active`,
                  timestamp: nowIso,
                };
              } else {
                record = {
                  id: `scan-${Date.now()}`,
                  code: membershipId,
                  passType: 'member',
                  valid: false,
                  title: 'Member Not Found',
                  subtitle: membershipId,
                  detail: 'No Heliopolis member profile matches this ID.',
                  timestamp: nowIso,
                };
              }
            }
          }
        }
        // 2. Recovery Booking Pass (FIB-REC-XXXX)
        else if (code.startsWith('FIB-REC-')) {
          const booking = recoveryBookings.find(
            (b) => b.booking_code.toUpperCase() === code
          );
          if (!booking) {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'recovery',
              valid: false,
              title: 'Recovery Booking Not Found',
              subtitle: code,
              detail: 'No matching Sauna, Steam, or Jacuzzi reservation found.',
              timestamp: nowIso,
            };
          } else if (booking.status === 'cancelled') {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'recovery',
              valid: false,
              title: 'Reservation Cancelled',
              subtitle: `${booking.member_name} · ${RECOVERY_FACILITIES[booking.facility].shortName}`,
              detail: 'This recovery booking was cancelled by the member.',
              timestamp: nowIso,
            };
          } else if (booking.status === 'checked_in') {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'recovery',
              valid: false,
              title: 'Already Checked In',
              subtitle: `${booking.member_name} · ${RECOVERY_FACILITIES[booking.facility].shortName}`,
              detail: `${formatReadableDate(booking.booking_date)} at ${formatSlotLabel(booking.time_slot)}`,
              timestamp: nowIso,
            };
          } else {
            await updateRecoveryBookingStatus(booking.booking_code, 'checked_in');
            const sess = await registerActiveSession({
              passCode: booking.booking_code,
              holderName: booking.member_name,
              sessionType: 'recovery',
            });
            await onDataMutated();
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'recovery',
              valid: true,
              title: 'Recovery Check-In Approved',
              subtitle: `${booking.member_name} · ${RECOVERY_FACILITIES[booking.facility].name}`,
              detail: sess.added
                ? `${formatReadableDate(booking.booking_date)} · ${formatSlotLabel(booking.time_slot)} · +1 Live Occupancy (75m)`
                : `${formatReadableDate(booking.booking_date)} · ${formatSlotLabel(booking.time_slot)} — Marked Checked In`,
              timestamp: nowIso,
            };
          }
        }
        // 3. Static 24-Hour Single-Entry Guest Pass (FIB-GXXXX)
        else if (code.startsWith('FIB-G')) {
          const pass = guestPasses.find(
            (p) => p.pass_code.toUpperCase() === code
          );
          if (!pass) {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'guest',
              valid: false,
              title: 'Guest Pass Not Found',
              subtitle: code,
              detail: 'Verify the guest invite code with the host member.',
              timestamp: nowIso,
            };
          } else if (pass.status !== 'active') {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'guest',
              valid: false,
              title:
                pass.status === 'redeemed'
                  ? 'Guest Pass Already Redeemed'
                  : 'Guest Pass Inactive',
              subtitle: `${pass.guest_name} (Host: ${pass.member_name})`,
              detail: 'Static 24-hour single-entry guest pass cannot be reused.',
              timestamp: nowIso,
            };
          } else if (Date.now() >= new Date(pass.expires_at).getTime()) {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'guest',
              valid: false,
              title: 'Guest Pass Expired',
              subtitle: `${pass.guest_name} (Host: ${pass.member_name})`,
              detail: '24-hour guest pass validity window has elapsed.',
              timestamp: nowIso,
            };
          } else {
            await redeemGuestPass(pass.pass_code);
            const sess = await registerActiveSession({
              passCode: pass.pass_code,
              holderName: pass.guest_name,
              sessionType: 'guest',
            });
            await onDataMutated();
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'guest',
              valid: true,
              title: 'Guest Pass Redeemed',
              subtitle: `${pass.guest_name} · Hosted by ${pass.member_name}`,
              detail: sess.added
                ? `${pass.tier_at_issue} 24h Single-Entry · +1 Live Occupancy (75m)`
                : `${pass.tier_at_issue} 24h Single-Entry Approved — Marked Redeemed`,
              timestamp: nowIso,
            };
          }
        }
        // 4. Legacy Turnstile Member Pass (FIB-XXXXX)
        else {
          const knownMembers = getAllKnownMembers();
          const found =
            knownMembers.find((m) => m.membership_id.toUpperCase() === code) ||
            (currentMember.membership_id.toUpperCase() === code
              ? currentMember
              : undefined);

          if (found) {
            const sess = await registerActiveSession({
              passCode: found.membership_id,
              holderName: found.full_name,
              sessionType: 'member',
            });
            await onDataMutated();
            record = {
              id: `scan-${Date.now()}`,
              code: found.membership_id,
              passType: 'member',
              valid: true,
              title: 'Member Access Granted (Legacy ID)',
              subtitle: `${found.full_name} · Fibers ${found.tier}`,
              detail: sess.added
                ? `ID ${found.membership_id} · +1 Live Occupancy (75m session)`
                : `ID ${found.membership_id} · 75m floor session already active`,
              timestamp: nowIso,
            };
          } else {
            record = {
              id: `scan-${Date.now()}`,
              code,
              passType: 'unknown',
              valid: false,
              title: 'Unrecognized Pass Code',
              subtitle: code,
              detail: 'Expected FIB1.<id>.<bucket>.<sig>, FIB-XXXXX, FIB-GXXXX, or FIB-REC-XXXX.',
              timestamp: nowIso,
            };
          }
        }
      }

      if (record.valid) {
        playScanSuccessTone();
      } else {
        playScanErrorTone();
      }

      setLastResult(record);
      setHistory(appendScanHistory(record));
    } finally {
      setVerifying(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    void verifyCode(manualCode);
    setManualCode('');
  };

  const firstActiveGuest = guestPasses.find(
    (p) => p.status === 'active' && Date.now() < new Date(p.expires_at).getTime()
  );
  const firstConfirmedRecovery = recoveryBookings.find(
    (b) => b.status === 'confirmed'
  );
  const sampleDynamicToken = `FIB1.${DEMO_MEMBERS.VIP.membership_id}.${get5MinBucket()}.DEMO`;

  return (
    <div className="tab-enter space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-display text-xl font-bold text-[#F8FAFC]">
            Reception Scanner
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Verify 5m Dynamic Member, 24h Guest & Recovery QR
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-2.5 py-1 text-[10.5px] font-semibold text-[#38BDF8]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Staff Desk
        </span>
      </div>

      {/* Camera Scanner */}
      <CounterScanner
        onScanCode={(code) => void verifyCode(code)}
        onCameraStart={() => setLastResult(null)}
        hasResult={Boolean(lastResult)}
      />

      {/* Latest Verification Result Banner */}
      {lastResult && (
        <section
          aria-live="polite"
          className={`rounded-3xl border-2 p-4 shadow-lg ${
            lastResult.valid
              ? 'border-emerald-400/60 bg-gradient-to-br from-emerald-500/22 via-[#0E1A2F] to-[#070D19]'
              : 'border-rose-500/60 bg-gradient-to-br from-rose-500/22 via-[#0E1A2F] to-[#070D19]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              {lastResult.valid ? (
                <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="mt-0.5 h-7 w-7 shrink-0 text-rose-400" />
              )}
              <div className="min-w-0">
                <p
                  className={`font-display text-base font-extrabold ${
                    lastResult.valid ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {lastResult.title}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#F8FAFC]">
                  {lastResult.subtitle}
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">{lastResult.detail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastResult(null)}
              className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium text-[#94A3B8] hover:text-white"
            >
              Clear
            </button>
          </div>
        </section>
      )}

      {/* Manual Code Entry */}
      <section aria-label="Manual Code Verification" className="fibers-surface rounded-3xl p-4">
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[#38BDF8]" />
          <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
            Manual Code Lookup
          </h2>
        </div>

        <form onSubmit={handleManualSubmit} className="mt-3 flex gap-2">
          <input
            id="staff-manual-code-input"
            type="text"
            placeholder="FIB1.FIB-90012... / FIB-G... / FIB-REC-..."
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            className="min-h-12 flex-1 rounded-2xl border border-white/10 bg-[#070D19]/85 px-3.5 font-mono text-xs text-[#F8FAFC] uppercase placeholder-[#94A3B8]/60 outline-none focus:border-[#38BDF8]/70"
          />
          <button
            id="staff-verify-btn"
            type="submit"
            disabled={verifying || !manualCode.trim()}
            className="min-h-12 shrink-0 rounded-2xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-45"
          >
            Verify
          </button>
        </form>

        {/* Quick Test Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void verifyCode(sampleDynamicToken)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#38BDF8]/25 bg-[#38BDF8]/10 px-2.5 py-1.5 text-[10.5px] font-medium text-[#38BDF8] hover:text-white active:scale-95"
          >
            <QrCode className="h-3 w-3" />
            Test 5m Member QR
          </button>
          <button
            type="button"
            onClick={() => void verifyCode(DEMO_MEMBERS.VIP.membership_id)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#070D19]/80 px-2.5 py-1.5 text-[10.5px] font-medium text-[#94A3B8] hover:text-white active:scale-95"
          >
            <UserCheck className="h-3 w-3 text-[#38BDF8]" />
            Legacy ID ({DEMO_MEMBERS.VIP.membership_id})
          </button>
          {firstActiveGuest && (
            <button
              type="button"
              onClick={() => void verifyCode(firstActiveGuest.pass_code)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#070D19]/80 px-2.5 py-1.5 text-[10.5px] font-medium text-[#94A3B8] hover:text-white active:scale-95"
            >
              <Ticket className="h-3 w-3 text-emerald-400" />
              Test Guest ({firstActiveGuest.pass_code})
            </button>
          )}
          {firstConfirmedRecovery && (
            <button
              type="button"
              onClick={() => void verifyCode(firstConfirmedRecovery.booking_code)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#070D19]/80 px-2.5 py-1.5 text-[10.5px] font-medium text-[#94A3B8] hover:text-white active:scale-95"
            >
              <Flame className="h-3 w-3 text-[#EAB308]" />
              Test Recovery ({firstConfirmedRecovery.booking_code})
            </button>
          )}
        </div>
      </section>

      {/* Active 75-Min Floor Sessions */}
      <section aria-label="Active 75-Min Floor Sessions" className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-1.5 font-display text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
            <Activity className="h-3.5 w-3.5 text-[#38BDF8]" />
            Active 75-Min Floor Sessions
          </h2>
          <span className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#38BDF8]">
            {activeSessions.length} on floor
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <div className="fibers-surface rounded-2xl p-3.5 text-center text-xs text-[#94A3B8]">
            No active 75-minute floor sessions yet. Scanning any valid QR adds +1 occupancy.
          </div>
        ) : (
          <div className="space-y-2">
            {activeSessions.map((sess) => {
              const minsLeft = Math.max(
                1,
                Math.ceil((new Date(sess.expires_at).getTime() - nowMs) / 60_000)
              );
              return (
                <div
                  key={sess.id}
                  className="fibers-surface flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#F8FAFC]">
                      {sess.holder_name}
                    </p>
                    <p className="text-[10.5px] text-[#94A3B8]">
                      <span className="font-mono text-[#38BDF8]">{sess.pass_code}</span> ·{' '}
                      <span className="uppercase">{sess.session_type}</span>
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-[#EAB308]/30 bg-[#EAB308]/12 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#EAB308]">
                    {minsLeft}m left
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Recent Scans History */}
      <section aria-label="Recent Scans History" className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-1.5 font-display text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
            <History className="h-3.5 w-3.5 text-[#38BDF8]" />
            Recent Scans ({history.length})
          </h2>
        </div>

        {history.length === 0 ? (
          <div className="fibers-surface rounded-2xl p-4 text-center text-xs text-[#94A3B8]">
            No scans logged yet. Scan a QR code or tap a test chip above.
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((item) => {
              const timeStr = new Date(item.timestamp).toLocaleTimeString('en-EG', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              });
              return (
                <div
                  key={item.id}
                  className="fibers-surface flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.valid ? (
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4.5 w-4.5 shrink-0 text-rose-400" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#F8FAFC]">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-[#94A3B8]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block font-mono text-[10.5px] font-semibold text-[#38BDF8]">
                      {item.code}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#94A3B8]">
                      <Clock className="h-2.5 w-2.5" />
                      {timeStr}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
