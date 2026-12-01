import type {
  GymStatus,
  MemberProfile,
  MembershipTier,
  RecoveryBooking,
  RecoveryFacility,
} from '../types';

export const FIBERS_CLUB_INFO = {
  name: 'Fibers Club — Heliopolis',
  shortName: 'Fibers Club',
  tagline: 'the wellbeing club',
  branch: 'HELIOPOLIS',
  address: '22 Ahmed Tayseer St, Al Golf, Heliopolis, Cairo',
  hours: '6:00 AM – 12:00 AM',
  hoursDetail: 'Open Daily · 6:00 AM – 12:00 AM',
  maxCapacity: 140,
} as const;

export const TIER_GUEST_ALLOWANCE: Record<MembershipTier, number> = {
  Gold: 2,
  Platinum: 4,
  VIP: 6,
};

export const TIER_META: Record<
  MembershipTier,
  {
    label: string;
    guestPasses: number;
    accentHex: string;
    badgeText: string;
    perks: string;
  }
> = {
  Gold: {
    label: 'Fibers Gold',
    guestPasses: 2,
    accentHex: '#EAB308',
    badgeText: 'GOLD MEMBER',
    perks: 'Full Gym · Ladies Area · Recovery Access · 2 Guest Passes/mo',
  },
  Platinum: {
    label: 'Fibers Platinum',
    guestPasses: 4,
    accentHex: '#38BDF8',
    badgeText: 'PLATINUM MEMBER',
    perks: 'Priority Recovery Slots · InBody Scan · 4 Guest Passes/mo',
  },
  VIP: {
    label: 'Fibers VIP',
    guestPasses: 6,
    accentHex: '#FACC15',
    badgeText: 'VIP · MEMBER SINCE 2021',
    perks: 'All-Access Suite · Dedicated Locker · 6 Guest Passes/mo',
  },
};

export const DEMO_MEMBERS: Record<MembershipTier, MemberProfile> = {
  Gold: {
    id: 'demo-gold-001',
    full_name: 'Karim El-Masry',
    phone: '+201001122334',
    membership_id: 'FIB-40821',
    tier: 'Gold',
    renewal_date: '2027-06-15',
    fingerprint_enrolled: true,
    is_demo: true,
  },
  Platinum: {
    id: 'demo-platinum-002',
    full_name: 'Nourhan Mansour',
    phone: '+201112233445',
    membership_id: 'FIB-71904',
    tier: 'Platinum',
    renewal_date: '2027-09-30',
    fingerprint_enrolled: true,
    is_demo: true,
  },
  VIP: {
    id: 'demo-vip-003',
    full_name: 'Tarek Abou El-Naga',
    phone: '+201223344556',
    membership_id: 'FIB-90012',
    tier: 'VIP',
    renewal_date: '2028-01-10',
    fingerprint_enrolled: true,
    member_since: '2021',
    is_demo: true,
  },
};

export const DEFAULT_GYM_STATUS: GymStatus = {
  id: 1,
  branch_name: FIBERS_CLUB_INFO.name,
  is_open: true,
  operating_hours: FIBERS_CLUB_INFO.hours,
  current_capacity: 58,
  max_capacity: FIBERS_CLUB_INFO.maxCapacity,
  updated_at: new Date().toISOString(),
};

export interface FacilityConfig {
  id: RecoveryFacility;
  name: string;
  shortName: string;
  temperature: string;
  vibe: string;
  durationMinutes: number;
  maxPerSlot: number;
  description: string;
}

export const RECOVERY_FACILITIES: Record<RecoveryFacility, FacilityConfig> = {
  sauna: {
    id: 'sauna',
    name: 'Cedar Dry Sauna',
    shortName: 'Sauna',
    temperature: '85°C · Dry Heat',
    vibe: 'Nordic Cedar & Deep Detox',
    durationMinutes: 30,
    maxPerSlot: 4,
    description: 'Finnish dry cedar cabin for cardiovascular recovery and deep muscular release.',
  },
  steam: {
    id: 'steam',
    name: 'Eucalyptus Steam',
    shortName: 'Steam Room',
    temperature: '46°C · 100% Humidity',
    vibe: 'Aromatic Eucalyptus Mist',
    durationMinutes: 30,
    maxPerSlot: 4,
    description: 'High-humidity herbal steam chamber to open airways and restore skin hydration.',
  },
  jacuzzi: {
    id: 'jacuzzi',
    name: 'Hydro-Jet Jacuzzi',
    shortName: 'Jacuzzi',
    temperature: '39°C · Hydrotherapy',
    vibe: 'Warm Lumbar Massage Jets',
    durationMinutes: 30,
    maxPerSlot: 4,
    description: 'Heated multi-jet hydrotherapy pool engineered for post-training joint recovery.',
  },
};

