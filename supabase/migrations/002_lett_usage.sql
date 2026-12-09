-- Daily usage counter for the draft-reply Edge Function (Chrome extension).
-- One row per random installation ID, per UTC day, per kind of request.
-- Only the Edge Function (service role) can read or write it.
create table if not exists public.lett_usage (
  install_id uuid not null,
  day date not null default ((now() at time zone 'utc')::date),
  kind text not null,
  count integer not null default 0,
  primary key (install_id, day, kind),
  constraint lett_usage_kind check (kind in ('draft', 'transcribe'))
);
alter table public.lett_usage enable row level security;
revoke all on public.lett_usage from anon, authenticated;
-- No RLS policies on purpose: anon/authenticated get nothing; service_role bypasses RLS.

-- Adds 1 to today's counter unless it already reached p_limit.
-- Returns the new count, or null when the limit is reached (nothing is changed then).
create or replace function public.lett_usage_bump(p_install_id uuid, p_kind text, p_limit integer)
returns integer
language sql
security invoker
set search_path = ''
as $$
  insert into public.lett_usage as u (install_id, day, kind, count)
  values (p_install_id, (now() at time zone 'utc')::date, p_kind, 1)
  on conflict (install_id, day, kind) do update
    set count = u.count + 1
    where u.count < p_limit
  returning u.count;
$$;
revoke all on function public.lett_usage_bump(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.lett_usage_bump(uuid, text, integer) to service_role;

-- TODO(owner): decide retention for usage rows (Privacy page says it's to be stated), e.g.
-- delete from public.lett_usage where day < current_date - 30;  -- run daily via pg_cron
