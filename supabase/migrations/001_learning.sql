begin;
create extension if not exists vector;
create table public.profiles(
 owner_id uuid primary key default auth.uid() references auth.users on delete cascade,
 name text not null, course text not null, university text not null, semester text not null,
 subjects text[] not null check(cardinality(subjects)>0), goals text not null,
 target int not null default 3 check(target between 1 and 50));
create table public.tasks(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null, subject text not null, due date not null, completed_at timestamptz, created_at timestamptz default now() not null);
create table public.documents(
 id uuid primary key, owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null, created_at timestamptz default now() not null, unique(owner_id,id));
create table public.chunks(
 id bigint generated always as identity primary key, owner_id uuid not null default auth.uid(),
 document_id uuid not null,page int not null,body text not null,embedding vector(768) not null,
 foreign key(owner_id,document_id) references public.documents(owner_id,id) on delete cascade);
create table public.turns(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 thread uuid not null,subject text not null,mode text not null,question text not null,answer text not null,created_at timestamptz default now() not null);
create table public.attempts(
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 subject text not null,difficulty text not null,score int not null check(score between 0 and 5),review jsonb not null,created_at timestamptz default now() not null);
do $$ declare t text; begin
foreach t in array array['profiles','tasks','documents','chunks','turns','attempts'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('create policy own_rows on public.%I for all to authenticated using (owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()))',t);
end loop;end $$;
create index on tasks(owner_id,due);
create index on turns(owner_id,thread,created_at);
create index on attempts(owner_id,created_at);
create index on chunks(owner_id,document_id);
create function public.match_notes(doc uuid, query_vec vector(768))
returns table(page int,body text) language sql stable security invoker as $$
select c.page,c.body from public.chunks c where c.owner_id=auth.uid() and c.document_id=doc order by c.embedding <=> query_vec limit 6
$$;
revoke execute on function public.match_notes from public,anon;
grant execute on function public.match_notes to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('notes','notes',false,10485760,array['application/pdf']);
create policy own_pdfs on storage.objects for all to authenticated using
(bucket_id='notes' and split_part(name,'/',1)=auth.uid()::text)
with check(bucket_id='notes' and split_part(name,'/',1)=auth.uid()::text);
commit;