export const RECOVERY_TIME_SLOTS: string[] = [
  '07:00',
  '07:30',
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
  '20:30',
  '21:00',
  '21:30',
  '22:00',
  '22:30',
  '23:00',
];

export function formatSlotLabel(slot24: string): string {
  const [hStr, mStr] = slot24.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr} ${period}`;
}

export function getDateIsoOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatReadableDate(isoDate: string): string {
  const today = getDateIsoOffset(0);
  const tomorrow = getDateIsoOffset(1);
  if (isoDate === today) return 'Today';
  if (isoDate === tomorrow) return 'Tomorrow';
  const parsed = new Date(`${isoDate}T00:00:00`);
  return parsed.toLocaleDateString('en-EG', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function getOccupancyMeta(current: number, max: number) {
  const pct = Math.min(100, Math.max(0, Math.round((current / Math.max(1, max)) * 100)));
  if (pct < 45) {
    return {
      pct,
      label: 'Quiet' as const,
      colorClass: 'text-emerald-400',
      barClass: 'from-emerald-400 via-[#38BDF8] to-[#1D4ED8]',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
      summary: 'Plenty of equipment & open benches right now.',
    };
  }
  if (pct <= 75) {
    return {
      pct,
      label: 'Moderate' as const,
      colorClass: 'text-[#38BDF8]',
      barClass: 'from-[#38BDF8] via-[#1D4ED8] to-[#103778]',
      badgeClass: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30',
      summary: 'Energetic club flow with minimal wait times.',
    };
  }
  return {
    pct,
    label: 'Busy' as const,
    colorClass: 'text-amber-400',
    barClass: 'from-amber-400 via-orange-500 to-rose-500',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    summary: 'Peak Heliopolis training hours — book recovery slots early.',
  };
}

/**
 * Generates realistic club-wide occupancy bookings from other members so
 * time slots display realistic "Open", "1 Spot Left", and "Full" states.
 */
export function buildSeedRecoveryBookings(): RecoveryBooking[] {
  const today = getDateIsoOffset(0);
  const nowIso = new Date().toISOString();
  const seeds: Array<{
    facility: RecoveryFacility;
    slot: string;
    names: string[];
  }> = [
    {
      facility: 'sauna',
      slot: '18:00',
      names: ['Omar Sherif', 'Youssef Adel', 'Hossam Fathy', 'Salma Tarek'],
    },
    {
      facility: 'sauna',
      slot: '18:30',
      names: ['Mina Nabil', 'Rami Samir', 'Laila Hany'],
    },
    {
      facility: 'sauna',
      slot: '19:00',
      names: ['Farah Khaled', 'Seif Eldin'],
    },
    {
      facility: 'steam',
      slot: '18:00',
      names: ['Dina Gamal', 'Nadine Ashraf', 'Hana Yasser'],
    },
    {
      facility: 'steam',
      slot: '19:30',
      names: ['Ali Hassan', 'Ziad Tamer', 'Mostafa Amr', 'Rana Essam'],
    },
    {
      facility: 'jacuzzi',
      slot: '18:30',
      names: ['Sherif Nassar', 'Ayman Lotfy', 'Maged Sabry'],
    },
    {
      facility: 'jacuzzi',
      slot: '19:00',
      names: ['Mariam Emad', 'Yara Medhat', 'Kareem Foad', 'Bassem Nagi'],
    },
  ];

  const list: RecoveryBooking[] = [];
  let seq = 1001;
  for (const group of seeds) {
    for (const memberName of group.names) {
      list.push({
        id: `seed-rec-${seq}`,
        member_id: `club-member-${seq}`,
        member_name: memberName,
        facility: group.facility,
        booking_date: today,
        time_slot: group.slot,
        booking_code: `FIB-REC-${seq}`,
        status: 'confirmed',
        created_at: nowIso,
      });
      seq += 1;
    }
  }
  return list;
}
