-- Isolated from the legacy Gemini limits. No service key, prompt or answer here.
begin;
set local lock_timeout = '5s';
create table if not exists nexus_limits.tutor_calls (
  learner uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  at_time timestamptz not null,
  primary key (learner, request_id)
);
alter table nexus_limits.tutor_calls enable row level security;
revoke all on nexus_limits.tutor_calls from public, anon, authenticated;
create index if not exists tutor_calls_time on nexus_limits.tutor_calls(at_time);

-- Zero admits one attempt, -1 means duplicate, positive numbers are seconds to wait.
create or replace function public.reserve_hosted_tutor(request_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  stamp timestamptz;
  midnight timestamptz;
  own_count integer;
  total integer;
  oldest timestamptz;
  own_oldest timestamptz;
begin
  if who is null or $1 is null then
    raise exception 'Invalid reservation' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(618210, 701);
  stamp := clock_timestamp();
  midnight := date_trunc('day', stamp, 'UTC');
  delete from nexus_limits.tutor_calls where at_time < least(midnight, stamp - interval '60 seconds');
  if exists(select 1 from nexus_limits.tutor_calls c where c.learner = who and c.request_id = $1) then
    return -1;
  end if;
  -- The provider enforces the shared token budget. Limit individual bursts as well.
  if (select count(*) from nexus_limits.tutor_calls where learner=who and at_time >= midnight) >= 10 then
    return greatest(1,ceil(extract(epoch from (midnight + interval '24 hours' - stamp)))::integer);
  end if;
  select count(*), min(at_time), count(*) filter(where learner=who), min(at_time) filter(where learner=who)
    into total, oldest, own_count, own_oldest
    from nexus_limits.tutor_calls where at_time > stamp - interval '60 seconds';
  if own_count >= 3 then
    oldest := own_oldest;
  elsif total < 90 then
    insert into nexus_limits.tutor_calls values(who,$1,stamp);
    return 0;
  end if;
  return greatest(1,ceil(extract(epoch from (oldest + interval '60 seconds' - stamp)))::integer);
end $$;
revoke all on function public.reserve_hosted_tutor(uuid) from public, anon;
grant execute on function public.reserve_hosted_tutor(uuid) to authenticated;
commit;
