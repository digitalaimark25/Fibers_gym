import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActiveSession,
  GuestPass,
  GymStatus,
  MemberProfile,
  MembershipTier,
  RecoveryBooking,
  RecoveryFacility,
  ScanRecord,
} from '../types';
import {
  buildSeedRecoveryBookings,
  DEFAULT_GYM_STATUS,
  DEMO_MEMBERS,
} from './clubData';
import { phoneToSyntheticEmail } from './phone';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes('your-project-id') &&
    !SUPABASE_ANON_KEY.includes('your-supabase-anon-key')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

// Namespaced localStorage keys for Heliopolis offline/demo resilience
export const STORAGE_KEYS = {
  SESSION: 'fibers_heliopolis_session',
  PROFILES: 'fibers_heliopolis_profiles',
  GYM_STATUS: 'fibers_heliopolis_gym_status',
  GUEST_PASSES: 'fibers_heliopolis_guest_passes',
  RECOVERY_BOOKINGS: 'fibers_heliopolis_recovery_bookings',
  SCAN_HISTORY: 'fibers_heliopolis_scan_history',
  ACTIVE_SESSIONS: 'fibers_heliopolis_active_sessions',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent('fibers:storage-sync', { detail: { key } }));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function randomCodeDigits(length = 4): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Session & Profiles
// ---------------------------------------------------------------------------
export function getStoredSession(): MemberProfile | null {
  return readJson<MemberProfile | null>(STORAGE_KEYS.SESSION, null);
}

export function saveStoredSession(profile: MemberProfile | null): void {
  if (!profile) {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    window.dispatchEvent(
      new CustomEvent('fibers:storage-sync', { detail: { key: STORAGE_KEYS.SESSION } })
    );
    return;
  }
  writeJson(STORAGE_KEYS.SESSION, profile);
  // Also index into local profiles directory for Staff Scanner verification
  const existing = readJson<MemberProfile[]>(STORAGE_KEYS.PROFILES, []);
  const filtered = existing.filter(
    (p) => p.membership_id !== profile.membership_id && p.phone !== profile.phone
  );
  writeJson(STORAGE_KEYS.PROFILES, [profile, ...filtered]);
}

export function getAllKnownMembers(): MemberProfile[] {
  const stored = readJson<MemberProfile[]>(STORAGE_KEYS.PROFILES, []);
  const demos = Object.values(DEMO_MEMBERS);
  const map = new Map<string, MemberProfile>();
  for (const m of [...demos, ...stored]) {
    map.set(m.membership_id.toUpperCase(), m);
  }
  return Array.from(map.values());
}

