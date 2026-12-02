import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LogOut, Wifi, WifiOff } from 'lucide-react';
import type {
  ActiveSession,
  AppTab,
  GuestPass,
  GymStatus,
  MemberProfile,
  MembershipTier,
  RecoveryBooking,
  RecoveryFacility,
} from './types';
import {
  DEFAULT_GYM_STATUS,
  DEMO_MEMBERS,
  TIER_GUEST_ALLOWANCE,
} from './lib/clubData';
import {
  createGuestPass,
  createRecoveryBooking,
  fastForwardActiveSessionsDemo,
  fetchActiveSessions,
  fetchGuestPasses,
  fetchGymStatus,
  fetchRecoveryBookings,
  getStoredSession,
  isSupabaseConfigured,
  pruneExpiredActiveSessions,
  saveStoredSession,
  signOutMember,
  subscribeClubRealtime,
  updateGymStatus,
  updateRecoveryBookingStatus,
} from './lib/supabase';
import { AuthScreen } from './components/AuthScreen';
import { BottomNav } from './components/BottomNav';
import { FibersLogo } from './components/FibersLogo';
import { GuestPassHub } from './components/GuestPassHub';
import { GuestPassPublicView } from './components/GuestPassPublicView';
import { HomeDashboard } from './components/HomeDashboard';
import { MembershipPassScreen } from './components/MembershipPassScreen';
import { RecoveryBookingScreen } from './components/RecoveryBookingScreen';
import { StaffScannerView } from './components/StaffScannerView';

