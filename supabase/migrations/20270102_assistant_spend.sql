-- What the assistant has cost, per day. Only the server function can read or change it.
create table if not exists public.ai_spend (
  on_day date primary key,
  usd numeric(12, 6) not null default 0 check (usd >= 0),
  calls integer not null default 0
);
alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from public, anon, authenticated;

-- Sets money aside before a message goes to the AI. Says 'day' or 'month' when that would pass the limit.
create or replace function public.ai_reserve(p_usd numeric, p_day numeric, p_month numeric)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'utc')::date;
  today numeric;
  month numeric;
begin
  perform pg_advisory_xact_lock(482017);
  select coalesce(sum(usd) filter (where on_day = d), 0), coalesce(sum(usd), 0) into today, month
    from public.ai_spend where on_day >= date_trunc('month', d)::date;
  if p_usd is null or p_usd < 0 or month + p_usd > coalesce(p_month, 0) then return jsonb_build_object('ok', 'month', 'day', d); end if;
  if today + p_usd > coalesce(p_day, 0) then return jsonb_build_object('ok', 'day', 'day', d); end if;
  insert into public.ai_spend (on_day, usd, calls) values (d, p_usd, 1)
    on conflict (on_day) do update set usd = public.ai_spend.usd + excluded.usd, calls = public.ai_spend.calls + 1;
  return jsonb_build_object('ok', 'yes', 'day', d);
end $$;

-- Swaps the amount set aside for what the message really cost.
create or replace function public.ai_settle(p_on date, p_usd numeric)
returns void language sql security definer set search_path = '' as $$
  update public.ai_spend set usd = greatest(0, usd + p_usd) where on_day = p_on;
$$;

revoke all on function public.ai_reserve(numeric, numeric, numeric), public.ai_settle(date, numeric) from public, anon, authenticated;
grant execute on function public.ai_reserve(numeric, numeric, numeric), public.ai_settle(date, numeric) to service_role;
