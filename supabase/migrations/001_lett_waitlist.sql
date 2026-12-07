create table if not exists public.lett_waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  source text default 'lett.live',
  created_at timestamptz not null default now(),
  constraint lett_waitlist_email_format check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  constraint lett_waitlist_source_len check (source is null or length(source) <= 64)
);
create unique index if not exists lett_waitlist_email_key on public.lett_waitlist (lower(email));
alter table public.lett_waitlist enable row level security;
revoke all on public.lett_waitlist from anon, authenticated;
grant insert (email, source) on public.lett_waitlist to anon;
create policy "anon can join lett waitlist" on public.lett_waitlist
  for insert to anon with check (true);
