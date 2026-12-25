-- Additive upgrade. Keep old study records, profiles and storage paths.
begin;
alter table public.study_records drop constraint if exists study_records_kind_check;
alter table public.study_records add constraint study_records_kind_check check
 (kind in ('plan','recall','exam','code','material','academic','session','card','chat',
           'resource','syllabus','assessment','submission','revision','coach'));
alter table public.study_records add column if not exists updated_at timestamptz;
create or replace function public.touch_study_record() returns trigger
language plpgsql set search_path='' as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function public.touch_study_record() from public,anon,authenticated;
drop trigger if exists study_touch on public.study_records;
create trigger study_touch before insert or update on public.study_records
 for each row execute function public.touch_study_record();

alter table public.documents
 add column if not exists content_hash text check(content_hash ~ '^[a-f0-9]{64}$'),
 add column if not exists bytes integer check(bytes between 1 and 10485760),
 add column if not exists status text not null default 'ready' check(status in ('processing','failed','ready')),
 add column if not exists original_ext text check(original_ext ~ '^[a-z0-9]{1,10}$');
create unique index if not exists documents_owner_digest on public.documents(owner_id,content_hash) where content_hash is not null;
create index if not exists documents_owner_date on public.documents(owner_id,created_at desc);
create index if not exists records_owner_date on public.study_records(owner_id,created_at desc);
-- Non-PDF originals are served as downloads only. Older PDFs remain in notes.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 select 'learning-originals','learning-originals',false,4194304,array['application/octet-stream']
 where not exists(select 1 from storage.buckets where id='learning-originals');
do $$ begin
 if exists(select 1 from storage.buckets where id='learning-originals' and public is distinct from false)
 then raise exception 'Private storage required'; end if;
end $$;
drop policy if exists own_learning_originals on storage.objects;
create policy own_learning_originals on storage.objects for all to authenticated
 using (bucket_id='learning-originals' and split_part(name,'/',1)=(select auth.uid())::text)
 with check (bucket_id='learning-originals' and split_part(name,'/',1)=(select auth.uid())::text);
-- Delete one owned thread and its settings in one transaction. Saved resources survive.
create or replace function public.delete_tutor_thread(target uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
 delete from public.turns where owner_id=auth.uid() and thread=target;
 delete from public.study_records where owner_id=auth.uid() and kind='chat' and label=target::text;
end $$;
revoke all on function public.delete_tutor_thread(uuid) from public,anon;
grant execute on function public.delete_tutor_thread(uuid) to authenticated;
-- Cleanup of generated metadata is bound to the document owner.
create or replace function public.clear_document_material() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 delete from public.study_records where owner_id=old.owner_id and kind='material'
   and label in (old.id::text, 'source:'||old.id::text);
 return old;
end $$;
revoke execute on function public.clear_document_material() from public,anon,authenticated;
drop trigger if exists document_cleanup on public.documents;
create trigger document_cleanup after delete on public.documents for each row execute function public.clear_document_material();
commit;