export async function signInOrSignUpMember(params: {
  mode: 'login' | 'signup';
  phoneE164: string;
  password: string;
  fullName?: string;
}): Promise<{ profile: MemberProfile; notice?: string }> {
  const { mode, phoneE164, password, fullName } = params;
  const syntheticEmail = phoneToSyntheticEmail(phoneE164);

  if (supabase) {
    try {
      let authUserId: string | null = null;

      if (mode === 'signup') {
        // Attempt native phone signup first, fall back to synthetic @fibersheliopolis.eg email
        const phoneRes = await supabase.auth.signUp({
          phone: phoneE164,
          password,
          options: { data: { full_name: fullName || 'Fibers Member' } },
        });
        if (!phoneRes.error && phoneRes.data.user) {
          authUserId = phoneRes.data.user.id;
        } else {
          const emailRes = await supabase.auth.signUp({
            email: syntheticEmail,
            password,
            options: { data: { full_name: fullName || 'Fibers Member', phone: phoneE164 } },
          });
          if (!emailRes.error && emailRes.data.user) {
            authUserId = emailRes.data.user.id;
          }
        }
      } else {
        const phoneRes = await supabase.auth.signInWithPassword({
          phone: phoneE164,
          password,
        });
        if (!phoneRes.error && phoneRes.data.user) {
          authUserId = phoneRes.data.user.id;
        } else {
          const emailRes = await supabase.auth.signInWithPassword({
            email: syntheticEmail,
            password,
          });
          if (!emailRes.error && emailRes.data.user) {
            authUserId = emailRes.data.user.id;
          }
        }
      }

      if (authUserId) {
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('phone', phoneE164)
          .maybeSingle();

        if (existingProfile) {
          const profile = existingProfile as MemberProfile;
          saveStoredSession(profile);
          return { profile };
        }

        const renewal = new Date();
        renewal.setFullYear(renewal.getFullYear() + 1);
        const newProfile: MemberProfile = {
          id: authUserId,
          full_name: fullName?.trim() || 'Fibers Member',
          phone: phoneE164,
          membership_id: `FIB-${Math.floor(10000 + Math.random() * 89999)}`,
          tier: 'Gold',
          renewal_date: renewal.toISOString().slice(0, 10),
        };

        await supabase.from('profiles').upsert(newProfile);
        saveStoredSession(newProfile);
        return { profile: newProfile };
      }
    } catch {
      // Fall through cleanly to offline/local demo auth
    }
  }

  // Offline / Demo localStorage auth fallback
  const known = getAllKnownMembers();
  const match = known.find((m) => m.phone === phoneE164);
  if (match && mode === 'login') {
    saveStoredSession(match);
    return {
      profile: match,
      notice: isSupabaseConfigured
        ? 'Signed in using local Heliopolis member cache.'
        : 'Offline demo mode active — session saved locally.',
    };
  }

  const renewal = new Date();
  renewal.setFullYear(renewal.getFullYear() + 1);
  const localProfile: MemberProfile = {
    id: `local-${Date.now()}`,
    full_name: fullName?.trim() || match?.full_name || 'Fibers Heliopolis Member',
    phone: phoneE164,
    membership_id: match?.membership_id || `FIB-${Math.floor(10000 + Math.random() * 89999)}`,
    tier: match?.tier || 'Gold',
    renewal_date: match?.renewal_date || renewal.toISOString().slice(0, 10),
    is_demo: !isSupabaseConfigured,
  };
  saveStoredSession(localProfile);
  return {
    profile: localProfile,
    notice: isSupabaseConfigured
      ? 'Authenticated locally while Supabase phone auth is unavailable.'
      : 'Signed in locally (offline demo mode).',
  };
}

export async function signOutMember(): Promise<void> {
  if (supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  }
  saveStoredSession(null);
}

// ---------------------------------------------------------------------------
// Gym Status (Live Occupancy + Open/Closed)
// ---------------------------------------------------------------------------
export async function fetchGymStatus(): Promise<GymStatus> {
  const local = readJson<GymStatus>(STORAGE_KEYS.GYM_STATUS, DEFAULT_GYM_STATUS);
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from('gym_status')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (!error && data) {
      const status = data as GymStatus;
      writeJson(STORAGE_KEYS.GYM_STATUS, status);
      return status;
    }
  } catch {
    // fallback to local
  }
  return local;
}

export async function updateGymStatus(
  patch: Partial<Pick<GymStatus, 'is_open' | 'current_capacity' | 'max_capacity'>>
): Promise<GymStatus> {
  const current = readJson<GymStatus>(STORAGE_KEYS.GYM_STATUS, DEFAULT_GYM_STATUS);
  const next: GymStatus = {
    ...current,
    ...patch,
    updated_at: new Date().toISOString(),
  };
  writeJson(STORAGE_KEYS.GYM_STATUS, next);

  if (supabase) {
    try {
      await supabase.from('gym_status').upsert(next);
    } catch {
      // local state already updated
    }
  }
  return next;
}

