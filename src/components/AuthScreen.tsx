import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type { MemberProfile, MembershipTier } from '../types';
import { DEMO_MEMBERS, FIBERS_CLUB_INFO, TIER_META } from '../lib/clubData';
import { formatEgyptianPhone, normalizeEgyptianPhone } from '../lib/phone';
import { saveStoredSession, signInOrSignUpMember } from '../lib/supabase';
import { FibersLogo } from './FibersLogo';

interface AuthScreenProps {
  onAuthenticated: (profile: MemberProfile) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = normalizeEgyptianPhone(phoneInput);
    if (!normalized) {
      setError('Enter a valid Egyptian mobile number (e.g. 010XXXXXXXX or +2010XXXXXXXX).');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    setLoading(true);
    try {
      const { profile } = await signInOrSignUpMember({
        mode,
        phoneE164: normalized,
        password,
        fullName,
      });
      onAuthenticated(profile);
    } catch {
      setError('Unable to sign in right now. Please try again or use a demo pass below.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSignIn = (tier: MembershipTier) => {
    const demoProfile = DEMO_MEMBERS[tier];
    saveStoredSession(demoProfile);
    onAuthenticated(demoProfile);
  };

  return (
    <div className="fibers-ambient min-h-dvh w-full">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 pt-safe-hero pb-[max(env(safe-area-inset-bottom),2rem)]">
        <div>
          {/* Brand Header */}
          <header className="flex flex-col items-start">
            <FibersLogo size="hero" />
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" />
                22 Ahmed Tayseer St, Al Golf
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#38BDF8]" />
                {FIBERS_CLUB_INFO.hours}
              </span>
            </div>
          </header>

          {/* Main Auth Card */}
          <section
            aria-label="Member Sign In"
            className="fibers-surface mt-6 rounded-3xl p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <h1 className="font-display text-xl font-bold text-[#F8FAFC]">
                  {mode === 'login' ? 'Member Access' : 'Activate Member App'}
                </h1>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Heliopolis Club Pass · Recovery · Guest Invites
                </p>
              </div>
              <div className="flex rounded-xl border border-white/10 bg-[#070D19]/80 p-1">
                <button
                  id="auth-mode-login"
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-all ${
                    mode === 'login'
                      ? 'bg-[#1D4ED8] text-white shadow-sm'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  id="auth-mode-signup"
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-all ${
                    mode === 'signup'
                      ? 'bg-[#1D4ED8] text-white shadow-sm'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Register
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      id="auth-fullname"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Karim El-Masry"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="min-h-12 w-full rounded-2xl border border-white/10 bg-[#070D19]/85 py-3 pr-4 pl-10 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none transition focus:border-[#38BDF8]/70 focus:ring-2 focus:ring-[#38BDF8]/20"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-phone"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Egyptian Mobile Number
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="010 1234 5678 or +2010..."
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="min-h-12 w-full rounded-2xl border border-white/10 bg-[#070D19]/85 py-3 pr-4 pl-10 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none transition focus:border-[#38BDF8]/70 focus:ring-2 focus:ring-[#38BDF8]/20"
                  />
                </div>
                {normalizeEgyptianPhone(phoneInput) && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-[#38BDF8]">
                    <CheckCircle2 className="h-3 w-3" />
                    Normalized: {formatEgyptianPhone(normalizeEgyptianPhone(phoneInput)!)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="min-h-12 w-full rounded-2xl border border-white/10 bg-[#070D19]/85 py-3 pr-4 pl-10 text-sm text-[#F8FAFC] placeholder-[#94A3B8]/60 outline-none transition focus:border-[#38BDF8]/70 focus:ring-2 focus:ring-[#38BDF8]/20"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <button
                id="auth-submit-btn"
                type="submit"
                disabled={loading}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#103778] via-[#1D4ED8] to-[#0EA5E9] px-4 text-sm font-semibold text-white shadow-[0_10px_28px_-8px_rgba(29,78,216,0.85)] transition active:scale-[0.98] disabled:opacity-60"
              >
                {loading
                  ? 'Connecting to Heliopolis Club...'
                  : mode === 'login'
                    ? 'Enter Fibers Club'
                    : 'Create Member Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </section>

          {/* 1-Click Demo Member Sign-In Cards */}
          <section aria-label="1-Click Demo Member Sign-In" className="mt-5">
            <div className="mb-2.5 flex items-center justify-between px-1">
              <h2 className="font-display text-xs font-semibold tracking-[0.12em] text-[#94A3B8] uppercase">
                1-Click Demo Member Sign-In
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#38BDF8]">
                <Sparkles className="h-3 w-3" />
                Instant Access
              </span>
            </div>

            <div className="space-y-2.5">
              {/* Fibers Gold */}
              <button
                id="demo-signin-gold"
                type="button"
                onClick={() => handleDemoSignIn('Gold')}
                className="fibers-surface group flex min-h-16 w-full items-center justify-between rounded-2xl p-3.5 text-left transition hover:border-[#EAB308]/40 active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAB308]/15 text-[#EAB308]">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#F8FAFC]">
                        {TIER_META.Gold.label}
                      </span>
                      <span className="rounded-full bg-[#EAB308]/15 px-2 py-0.5 text-[10px] font-semibold text-[#EAB308]">
                        2 Guest Passes
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      {DEMO_MEMBERS.Gold.full_name} · {DEMO_MEMBERS.Gold.membership_id}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#F8FAFC]" />
              </button>

              {/* Fibers Platinum */}
              <button
                id="demo-signin-platinum"
                type="button"
                onClick={() => handleDemoSignIn('Platinum')}
                className="fibers-surface group flex min-h-16 w-full items-center justify-between rounded-2xl p-3.5 text-left transition hover:border-[#38BDF8]/45 active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#38BDF8]/15 text-[#38BDF8]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#F8FAFC]">
                        {TIER_META.Platinum.label}
                      </span>
                      <span className="rounded-full bg-[#38BDF8]/15 px-2 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                        4 Guest Passes
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      {DEMO_MEMBERS.Platinum.full_name} · {DEMO_MEMBERS.Platinum.membership_id}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#F8FAFC]" />
              </button>

              {/* Fibers VIP */}
              <button
                id="demo-signin-vip"
                type="button"
                onClick={() => handleDemoSignIn('VIP')}
                className="group relative flex min-h-16 w-full items-center justify-between overflow-hidden rounded-2xl border border-[#EAB308]/35 bg-gradient-to-r from-[#16223B] via-[#131F36] to-[#1E1B16] p-3.5 text-left shadow-[0_10px_28px_-14px_rgba(234,179,8,0.45)] transition hover:border-[#EAB308]/60 active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#EAB308]/30 to-[#EAB308]/10 text-[#FACC15]">
                    <Crown className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display text-sm font-bold text-[#F8FAFC]">
                        {TIER_META.VIP.label}
                      </span>
                      <span className="rounded-full bg-[#EAB308]/20 px-2 py-0.5 text-[10px] font-semibold text-[#FACC15]">
                        6 Guest Passes
                      </span>
                      <span className="rounded-full border border-[#EAB308]/35 bg-[#EAB308]/10 px-2 py-0.5 text-[9.5px] font-semibold text-[#FDE047]">
                        Member Since 2021
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      {DEMO_MEMBERS.VIP.full_name} · {DEMO_MEMBERS.VIP.membership_id}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#EAB308] transition group-hover:translate-x-0.5" />
              </button>
            </div>
          </section>
        </div>

        <footer className="mt-6 text-center text-[11px] text-[#94A3B8]/80">
          Fibers Club — Heliopolis Only · Installable Member PWA
        </footer>
      </div>
    </div>
  );
};
