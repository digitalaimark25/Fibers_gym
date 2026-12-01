import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Thermometer,
  Trash2,
  Waves,
  XCircle,
} from 'lucide-react';
import type { MemberProfile, RecoveryBooking, RecoveryFacility } from '../types';
import {
  formatReadableDate,
  formatSlotLabel,
  getDateIsoOffset,
  RECOVERY_FACILITIES,
  RECOVERY_TIME_SLOTS,
} from '../lib/clubData';

interface RecoveryBookingScreenProps {
  member: MemberProfile;
  allBookings: RecoveryBooking[];
  onBookSlot: (input: {
    facility: RecoveryFacility;
    bookingDate: string;
    timeSlot: string;
  }) => Promise<RecoveryBooking>;
  onCancelBooking: (bookingCode: string) => Promise<void>;
}

const FACILITY_ICONS: Record<
  RecoveryFacility,
  React.ComponentType<{ className?: string }>
> = {
  sauna: Flame,
  steam: Droplets,
  jacuzzi: Waves,
};

export const RecoveryBookingScreen: React.FC<RecoveryBookingScreenProps> = ({
  member,
  allBookings,
  onBookSlot,
  onCancelBooking,
}) => {
  const [selectedFacility, setSelectedFacility] = useState<RecoveryFacility>('sauna');
  const [dayOffset, setDayOffset] = useState<0 | 1>(0);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [recentConfirmed, setRecentConfirmed] = useState<RecoveryBooking | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDate = getDateIsoOffset(dayOffset);
  const facilityConfig = RECOVERY_FACILITIES[selectedFacility];

  // Count active (non-cancelled) bookings per slot for selected facility + date
  const slotCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of allBookings) {
      if (
        b.facility === selectedFacility &&
        b.booking_date === selectedDate &&
        b.status !== 'cancelled'
      ) {
        counts[b.time_slot] = (counts[b.time_slot] || 0) + 1;
      }
    }
    return counts;
  }, [allBookings, selectedFacility, selectedDate]);

  // Check if current member already booked a given slot
  const myActiveSlotSet = useMemo(() => {
    const set = new Set<string>();
    for (const b of allBookings) {
      if (
        b.member_id === member.membership_id &&
        b.facility === selectedFacility &&
        b.booking_date === selectedDate &&
        b.status !== 'cancelled'
      ) {
        set.add(b.time_slot);
      }
    }
    return set;
  }, [allBookings, member.membership_id, selectedFacility, selectedDate]);

  const myBookings = useMemo(
    () =>
      allBookings
        .filter((b) => b.member_id === member.membership_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [allBookings, member.membership_id]
  );

  const handleConfirmBooking = async () => {
    if (!selectedSlot) return;
    setErrorMsg(null);

    const used = slotCounts[selectedSlot] || 0;
    if (used >= facilityConfig.maxPerSlot) {
      setErrorMsg('This slot just filled up. Please pick another time.');
      return;
    }
    if (myActiveSlotSet.has(selectedSlot)) {
      setErrorMsg('You already have a reservation for this slot.');
      return;
    }

    setBookingLoading(true);
    try {
      const created = await onBookSlot({
        facility: selectedFacility,
        bookingDate: selectedDate,
        timeSlot: selectedSlot,
      });
      setRecentConfirmed(created);
      setSelectedSlot(null);
    } catch {
      setErrorMsg('Could not complete reservation. Please try again.');
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div className="tab-enter space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold text-[#F8FAFC]">
          Recovery Suite
        </h1>
        <p className="text-xs text-[#94A3B8]">
          Reserve 30-min Sauna, Steam Room & Jacuzzi sessions
        </p>
      </div>

      {/* Facility Selector Cards */}
      <section aria-label="Select Recovery Facility" className="grid grid-cols-3 gap-2">
        {(Object.keys(RECOVERY_FACILITIES) as RecoveryFacility[]).map((facId) => {
          const fac = RECOVERY_FACILITIES[facId];
          const Icon = FACILITY_ICONS[facId];
          const active = selectedFacility === facId;
          return (
            <button
              key={facId}
              id={`select-facility-${facId}`}
              type="button"
              onClick={() => {
                setSelectedFacility(facId);
                setSelectedSlot(null);
                setErrorMsg(null);
              }}
              className={`flex min-h-28 flex-col justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                active
                  ? 'border-[#EAB308]/60 bg-gradient-to-br from-[#EAB308]/18 via-[#0E1A2F] to-[#0E1A2F] shadow-[0_10px_24px_-12px_rgba(234,179,8,0.5)]'
                  : 'border-white/10 bg-[#0E1A2F]/85 hover:border-white/20'
              }`}
            >
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  active
                    ? 'bg-[#EAB308] text-[#070D19]'
                    : 'bg-white/8 text-[#38BDF8]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div className="mt-2.5">
                <p className="font-display text-xs font-bold text-[#F8FAFC]">
                  {fac.shortName}
                </p>
                <p className="mt-0.5 text-[10px] text-[#94A3B8]">
                  {fac.temperature.split('·')[0].trim()}
                </p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Active Facility Details Strip */}
      <div className="fibers-surface rounded-2xl p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[#F8FAFC]">
              {facilityConfig.name}
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              {facilityConfig.description}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#070D19]/80 px-2.5 py-1 text-[#F8FAFC]">
            <Thermometer className="h-3 w-3 text-[#EAB308]" />
            {facilityConfig.temperature}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#070D19]/80 px-2.5 py-1 text-[#F8FAFC]">
            <Clock className="h-3 w-3 text-[#38BDF8]" />
            {facilityConfig.durationMinutes} mins
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#070D19]/80 px-2.5 py-1 text-[#94A3B8]">
            Max {facilityConfig.maxPerSlot} / slot
          </span>
        </div>
      </div>

      {/* Date Toggle (Today / Tomorrow) & Time Slot Picker */}
      <section aria-label="Choose Date and Time Slot" className="fibers-surface rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F8FAFC]">
            <Calendar className="h-3.5 w-3.5 text-[#38BDF8]" />
            Select 30-Min Slot
          </div>
          <div className="flex rounded-xl border border-white/10 bg-[#070D19]/80 p-1">
            <button
              id="recovery-day-today"
              type="button"
              onClick={() => {
                setDayOffset(0);
                setSelectedSlot(null);
              }}
              className={`min-h-8 rounded-lg px-3 text-xs font-semibold transition ${
                dayOffset === 0
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Today
            </button>
            <button
              id="recovery-day-tomorrow"
              type="button"
              onClick={() => {
                setDayOffset(1);
                setSelectedSlot(null);
              }}
              className={`min-h-8 rounded-lg px-3 text-xs font-semibold transition ${
                dayOffset === 1
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Tomorrow
            </button>
          </div>
        </div>

        {/* Time Slot Grid */}
        <div className="mt-3.5 grid max-h-60 grid-cols-3 gap-2 overflow-y-auto pr-0.5">
          {RECOVERY_TIME_SLOTS.map((slot) => {
            const bookedCount = slotCounts[slot] || 0;
            const remaining = Math.max(0, facilityConfig.maxPerSlot - bookedCount);
            const isFull = remaining === 0;
            const alreadyBooked = myActiveSlotSet.has(slot);
            const isSelected = selectedSlot === slot;

            let statusText = 'Open';
            let statusTone = 'text-emerald-300';
            if (alreadyBooked) {
              statusText = 'Booked';
              statusTone = 'text-[#38BDF8]';
            } else if (isFull) {
              statusText = 'Full';
              statusTone = 'text-rose-400';
            } else if (remaining === 1) {
              statusText = '1 Spot Left';
              statusTone = 'text-[#EAB308]';
            }

            return (
              <button
                key={slot}
                type="button"
                disabled={isFull || alreadyBooked}
                onClick={() => {
                  setSelectedSlot(slot);
                  setErrorMsg(null);
                }}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition active:scale-95 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'border-[#38BDF8] bg-[#1D4ED8]/35 ring-2 ring-[#38BDF8]/30'
                    : isFull || alreadyBooked
                      ? 'border-white/5 bg-[#070D19]/45 opacity-55'
                      : 'border-white/10 bg-[#070D19]/80 hover:border-white/25'
                }`}
              >
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  {formatSlotLabel(slot)}
                </span>
                <span className={`mt-0.5 text-[10px] font-medium ${statusTone}`}>
                  {statusText}
                </span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        )}

        <button
          id="confirm-recovery-booking-btn"
          type="button"
          disabled={!selectedSlot || bookingLoading}
          onClick={handleConfirmBooking}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#103778] via-[#1D4ED8] to-[#0EA5E9] px-4 text-sm font-semibold text-white shadow-[0_10px_26px_-10px_rgba(29,78,216,0.85)] transition active:scale-[0.98] disabled:opacity-45"
        >
          {bookingLoading
            ? 'Confirming Reservation...'
            : selectedSlot
              ? `Reserve ${facilityConfig.shortName} · ${formatSlotLabel(selectedSlot)}`
              : 'Tap an Open Slot to Reserve'}
        </button>
      </section>

      {/* Instant Confirmation Card with Mini QR */}
      {recentConfirmed && (
        <section
          aria-label="Booking Confirmation"
          className="rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-emerald-500/12 via-[#0E1A2F] to-[#070D19] p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="h-4.5 w-4.5" />
              <span className="font-display text-sm font-bold">
                Session Confirmed
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRecentConfirmed(null)}
              className="text-xs text-[#94A3B8] hover:text-white"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-3 flex items-center gap-3.5">
            <div className="shrink-0 rounded-2xl bg-white p-2">
              <QRCodeSVG
                value={recentConfirmed.booking_code}
                size={76}
                bgColor="#FFFFFF"
                fgColor="#070D19"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#F8FAFC]">
                {RECOVERY_FACILITIES[recentConfirmed.facility].name}
              </p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                {formatReadableDate(recentConfirmed.booking_date)} ·{' '}
                {formatSlotLabel(recentConfirmed.time_slot)} (30 min)
              </p>
              <p className="mt-1.5 inline-block rounded-lg bg-[#070D19]/80 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-[#EAB308]">
                {recentConfirmed.booking_code}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* My Upcoming Reservations */}
      <section aria-label="My Upcoming Reservations" className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
            My Upcoming Reservations
          </h2>
          <span className="text-[11px] text-[#94A3B8]">
            {myBookings.filter((b) => b.status === 'confirmed').length} active
          </span>
        </div>

        {myBookings.length === 0 ? (
          <div className="fibers-surface rounded-2xl p-5 text-center text-xs text-[#94A3B8]">
            No recovery sessions booked yet. Pick a Sauna, Steam, or Jacuzzi slot above.
          </div>
        ) : (
          <div className="space-y-2.5">
            {myBookings.map((booking) => {
              const fac = RECOVERY_FACILITIES[booking.facility];
              const Icon = FACILITY_ICONS[booking.facility];
              const statusBadge =
                booking.status === 'confirmed'
                  ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                  : booking.status === 'checked_in'
                    ? 'border-[#38BDF8]/35 bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-white/10 bg-white/5 text-[#94A3B8]';
              const statusLabel =
                booking.status === 'confirmed'
                  ? 'Confirmed'
                  : booking.status === 'checked_in'
                    ? 'Checked In'
                    : 'Cancelled';

              return (
                <div
                  key={booking.id}
                  className="fibers-surface flex items-center justify-between gap-3 rounded-2xl p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {booking.status === 'confirmed' ? (
                      <div className="shrink-0 rounded-xl bg-white p-1.5">
                        <QRCodeSVG
                          value={booking.booking_code}
                          size={48}
                          bgColor="#FFFFFF"
                          fgColor="#070D19"
                        />
                      </div>
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/5 text-[#94A3B8]">
                        {booking.status === 'cancelled' ? (
                          <XCircle className="h-5 w-5" />
                        ) : (
                          <Icon className="h-5 w-5 text-[#38BDF8]" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-display text-sm font-bold text-[#F8FAFC]">
                          {fac.shortName}
                        </p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadge}`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        {formatReadableDate(booking.booking_date)} ·{' '}
                        {formatSlotLabel(booking.time_slot)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#38BDF8]">
                        {booking.booking_code}
                      </p>
                    </div>
                  </div>

                  {booking.status === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => onCancelBooking(booking.booking_code)}
                      aria-label={`Cancel booking ${booking.booking_code}`}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-300 transition active:scale-95"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