// ---------------------------------------------------------------------------
// Guest Passes
// ---------------------------------------------------------------------------
export async function fetchGuestPasses(): Promise<GuestPass[]> {
  const local = readJson<GuestPass[]>(STORAGE_KEYS.GUEST_PASSES, []);
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from('guest_passes')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) {
      const passes = data as GuestPass[];
      writeJson(STORAGE_KEYS.GUEST_PASSES, passes);
      return passes;
    }
  } catch {
    // fallback
  }
  return local;
}

export async function fetchGuestPassByCode(passCode: string): Promise<GuestPass | null> {
  const normalized = passCode.trim().toUpperCase();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('guest_passes')
        .select('*')
        .eq('pass_code', normalized)
        .maybeSingle();
      if (!error && data) {
        return data as GuestPass;
      }
    } catch {
      // fallback to local
    }
  }
  const local = readJson<GuestPass[]>(STORAGE_KEYS.GUEST_PASSES, []);
  return local.find((p) => p.pass_code.toUpperCase() === normalized) ?? null;
}

export async function createGuestPass(input: {
  member: MemberProfile;
  guestName: string;
  guestPhone: string;
}): Promise<GuestPass> {
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const pass: GuestPass = {
    id: crypto.randomUUID ? crypto.randomUUID() : `gp-${Date.now()}`,
    member_id: input.member.membership_id,
    member_name: input.member.full_name,
    guest_name: input.guestName.trim(),
    guest_phone: input.guestPhone,
    pass_code: `FIB-G${randomCodeDigits(4)}`,
    tier_at_issue: input.member.tier as MembershipTier,
    status: 'active',
    expires_at: expires.toISOString(),
    created_at: new Date().toISOString(),
  };

  const current = readJson<GuestPass[]>(STORAGE_KEYS.GUEST_PASSES, []);
  writeJson(STORAGE_KEYS.GUEST_PASSES, [pass, ...current]);

  if (supabase) {
    try {
      await supabase.from('guest_passes').insert(pass);
    } catch {
      // local already saved
    }
  }
  return pass;
}

export async function redeemGuestPass(passCode: string): Promise<GuestPass | null> {
  const normalized = passCode.trim().toUpperCase();
  const current = await fetchGuestPasses();
  const target = current.find((p) => p.pass_code.toUpperCase() === normalized);
  if (!target) return null;

  const updated: GuestPass = { ...target, status: 'redeemed' };
  const nextList = current.map((p) =>
    p.pass_code.toUpperCase() === normalized ? updated : p
  );
  writeJson(STORAGE_KEYS.GUEST_PASSES, nextList);

  if (supabase) {
    try {
      await supabase
        .from('guest_passes')
        .update({ status: 'redeemed' })
        .eq('pass_code', target.pass_code);
    } catch {
      // local already updated
    }
  }
  return updated;
}

// ---------------------------------------------------------------------------
// Recovery Bookings (Sauna, Steam Room, Jacuzzi)
// ---------------------------------------------------------------------------
function getLocalRecoveryBookings(): RecoveryBooking[] {
  const raw = localStorage.getItem(STORAGE_KEYS.RECOVERY_BOOKINGS);
  if (!raw) {
    const seeded = buildSeedRecoveryBookings();
    writeJson(STORAGE_KEYS.RECOVERY_BOOKINGS, seeded);
    return seeded;
  }
  return readJson<RecoveryBooking[]>(STORAGE_KEYS.RECOVERY_BOOKINGS, []);
}

export async function fetchRecoveryBookings(): Promise<RecoveryBooking[]> {
  const local = getLocalRecoveryBookings();
  if (!supabase) return local;

  try {
    const { data, error } = await supabase
      .from('recovery_bookings')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data && data.length > 0) {
      const bookings = data as RecoveryBooking[];
      writeJson(STORAGE_KEYS.RECOVERY_BOOKINGS, bookings);
      return bookings;
    }
  } catch {
    // fallback
  }
  return local;
}

