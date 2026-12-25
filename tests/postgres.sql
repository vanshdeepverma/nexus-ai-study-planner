-- Only for an empty, disposable PostgreSQL cluster.
create role authenticated;
create role anon;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
create schema storage;
create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;
grant select,insert on storage.objects to authenticated;
\ir ../supabase/migrations/001_learning.sql
insert into auth.users values('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
set role authenticated;
set test.uid='11111111-1111-4111-8111-111111111111';
insert into storage.objects values('notes',auth.uid()||'/book.pdf');
insert into documents(id,name) values(auth.uid(),'book');
insert into chunks(document_id,page,body,embedding) values(auth.uid(),2,'test',array_fill(1,array[768])::vector);
do $$ begin assert (select count(*)=1 from match_notes(auth.uid(),array_fill(1,array[768])::vector));end $$;
set test.uid='22222222-2222-4222-8222-222222222222';
do $$ begin
assert (select count(*)=0 from documents);
assert (select count(*)=0 from storage.objects);
assert (select count(*)=0 from match_notes('11111111-1111-4111-8111-111111111111',array_fill(1,array[768])::vector));
begin insert into tasks(owner_id,title,subject,due) values('11111111-1111-4111-8111-111111111111','other','test',now());raise exception 'spoofed owner';exception when insufficient_privilege then null;end;
end $$;
reset role;
\ir ../supabase/migrations/002_study.sql
\ir ../supabase/migrations/003_circles.sql
set role authenticated;
insert into study_records(kind,label,payload) values('recall','test','{}');
insert into study_circles(room,nickname,points) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Two',7);
set test.uid='11111111-1111-4111-8111-111111111111';
do $$ begin
assert not exists(select from public.study_records);
assert not exists(select from public.my_study_circle());
end $$;
insert into study_circles(room,nickname,points) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','One',9);
do $$ begin
assert (select count(*)=1 from study_circles);
assert (select count(*)=2 from public.my_study_circle());
assert (select max(points)=9 from public.my_study_circle());
end $$;

-- Check every private table with actual owner data before switching identities.
reset role;
set role authenticated;
set test.uid='11111111-1111-4111-8111-111111111111';
insert into profiles(name,course,university,semester,subjects,goals)
values ('First learner','Course','University','1',array['Java'],'Practice');
insert into tasks(title,subject,due) values ('Private task','Java',current_date);
insert into attempts(subject,difficulty,score,review) values ('Java','Easy',4,'{}');
insert into turns(thread,subject,mode,question,answer) values (gen_random_uuid(),'Java','Tutor','Question','Answer');
insert into study_records(kind,label,payload) values ('plan','Java','{}');
do $$
declare t text; visible integer;
begin
  foreach t in array array['profiles','tasks','attempts','turns','documents','chunks','study_records','study_circles'] loop
    perform set_config('test.uid','11111111-1111-4111-8111-111111111111',true);
    execute format('select count(*) from public.%I where owner_id=auth.uid()',t) into visible;
    assert visible>0, t || ' fixture missing';
    perform set_config('test.uid','22222222-2222-4222-8222-222222222222',true);
    execute format('select count(*) from public.%I where owner_id<>auth.uid()',t) into visible;
    assert visible=0, t || ' exposes another account';
    execute format('update public.%I set owner_id=auth.uid() where owner_id<>auth.uid()',t);
    get diagnostics visible = row_count;
    assert visible=0, t || ' allowed cross-account modification';
  end loop;
end $$;
set test.uid='22222222-2222-4222-8222-222222222222';
insert into profiles(name,course,university,semester,subjects,goals)
values ('Second learner','Second course','School','2',array['Music'],'Study');
do $$ begin
 assert (select count(*)=1 and min(name)='Second learner' from profiles);
 assert not exists(select from storage.objects);
 assert not has_table_privilege('authenticated','auth.users','select');
end $$;
reset role;
\ir ../supabase/migrations/004_profile_photos.sql
set role authenticated;
set test.uid='11111111-1111-4111-8111-111111111111';
insert into profile_photos values(auth.uid(),'/9j/test');
set test.uid='22222222-2222-4222-8222-222222222222';
do $$ begin
assert not exists(select from profile_photos);
delete from profile_photos;
assert not found;
update profile_photos set jpeg='/9j/other';
assert not found;
begin insert into profile_photos values('11111111-1111-4111-8111-111111111111','/9j/other');raise exception 'spoofed owner';exception when insufficient_privilege then null;end;
end $$;
reset role;
\ir ../supabase/migrations/005_learning_workspace.sql
set role authenticated;
set test.uid='11111111-1111-4111-8111-111111111111';
insert into study_records(kind,label,payload)
 select k,auth.uid()::text,'{}'::jsonb from unnest(array['academic','session','card','chat','resource','syllabus','assessment','submission','revision','coach']) k;
insert into storage.objects values ('learning-originals',auth.uid()||'/source.docx');
update documents set content_hash=repeat('a',64),bytes=512;
insert into turns(thread,subject,mode,question,answer) values(auth.uid(),'General','Direct answer','Q','A');
do $$begin
 assert exists(select from profiles where goals='Practice');
 assert exists(select from documents where status='ready');
 assert exists(select from study_records where kind='session' and updated_at is not null);
 begin insert into documents(id,name,content_hash) values(gen_random_uuid(),'copy',repeat('a',64));raise exception 'duplicate'; exception when unique_violation then null;end;
end$$;
set test.uid='22222222-2222-4222-8222-222222222222';
insert into documents(id,name,content_hash) values(auth.uid(),'other',repeat('a',64));
select public.delete_tutor_thread('11111111-1111-4111-8111-111111111111');
do $$begin
 assert not exists(select from study_records where kind='syllabus');
 assert not exists(select from storage.objects);
 assert not has_function_privilege('anon','public.delete_tutor_thread(uuid)','execute');
 begin insert into storage.objects values('learning-originals','11111111-1111-4111-8111-111111111111/other');raise exception 'spurious path';exception when insufficient_privilege then null;end;
 begin insert into study_records(owner_id,kind,label,payload) values('11111111-1111-4111-8111-111111111111','syllabus','other','{}');raise exception 'spoofed owner';exception when insufficient_privilege then null;end;
 update study_records set payload='{}' where kind='chat';assert not found;
 delete from study_records where kind='session';assert not found;
end $$;
set test.uid='11111111-1111-4111-8111-111111111111';
do $$begin
 assert exists(select from turns where thread=auth.uid());
 assert exists(select from study_records where kind='chat');
 perform public.delete_tutor_thread(auth.uid());
 assert not exists(select from turns where thread=auth.uid());
 assert not exists(select from study_records where kind='chat');
 assert exists(select from study_records where kind='syllabus');
end $$;

reset role;
\i supabase/verify_workspace.sql
\ir ../supabase/migrations/006_model_limits.sql
\ir ../supabase/migrations/007_hosted_tutor.sql
begin;
set local role authenticated;
set local test.uid='11111111-1111-4111-8111-111111111111';
do $$ begin
  assert not has_function_privilege('anon','public.reserve_hosted_tutor(uuid)','execute');
  assert not has_schema_privilege('authenticated','nexus_limits','usage');
  assert public.reserve_hosted_tutor(auth.uid())=0;
  assert public.reserve_hosted_tutor(auth.uid())=-1;
  assert public.reserve_hosted_tutor(gen_random_uuid())=0;
  assert public.reserve_hosted_tutor(gen_random_uuid())=0;
  assert public.reserve_hosted_tutor(gen_random_uuid()) between 1 and 60;
end $$;
reset role;
insert into nexus_limits.tutor_calls select auth.uid(),gen_random_uuid(),now() from generate_series(1,7);
set local role authenticated;
do $$ begin
  -- A learner hitting the daily cap gets the time to UTC midnight.
  assert public.reserve_hosted_tutor(gen_random_uuid()) between
    greatest(1, floor(extract(epoch from date_trunc('day',now(),'UTC') + interval '24 hours' - now()))::int-3)
    and ceil(extract(epoch from date_trunc('day',now(),'UTC') + interval '24 hours' - now()))::int;
end $$;
reset role;
insert into nexus_limits.tutor_calls select auth.uid(),gen_random_uuid(),now() from generate_series(1,80);
set local role authenticated;
set local test.uid='22222222-2222-4222-8222-222222222222';
do $$ begin
  assert public.reserve_hosted_tutor(gen_random_uuid()) between 1 and 60;
end $$;
rollback;
-- Simulate the hosted auth service in this disposable cluster only.
create role supabase_auth_admin;
grant usage on schema auth to supabase_auth_admin;
grant select,delete on auth.users to supabase_auth_admin;
begin;
insert into auth.users values ('33333333-3333-4333-8333-333333333333');
set local role authenticated;
set local test.uid='33333333-3333-4333-8333-333333333333';
insert into documents(id,name) values(auth.uid(),'discard.pdf');
insert into study_records(kind,label,payload) values ('material',auth.uid()::text,'{}'),('material','source:'||auth.uid()::text,'{}'),('session','keep','{}');
delete from documents where id=auth.uid();
do $$begin
 assert not exists(select from study_records where kind='material');
 assert exists(select from study_records where kind='session');
end$$;
insert into documents(id,name) values(auth.uid(),'cascade.pdf');
insert into study_records(kind,label,payload) values('material',auth.uid()::text,'{}');
reset role;
set local role supabase_auth_admin;
do $$begin
 assert not has_table_privilege('supabase_auth_admin','public.study_records','delete');
end$$;
delete from auth.users where id='33333333-3333-4333-8333-333333333333';
reset role;
do $$begin
 assert not exists(select from public.documents where owner_id='33333333-3333-4333-8333-333333333333');
 assert not exists(select from public.study_records where owner_id='33333333-3333-4333-8333-333333333333');
 assert (select count(*)=2 from public.profiles);
end$$;
rollback;

begin;
set local role authenticated;
do $$ begin
  assert not has_schema_privilege('authenticated','nexus_limits','usage');
  assert not has_function_privilege('anon','public.reserve_model_call(text)','execute');
  begin perform public.reserve_model_call('other'); raise exception 'unexpected model'; exception when insufficient_privilege then null; end;
  for i in 1..12 loop assert public.reserve_model_call('text')=0; end loop;
  assert public.reserve_model_call('text') between 1 and 60;
  assert public.reserve_model_call('embedding')=0;
end $$;
reset role;
insert into nexus_limits.calls select 'text',clock_timestamp(),gen_random_uuid() from generate_series(1,488);
set local role authenticated;
do $$begin assert public.reserve_model_call('text')>0; end$$;
rollback;
