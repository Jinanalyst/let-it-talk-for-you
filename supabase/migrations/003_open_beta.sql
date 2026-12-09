-- lett. open beta: accounts, voice, optional history, product events, admin stats.
-- Every table has RLS. Users only ever reach their own rows.

-- 1. Profile (one row per signed-in user) -------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  sign_off_name text check (sign_off_name is null or length(sign_off_name) <= 40),
  save_history boolean not null default false,          -- off by default: no message text is stored
  voice_traits jsonb not null default '[]'::jsonb,      -- up to 5 short labels, e.g. "No emoji"
  traits_updated_at timestamptz,
  founding_offer_shown_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "own profile: read"   on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own profile: insert" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "own profile: update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own profile: delete" on public.profiles for delete to authenticated using (id = (select auth.uid()));

-- 2. Voice samples the user pasted ---------------------------------------------------
create table if not exists public.voice_samples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position smallint not null default 0 check (position between 0 and 2),
  text text not null check (length(text) <= 2000),
  created_at timestamptz not null default now(),
  unique (user_id, position)
);
alter table public.voice_samples enable row level security;
create policy "own samples" on public.voice_samples for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 3. Drafts: written only when the user is signed in AND turned on "Save history" ----
create table if not exists public.drafts (
  id uuid primary key,                                  -- same id as the card in the browser
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel text not null check (channel in ('Email', 'Slack', 'DM')),
  incoming text check (incoming is null or length(incoming) <= 8000),
  gist text check (gist is null or length(gist) <= 1500),
  draft text check (draft is null or length(draft) <= 4000),   -- what lett. wrote
  final text check (final is null or length(final) <= 4000),   -- what the user copied
  status text not null check (status in ('queued', 'sent', 'skipped')),
  similarity real check (similarity is null or similarity between 0 and 1),
  words integer,
  gist_seconds real,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists drafts_user_time on public.drafts (user_id, updated_at desc);
alter table public.drafts enable row level security;
create policy "own drafts" on public.drafts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 4. Product events (no message text) ------------------------------------------------
create table if not exists public.events (
  id bigint generated always as identity primary key,
  install_id uuid not null,                             -- random per-browser id
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (name in (
    'visit', 'first_draft', 'draft_generated', 'draft_copied', 'draft_edited', 'signup',
    'later_added', 'return_day_1', 'return_day_7', 'founding_offer_shown', 'founding_offer_clicked')),
  props jsonb not null default '{}'::jsonb check (octet_length(props::text) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists events_time on public.events (created_at);
create index if not exists events_install on public.events (install_id, name);
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant insert (install_id, user_id, name, props) on public.events to anon, authenticated;
-- Anyone may add an event, but only as themselves (or anonymously). Nobody can read them back.
create policy "add own events" on public.events for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

-- 5. Admins + daily stats -------------------------------------------------------------
create table if not exists public.app_admins (user_id uuid primary key references auth.users (id) on delete cascade);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;
-- After your first Google sign-in, make yourself admin once (SQL editor):
--   insert into public.app_admins (user_id) select id from auth.users where email = '<your email>';

create or replace function public.admin_daily(p_days integer default 30)
returns table (
  day date, visitors bigint, new_visitors bigint, first_drafts bigint, visit_to_first_draft numeric,
  signups bigint, signup_rate numeric, d1_return numeric, d7_return numeric, replies_per_user numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_admins a where a.user_id = auth.uid()) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return query
  with ev as (
    select e.install_id, e.name, (e.created_at at time zone 'utc')::date as d from public.events e
    where e.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 180) + 8)
  ),
  firsts as (select install_id, min(d) as first_day from ev where name = 'visit' group by install_id),
  days as (select generate_series((now() at time zone 'utc')::date - least(greatest(p_days, 1), 180) + 1, (now() at time zone 'utc')::date, interval '1 day')::date as d)
  select
    days.d,
    (select count(distinct install_id) from ev where ev.d = days.d and name = 'visit'),
    (select count(*) from firsts f where f.first_day = days.d),
    (select count(distinct install_id) from ev where ev.d = days.d and name = 'first_draft'),
    round((select count(distinct ev.install_id) from ev join firsts f using (install_id) where ev.name = 'first_draft' and f.first_day = days.d)::numeric
          / nullif((select count(*) from firsts f where f.first_day = days.d), 0), 3),
    (select count(*) from ev where ev.d = days.d and name = 'signup'),
    round((select count(*) from ev where ev.d = days.d and name = 'signup')::numeric
          / nullif((select count(*) from firsts f where f.first_day = days.d), 0), 3),
    round((select count(distinct ev.install_id) from ev join firsts f using (install_id) where ev.name = 'return_day_1' and f.first_day = days.d)::numeric
          / nullif((select count(*) from firsts f where f.first_day = days.d), 0), 3),
    round((select count(distinct ev.install_id) from ev join firsts f using (install_id) where ev.name = 'return_day_7' and f.first_day = days.d)::numeric
          / nullif((select count(*) from firsts f where f.first_day = days.d), 0), 3),
    round((select count(*) from ev where ev.d = days.d and name = 'draft_copied')::numeric
          / nullif((select count(distinct install_id) from ev where ev.d = days.d and name = 'draft_copied'), 0), 2)
  from days
  order by days.d desc;
end $$;
revoke all on function public.admin_daily(integer) from public, anon;
grant execute on function public.admin_daily(integer) to authenticated;

-- 6. Usage counter: add kinds for the web app and trait summaries ----------------------
alter table public.lett_usage drop constraint if exists lett_usage_kind;
alter table public.lett_usage add constraint lett_usage_kind check (kind in ('draft', 'transcribe', 'traits'));
-- install_id also holds the user id for signed-in users (both are UUIDs).