export async function createRecoveryBooking(input: {
  member: MemberProfile;
  facility: RecoveryFacility;
  bookingDate: string;
  timeSlot: string;
}): Promise<RecoveryBooking> {
  const booking: RecoveryBooking = {
    id: crypto.randomUUID ? crypto.randomUUID() : `rec-${Date.now()}`,
    member_id: input.member.membership_id,
    member_name: input.member.full_name,
    facility: input.facility,
    booking_date: input.bookingDate,
    time_slot: input.timeSlot,
    booking_code: `FIB-REC-${randomCodeDigits(4)}`,
    status: 'confirmed',
    created_at: new Date().toISOString(),
  };

  const current = getLocalRecoveryBookings();
  writeJson(STORAGE_KEYS.RECOVERY_BOOKINGS, [booking, ...current]);

  if (supabase) {
    try {
      await supabase.from('recovery_bookings').insert(booking);
    } catch {
      // local already updated
    }
  }
  return booking;
}

export async function updateRecoveryBookingStatus(
  bookingCode: string,
  status: RecoveryBooking['status']
): Promise<RecoveryBooking | null> {
  const normalized = bookingCode.trim().toUpperCase();
  const current = await fetchRecoveryBookings();
  const target = current.find((b) => b.booking_code.toUpperCase() === normalized);
  if (!target) return null;

  const updated: RecoveryBooking = { ...target, status };
  const nextList = current.map((b) =>
    b.booking_code.toUpperCase() === normalized ? updated : b
  );
  writeJson(STORAGE_KEYS.RECOVERY_BOOKINGS, nextList);

  if (supabase) {
    try {
      await supabase
        .from('recovery_bookings')
        .update({ status })
        .eq('booking_code', target.booking_code);
    } catch {
      // local already updated
    }
  }
  return updated;
}

// ---------------------------------------------------------------------------
// Staff Scan History (local log)
// ---------------------------------------------------------------------------
export function getScanHistory(): ScanRecord[] {
  return readJson<ScanRecord[]>(STORAGE_KEYS.SCAN_HISTORY, []);
}

export function appendScanHistory(record: ScanRecord): ScanRecord[] {
  const current = getScanHistory();
  const next = [record, ...current].slice(0, 25);
  writeJson(STORAGE_KEYS.SCAN_HISTORY, next);
  return next;
}

// ---------------------------------------------------------------------------
// 5-Minute Dynamic Member QR Token Helpers (Edge Function + Offline Demo)
// ---------------------------------------------------------------------------
export const QR_BUCKET_MS = 300_000; // 5 minutes (300 seconds)

export function get5MinBucket(nowMs = Date.now()): number {
  return Math.floor(nowMs / QR_BUCKET_MS);
}

export function getSecondsUntilNext5MinBucket(nowMs = Date.now()): number {
  const elapsedMs = nowMs % QR_BUCKET_MS;
  return Math.max(1, Math.ceil((QR_BUCKET_MS - elapsedMs) / 1000));
}

export async function mintMemberQrToken(membershipId: string): Promise<{
  token: string;
  bucket: number;
  expiresInSeconds: number;
  source: 'supabase' | 'demo';
}> {
  const cleanId = membershipId.trim().toUpperCase();
  const bucket = get5MinBucket();
  const expiresInSeconds = getSecondsUntilNext5MinBucket();

  if (supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('mint-qr-token', {
        body: { membership_id: cleanId },
      });
      if (!error && data?.token) {
        return {
          token: String(data.token),
          bucket: Number(data.bucket ?? bucket),
          expiresInSeconds: Number(data.expires_in_seconds ?? expiresInSeconds),
          source: 'supabase',
        };
      }
    } catch {
      // Fall back to offline/demo token
    }
  }

  return {
    token: `FIB1.${cleanId}.${bucket}.DEMO`,
    bucket,
    expiresInSeconds,
    source: 'demo',
  };
}

