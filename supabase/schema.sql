-- ============================================================================
-- MY WEDDING ART — Unified Multi-Couple Supabase Schema
-- Powers:
--   1. mywedding.art inquiry form  -> public.studio_inquiries
--   2. Client wedding registry     -> public.weddings
--   3. All client RSVPs & Replies  -> public.wedding_rsvps
--
-- Security: Row Level Security (RLS) is enabled with ZERO public policies.
-- All reads/writes go exclusively through the `mywedding-api` Edge Function.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Studio Inquiries (from https://mywedding.art)
create table if not exists public.studio_inquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  couple_names text not null,
  email text not null,
  wedding_date text default '',
  wedding_location text default '',
  languages text default '',
  atmosphere text default '',
  scope text default '',
  timeline text default '',
  moodboard_url text default '',
  notes text default '',
  extra jsonb not null default '{}'::jsonb
);

-- 2. Master Wedding Registry (add 1 row per new client couple)
create table if not exists public.weddings (
  slug text primary key,
  couple_name text not null,
  event_dates text default '',
  replies_passcode text not null,
  notify_email text default '',
  created_at timestamptz not null default now()
);

-- 3. Guest RSVPs for ALL Client Weddings
create table if not exists public.wedding_rsvps (
  id uuid primary key default gen_random_uuid(),
  wedding_slug text not null references public.weddings(slug) on delete cascade,
  submitted_at timestamptz not null default now(),
  full_name text not null,
  attending boolean not null,
  events text default '',
  guest_count integer not null default 0,
  guest_names text default '',
  dietary text default '',
  shuttle boolean not null default false,
  airport text default '',
  message text default '',
  lang text default 'en',
  extra jsonb not null default '{}'::jsonb
);

create index if not exists idx_wedding_rsvps_slug_date
  on public.wedding_rsvps (wedding_slug, submitted_at desc);

-- Lock down all 3 tables (service_role inside Edge Function bypasses RLS)
alter table public.studio_inquiries enable row level security;
alter table public.weddings enable row level security;
alter table public.wedding_rsvps enable row level security;

-- Seed your first two weddings (change passcodes / notify_email anytime in Table Editor)
insert into public.weddings (slug, couple_name, event_dates, replies_passcode, notify_email)
values
  ('bogdan-catalina', 'Bogdan & Cătălina', '28 May 2027', '28052027', 'hello@mywedding.art'),
  ('keller-julia', 'Keller & Julia', '17–18 September 2027', '18092027', 'hello@mywedding.art')
on conflict (slug) do nothing;
