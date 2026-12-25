begin;
create table public.study_circles(
 owner_id uuid primary key default auth.uid() references auth.users on delete cascade,
 room uuid not null, nickname text not null check(length(trim(nickname)) between 1 and 32),
 points integer not null check(points>=0), unique(room,nickname));
alter table public.study_circles enable row level security;
revoke all on public.study_circles from anon,authenticated;
grant select,insert,update,delete on public.study_circles to authenticated;
create policy own_membership on public.study_circles for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create function public.my_study_circle() returns table(nickname text,points integer)
language sql stable security definer set search_path='' as $$
select c.nickname,c.points from public.study_circles c where c.room=(select m.room from public.study_circles m where m.owner_id=auth.uid()) order by c.points desc,c.nickname
$$;
revoke all on function public.my_study_circle() from public,anon;
grant execute on function public.my_study_circle() to authenticated;
commit;
