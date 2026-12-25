begin;
set local lock_timeout = '5s';
create schema if not exists nexus_limits;
revoke all on schema nexus_limits from public, anon, authenticated;
create table if not exists nexus_limits.calls (
  kind text not null check (kind in ('text','embedding')),
  at_time timestamptz not null,
  learner uuid not null
);
alter table nexus_limits.calls enable row level security;
revoke all on nexus_limits.calls from public, anon, authenticated;
create index if not exists calls_by_time on nexus_limits.calls(kind, at_time);
create or replace function public.reserve_model_call(model_kind text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  stamp timestamptz;
  midnight timestamptz;
  pacific date;
  minute_cap integer;
  day_cap integer;
  daily integer;
  recent integer;
  personal integer;
  oldest timestamptz;
  own_oldest timestamptz;
begin
  if who is null or model_kind is null or model_kind not in ('text','embedding') then
    raise exception 'Invalid reservation' using errcode = '42501';
  end if;
  minute_cap := case when model_kind='text' then 15 else 100 end;
  day_cap := case when model_kind='text' then 500 else 1000 end;
  perform pg_advisory_xact_lock(618210, minute_cap);
  stamp := clock_timestamp();
  pacific := (stamp at time zone 'America/Los_Angeles')::date;
  midnight := pacific::timestamp at time zone 'America/Los_Angeles';
  delete from nexus_limits.calls where kind=model_kind and at_time < least(midnight, stamp - interval '60 seconds');
  select count(*) into daily from nexus_limits.calls where kind=model_kind and at_time >= midnight;
  if daily >= day_cap then
    return ceil(extract(epoch from (((pacific+1)::timestamp at time zone 'America/Los_Angeles') - stamp)))::integer;
  end if;
  select count(*), min(at_time), count(*) filter(where learner=who), min(at_time) filter(where learner=who)
    into recent, oldest, personal, own_oldest
    from nexus_limits.calls where kind=model_kind and at_time > stamp - interval '60 seconds';
  if personal >= (case when model_kind='text' then 12 else 40 end) then
    oldest := own_oldest;
  elsif recent < minute_cap then
    insert into nexus_limits.calls values(model_kind,stamp,who);
    return 0;
  end if;
  return greatest(1,ceil(extract(epoch from (oldest + interval '60 seconds' - stamp)))::integer);
end $$;
revoke all on function public.reserve_model_call(text) from public, anon;
grant execute on function public.reserve_model_call(text) to authenticated;
commit;