export const App: React.FC = () => {
  const [member, setMember] = useState<MemberProfile | null>(() => getStoredSession());
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [gymStatus, setGymStatus] = useState<GymStatus>(DEFAULT_GYM_STATUS);
  const [guestPasses, setGuestPasses] = useState<GuestPass[]>([]);
  const [recoveryBookings, setRecoveryBookings] = useState<RecoveryBooking[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);

  const loadClubData = useCallback(async () => {
    const [status, passes, bookings, sessions] = await Promise.all([
      fetchGymStatus(),
      fetchGuestPasses(),
      fetchRecoveryBookings(),
      fetchActiveSessions(),
    ]);
    setGymStatus(status);
    setGuestPasses(passes);
    setRecoveryBookings(bookings);
    setActiveSessions(sessions);
  }, []);

  useEffect(() => {
    if (!member) return;
    void loadClubData();

    const unsubscribe = subscribeClubRealtime({
      onGymStatusChange: () => {
        void fetchGymStatus().then(setGymStatus);
      },
      onGuestPassesChange: () => {
        void fetchGuestPasses().then(setGuestPasses);
      },
      onRecoveryBookingsChange: () => {
        void fetchRecoveryBookings().then(setRecoveryBookings);
      },
      onActiveSessionsChange: () => {
        void fetchActiveSessions().then(setActiveSessions);
      },
    });

    // 15-second interval check to expire 75-minute floor sessions automatically
    const pruneInterval = window.setInterval(() => {
      void pruneExpiredActiveSessions().then((res) => {
        setActiveSessions(res.activeSessions);
        if (res.gymStatus) setGymStatus(res.gymStatus);
      });
    }, 15_000);

    return () => {
      unsubscribe();
      window.clearInterval(pruneInterval);
    };
  }, [member, loadClubData]);

  const handleUpdateGymStatus = async (
    patch: Partial<Pick<GymStatus, 'is_open' | 'current_capacity'>>
  ) => {
    const next = await updateGymStatus(patch);
    setGymStatus(next);
  };

  const handleFastForwardSessions = async () => {
    const res = await fastForwardActiveSessionsDemo();
    setActiveSessions(res.activeSessions);
    setGymStatus(res.gymStatus);
  };

  const handleSwitchTier = (tier: MembershipTier) => {
    if (!member) return;
    const demoBase = DEMO_MEMBERS[tier];
    const updated: MemberProfile = member.is_demo
      ? demoBase
      : {
          ...member,
          tier,
          member_since: tier === 'VIP' ? '2021' : member.member_since,
        };
    saveStoredSession(updated);
    setMember(updated);
  };

  const handleBookRecovery = async (input: {
    facility: RecoveryFacility;
    bookingDate: string;
    timeSlot: string;
  }) => {
    if (!member) throw new Error('Not authenticated');
    const created = await createRecoveryBooking({
      member,
      facility: input.facility,
      bookingDate: input.bookingDate,
      timeSlot: input.timeSlot,
    });
    const refreshed = await fetchRecoveryBookings();
    setRecoveryBookings(refreshed);
    return created;
  };

  const handleCancelRecovery = async (bookingCode: string) => {
    await updateRecoveryBookingStatus(bookingCode, 'cancelled');
    const refreshed = await fetchRecoveryBookings();
    setRecoveryBookings(refreshed);
  };

  const handleCreateGuestPass = async (input: {
    guestName: string;
    guestPhone: string;
  }) => {
    if (!member) throw new Error('Not authenticated');
    const created = await createGuestPass({
      member,
      guestName: input.guestName,
      guestPhone: input.guestPhone,
    });
    const refreshed = await fetchGuestPasses();
    setGuestPasses(refreshed);
    return created;
  };

  const handleSignOut = async () => {
    await signOutMember();
    setMember(null);
    setActiveTab('home');
  };

  const myBookings = useMemo(
    () =>
      member
        ? recoveryBookings.filter((b) => b.member_id === member.membership_id)
        : [],
    [recoveryBookings, member]
  );

  const upcomingRecoveryCount = useMemo(
    () => myBookings.filter((b) => b.status === 'confirmed').length,
    [myBookings]
  );

  const remainingGuestPasses = useMemo(() => {
    if (!member) return 0;
    const allowance = TIER_GUEST_ALLOWANCE[member.tier];
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const used = guestPasses.filter(
      (p) => p.member_id === member.membership_id && p.created_at.startsWith(ym)
    ).length;
    return Math.max(0, allowance - used);
  }, [guestPasses, member]);

  const [guestCodeParam, setGuestCodeParam] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('guest');
    return code ? code.trim().toUpperCase() : null;
  });

  if (guestCodeParam) {
    return (
      <GuestPassPublicView
        passCode={guestCodeParam}
        onOpenMemberApp={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('guest');
          window.history.replaceState({}, '', url.toString());
          setGuestCodeParam(null);
        }}
      />
    );
  }

  // Launch directly into AuthScreen when no session exists (no marketing site)
  if (!member) {
    return <AuthScreen onAuthenticated={setMember} />;
  }

  return (
    <div className="fibers-ambient min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
        {/* Sticky Mobile App Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/8 bg-[#070D19]/92 px-4 pt-safe pb-3 backdrop-blur-xl">
          <FibersLogo size="compact" />
          <div className="flex shrink-0 items-center gap-2">
            <span
              title={
                isSupabaseConfigured
                  ? 'Realtime Supabase Connected'
                  : 'Offline / Demo Mode (localStorage synced)'
              }
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0E1A2F] px-2.5 py-1 text-[10px] font-medium text-[#94A3B8]"
            >
              {isSupabaseConfigured ? (
                <>
                  <Wifi className="h-3 w-3 text-emerald-400" />
                  Live
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-[#38BDF8]" />
                  Demo
                </>
              )}
            </span>
            <button
              id="sign-out-btn"
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#0E1A2F] text-[#94A3B8] transition hover:text-white active:scale-95"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main Scrollable Screen Area */}
        <main className="flex-1 px-4 pt-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))]">
          {activeTab === 'home' && (
            <HomeDashboard
              member={member}
              gymStatus={gymStatus}
              myBookings={myBookings}
              activeSessions={activeSessions}
              remainingGuestPasses={remainingGuestPasses}
              onNavigate={setActiveTab}
              onUpdateGymStatus={handleUpdateGymStatus}
              onFastForwardSessions={handleFastForwardSessions}
            />
          )}

          {activeTab === 'pass' && (
            <MembershipPassScreen
              member={member}
              onSwitchTier={handleSwitchTier}
            />
          )}

          {activeTab === 'recovery' && (
            <RecoveryBookingScreen
              member={member}
              allBookings={recoveryBookings}
              onBookSlot={handleBookRecovery}
              onCancelBooking={handleCancelRecovery}
            />
          )}

          {activeTab === 'guests' && (
            <GuestPassHub
              member={member}
              allPasses={guestPasses}
              onCreatePass={handleCreateGuestPass}
            />
          )}

          {activeTab === 'staff' && (
            <StaffScannerView
              currentMember={member}
              guestPasses={guestPasses}
              recoveryBookings={recoveryBookings}
              activeSessions={activeSessions}
              onDataMutated={loadClubData}
            />
          )}
        </main>

        {/* 5-Tab Mobile Bottom Bar */}
        <BottomNav
          activeTab={activeTab}
          onChange={setActiveTab}
          upcomingRecoveryCount={upcomingRecoveryCount}
        />
      </div>
    </div>
  );
};

export default App;
