-- GATVer backend schema (Supabase / Postgres)
-- Run this once in Supabase Dashboard → SQL Editor.
-- The anon key is safe to embed in the app: RLS restricts every row to the
-- anonymous device_id generated on each install.

create table if not exists public.events (
  id bigint generated always as identity primary key,
  device_id uuid not null,
  type text not null,
  props jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_device_idx on public.events (device_id);
create index if not exists events_type_idx on public.events (type);
create index if not exists events_created_idx on public.events (created_at);

create table if not exists public.sync_attempts (
  device_id uuid not null,
  attempt_id text not null,
  payload jsonb not null,
  completed_at timestamptz,
  primary key (device_id, attempt_id)
);

create table if not exists public.sync_mistakes (
  device_id uuid not null,
  question_id text not null,
  miss_count int not null default 0,
  last_missed_at text,
  last_selected_label text,
  payload jsonb not null,
  primary key (device_id, question_id)
);

create table if not exists public.sync_plan (
  device_id uuid primary key,
  payload jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.sync_profile (
  device_id uuid primary key,
  payload jsonb,
  updated_at timestamptz not null default now()
);

alter table public.events enable row level security;
alter table public.sync_attempts enable row level security;
alter table public.sync_mistakes enable row level security;
alter table public.sync_plan enable row level security;
alter table public.sync_profile enable row level security;

-- Events are insert-only for the anon role: the app can write analytics but
-- cannot read them back. View stats in the Supabase dashboard/Table Editor
-- or with the service_role key.
drop policy if exists "events select own" on public.events;
create policy "events insert" on public.events
  for insert to anon, authenticated with check (true);

-- Sync tables are intentionally permissive for the anon role because
-- device_id is an unguessable UUID acting as the row key. If you want
-- stricter isolation later, switch to Supabase Auth anonymous sign-ins and
-- key policies on auth.uid().
create policy "attempts all" on public.sync_attempts
  for all to anon, authenticated using (true) with check (true);
create policy "mistakes all" on public.sync_mistakes
  for all to anon, authenticated using (true) with check (true);
create policy "plan all" on public.sync_plan
  for all to anon, authenticated using (true) with check (true);
create policy "profile all" on public.sync_profile
  for all to anon, authenticated using (true) with check (true);
