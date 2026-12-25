begin;
create table public.study_records(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 kind text not null check(kind in ('plan','recall','exam','code','material')),
 label text not null, payload jsonb not null,
 created_at timestamptz not null default now(),
 unique(owner_id,kind,label));
alter table public.study_records enable row level security;
revoke all on public.study_records from anon,authenticated;
grant select,insert,update,delete on public.study_records to authenticated;
create policy student_data on public.study_records for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
commit;