export async function verifyQrViaEdgeFunction(
  code: string
): Promise<Omit<ScanRecord, 'id' | 'timestamp'> | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.functions.invoke('verify-qr-scan', {
      body: { code },
    });
    if (!error && data && typeof data.valid === 'boolean') {
      return {
        code: String(data.code || code),
        passType: (data.passType as ScanRecord['passType']) || 'unknown',
        valid: Boolean(data.valid),
        title: String(data.title || (data.valid ? 'Verified' : 'Invalid')),
        subtitle: String(data.subtitle || code),
        detail: String(data.detail || ''),
      };
    }
  } catch {
    // Fall back to local verification
  }
  return null;
}

// ---------------------------------------------------------------------------
// 75-Minute Automatic Floor Occupancy Sessions
// ---------------------------------------------------------------------------
export const SESSION_DURATION_MS = 75 * 60 * 1000;

export async function fetchActiveSessions(): Promise<ActiveSession[]> {
  const nowMs = Date.now();
  const local = readJson<ActiveSession[]>(STORAGE_KEYS.ACTIVE_SESSIONS, []).filter(
    (s) => new Date(s.expires_at).getTime() > nowMs
  );

  if (!supabase) return local;

  try {
    const nowIso = new Date(nowMs).toISOString();
    const { data, error } = await supabase
      .from('active_sessions')
      .select('*')
      .gt('expires_at', nowIso)
      .order('checked_in_at', { ascending: false });
    if (!error && data) {
      const sessions = data as ActiveSession[];
      writeJson(STORAGE_KEYS.ACTIVE_SESSIONS, sessions);
      return sessions;
    }
  } catch {
    // fallback to local
  }
  return local;
}

export async function registerActiveSession(input: {
  passCode: string;
  holderName: string;
  sessionType: ActiveSession['session_type'];
}): Promise<{
  added: boolean;
  session: ActiveSession;
  activeSessions: ActiveSession[];
}> {
  const normalizedCode = input.passCode.trim().toUpperCase();
  const nowMs = Date.now();
  const existingList = await fetchActiveSessions();
  const existing = existingList.find(
    (s) =>
      s.pass_code.toUpperCase() === normalizedCode &&
      new Date(s.expires_at).getTime() > nowMs
  );

  if (existing) {
    return { added: false, session: existing, activeSessions: existingList };
  }

  const newSession: ActiveSession = {
    id: crypto.randomUUID ? crypto.randomUUID() : `sess-${nowMs}`,
    pass_code: normalizedCode,
    holder_name: input.holderName,
    session_type: input.sessionType,
    checked_in_at: new Date(nowMs).toISOString(),
    expires_at: new Date(nowMs + SESSION_DURATION_MS).toISOString(),
  };

  const nextSessions = [newSession, ...existingList];
  writeJson(STORAGE_KEYS.ACTIVE_SESSIONS, nextSessions);

  if (supabase) {
    try {
      await supabase.from('active_sessions').insert(newSession);
    } catch {
      // local already saved
    }
  }

  const gym = await fetchGymStatus();
  const nextCap = Math.min(
    gym.max_capacity,
    Math.max(nextSessions.length, gym.current_capacity + 1)
  );
  await updateGymStatus({ current_capacity: nextCap });

  return { added: true, session: newSession, activeSessions: nextSessions };
}

export async function pruneExpiredActiveSessions(): Promise<{
  expiredCount: number;
  activeSessions: ActiveSession[];
  gymStatus?: GymStatus;
}> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let currentList = readJson<ActiveSession[]>(STORAGE_KEYS.ACTIVE_SESSIONS, []);
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('active_sessions')
        .select('*')
        .order('checked_in_at', { ascending: false });
      if (!error && data) {
        currentList = data as ActiveSession[];
      }
    } catch {
      // use local list
    }
  }

  const stillActive = currentList.filter(
    (s) => new Date(s.expires_at).getTime() > nowMs
  );
  const expired = currentList.filter(
    (s) => new Date(s.expires_at).getTime() <= nowMs
  );

  if (expired.length === 0) {
    return { expiredCount: 0, activeSessions: stillActive };
  }

  writeJson(STORAGE_KEYS.ACTIVE_SESSIONS, stillActive);

  if (supabase) {
    try {
      await supabase.from('active_sessions').delete().lte('expires_at', nowIso);
    } catch {
      // local already pruned
    }
  }

  const gym = await fetchGymStatus();
  const nextCap = Math.max(0, gym.current_capacity - expired.length);
  const updatedGym = await updateGymStatus({ current_capacity: nextCap });

  return {
    expiredCount: expired.length,
    activeSessions: stillActive,
    gymStatus: updatedGym,
  };
}

