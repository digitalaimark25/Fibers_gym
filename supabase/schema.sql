-- ============================================================================
-- Fibers Club — Heliopolis ("the wellbeing club")
-- Supabase PostgreSQL Schema with RLS & Realtime
-- Branch: 22 Ahmed Tayseer St, Al Golf, Heliopolis, Cairo
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. gym_status (single-row Heliopolis live status)
-- ----------------------------------------------------------------------------
create table if not exists public.gym_status (
  id int primary key default 1 check (id = 1),
  branch_name text not null default 'Fibers Club — Heliopolis',
  is_open boolean not null default true,
  operating_hours text not null default '6:00 AM – 12:00 AM',
  current_capacity int not null default 58 check (current_capacity >= 0),
  max_capacity int not null default 140 check (max_capacity > 0),
  updated_at timestamptz not null default now()
);

insert into public.gym_status (id, branch_name, is_open, operating_hours, current_capacity, max_capacity)
values (1, 'Fibers Club — Heliopolis', true, '6:00 AM – 12:00 AM', 58, 140)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 2. profiles (member profiles)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null unique,
  membership_id text not null unique,
  tier text not null default 'Gold' check (tier in ('Gold', 'Platinum', 'VIP')),
  renewal_date date not null default (current_date + interval '1 year')::date,
  created_at timestamptz not null default now()
);

-- Seed demo members for instant owner/reception QR verification
insert into public.profiles (full_name, phone, membership_id, tier, renewal_date)
values
  ('Karim El-Masry', '+201001122334', 'FIB-40821', 'Gold', '2027-06-15'),
  ('Nourhan Mansour', '+201112233445', 'FIB-71904', 'Platinum', '2027-09-30'),
  ('Tarek Abou El-Naga', '+201223344556', 'FIB-90012', 'VIP', '2028-01-10')
on conflict (membership_id) do nothing;

-- ----------------------------------------------------------------------------
-- 3. guest_passes (member-issued guest invitations)
-- ----------------------------------------------------------------------------
create table if not exists public.guest_passes (
  id uuid primary key default gen_random_uuid(),
  member_id text not null,
  member_name text not null,
  guest_name text not null,
  guest_phone text not null,
  pass_code text not null unique,
  tier_at_issue text not null check (tier_at_issue in ('Gold', 'Platinum', 'VIP')),
  status text not null default 'active' check (status in ('active', 'redeemed', 'expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_guest_passes_member_id on public.guest_passes (member_id);
create index if not exists idx_guest_passes_pass_code on public.guest_passes (pass_code);

-- ----------------------------------------------------------------------------
-- 4. recovery_bookings (Sauna, Steam Room, Jacuzzi 30-min slot reservations)
-- ----------------------------------------------------------------------------
create table if not exists public.recovery_bookings (
  id uuid primary key default gen_random_uuid(),
  member_id text not null,
  member_name text not null,
  facility text not null check (facility in ('sauna', 'steam', 'jacuzzi')),
  booking_date date not null,
  time_slot text not null,
  booking_code text not null unique,
  status text not null default 'confirmed' check (status in ('confirmed', 'checked_in', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists idx_recovery_bookings_slot
  on public.recovery_bookings (facility, booking_date, time_slot, status);
create index if not exists idx_recovery_bookings_member
  on public.recovery_bookings (member_id);
create index if not exists idx_recovery_bookings_code
  on public.recovery_bookings (booking_code);

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- NOTE: Permissive demo policies below allow instant unauthenticated / demo
-- testing of member passes, guest passes, recovery slots, and staff scanning.
-- TIGHTEN BEFORE PRODUCTION: scope SELECT/INSERT/UPDATE to auth.uid() and
-- restrict staff updates & gym_status writes to authenticated staff roles.
-- ----------------------------------------------------------------------------
alter table public.gym_status enable row level security;
alter table public.profiles enable row level security;
alter table public.guest_passes enable row level security;
alter table public.recovery_bookings enable row level security;

-- gym_status demo policies (tighten writes to staff role in production)
drop policy if exists "demo_gym_status_read" on public.gym_status;
create policy "demo_gym_status_read" on public.gym_status for select using (true);
drop policy if exists "demo_gym_status_write" on public.gym_status;
create policy "demo_gym_status_write" on public.gym_status for all using (true) with check (true);

-- profiles demo policies (tighten to auth.uid() = id in production)
drop policy if exists "demo_profiles_all" on public.profiles;
create policy "demo_profiles_all" on public.profiles for all using (true) with check (true);

-- guest_passes demo policies (tighten to member_id = auth.uid()::text + staff role in production)
drop policy if exists "demo_guest_passes_all" on public.guest_passes;
create policy "demo_guest_passes_all" on public.guest_passes for all using (true) with check (true);

-- recovery_bookings demo policies (tighten to member_id = auth.uid()::text + staff role in production)
drop policy if exists "demo_recovery_bookings_all" on public.recovery_bookings;
create policy "demo_recovery_bookings_all" on public.recovery_bookings for all using (true) with check (true);

-- ----------------------------------------------------------------------------
-- Enable Supabase Realtime publications
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gym_status'
  ) then
    alter publication supabase_realtime add table public.gym_status;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'guest_passes'
  ) then
    alter publication supabase_realtime add table public.guest_passes;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recovery_bookings'
  ) then
    alter publication supabase_realtime add table public.recovery_bookings;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 5. active_sessions (automatic 75-minute floor occupancy sessions)
-- ----------------------------------------------------------------------------
create table if not exists public.active_sessions (
  id uuid primary key default gen_random_uuid(),
  pass_code text not null,
  holder_name text not null,
  session_type text not null check (session_type in ('member', 'guest', 'recovery')),
  checked_in_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '75 minutes')
);

create index if not exists idx_active_sessions_expires_at
  on public.active_sessions (expires_at);
create index if not exists idx_active_sessions_pass_code
  on public.active_sessions (pass_code);

alter table public.active_sessions enable row level security;

drop policy if exists "demo_active_sessions_all" on public.active_sessions;
create policy "demo_active_sessions_all" on public.active_sessions for all using (true) with check (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'active_sessions'
  ) then
    alter publication supabase_realtime add table public.active_sessions;
  end if;
end $$;
