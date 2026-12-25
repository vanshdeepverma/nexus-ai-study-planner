begin;
create table public.profile_photos (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  jpeg text not null check (octet_length(jpeg) between 4 and 131072 and jpeg like '/9j/%')
);
alter table public.profile_photos enable row level security;
revoke all on public.profile_photos from public, anon, authenticated;
grant select, insert, update, delete on public.profile_photos to authenticated;
create policy own_photo on public.profile_photos for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
commit;