export async function fastForwardActiveSessionsDemo(): Promise<{
  expiredCount: number;
  activeSessions: ActiveSession[];
  gymStatus: GymStatus;
}> {
  const currentActive = await fetchActiveSessions();
  const count = currentActive.length;

  writeJson(STORAGE_KEYS.ACTIVE_SESSIONS, []);

  if (supabase && count > 0) {
    try {
      const ids = currentActive.map((s) => s.id);
      await supabase.from('active_sessions').delete().in('id', ids);
    } catch {
      // local already cleared
    }
  }

  const gym = await fetchGymStatus();
  const decrement = count > 0 ? count : gym.current_capacity > 0 ? 1 : 0;
  const updatedGym = await updateGymStatus({
    current_capacity: Math.max(0, gym.current_capacity - decrement),
  });

  return {
    expiredCount: decrement,
    activeSessions: [],
    gymStatus: updatedGym,
  };
}

// ---------------------------------------------------------------------------
// Realtime Subscriptions (Supabase Realtime + localStorage sync)
// ---------------------------------------------------------------------------
export function subscribeClubRealtime(callbacks: {
  onGymStatusChange?: () => void;
  onGuestPassesChange?: () => void;
  onRecoveryBookingsChange?: () => void;
  onActiveSessionsChange?: () => void;
}): () => void {
  const handleLocalSync = (e: Event) => {
    const key = (e as CustomEvent<{ key?: string }>).detail?.key;
    if (key === STORAGE_KEYS.GYM_STATUS) callbacks.onGymStatusChange?.();
    if (key === STORAGE_KEYS.GUEST_PASSES) callbacks.onGuestPassesChange?.();
    if (key === STORAGE_KEYS.RECOVERY_BOOKINGS) callbacks.onRecoveryBookingsChange?.();
    if (key === STORAGE_KEYS.ACTIVE_SESSIONS) callbacks.onActiveSessionsChange?.();
  };

  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === STORAGE_KEYS.GYM_STATUS) callbacks.onGymStatusChange?.();
    if (e.key === STORAGE_KEYS.GUEST_PASSES) callbacks.onGuestPassesChange?.();
    if (e.key === STORAGE_KEYS.RECOVERY_BOOKINGS) callbacks.onRecoveryBookingsChange?.();
    if (e.key === STORAGE_KEYS.ACTIVE_SESSIONS) callbacks.onActiveSessionsChange?.();
  };

  window.addEventListener('fibers:storage-sync', handleLocalSync);
  window.addEventListener('storage', handleStorageEvent);

  let channel: ReturnType<SupabaseClient['channel']> | null = null;
  if (supabase) {
    channel = supabase
      .channel('fibers-heliopolis-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gym_status' },
        () => callbacks.onGymStatusChange?.()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guest_passes' },
        () => callbacks.onGuestPassesChange?.()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'recovery_bookings' },
        () => callbacks.onRecoveryBookingsChange?.()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'active_sessions' },
        () => callbacks.onActiveSessionsChange?.()
      )
      .subscribe();
  }

  return () => {
    window.removeEventListener('fibers:storage-sync', handleLocalSync);
    window.removeEventListener('storage', handleStorageEvent);
    if (channel && supabase) {
      supabase.removeChannel(channel);
    }
  };
}
