-- Read-only, no student data. Each column should be true after migration 005.
select
 (select count(*)=4 from information_schema.columns where table_schema='public' and table_name='documents' and column_name in ('status','bytes','original_ext','content_hash')) as upload_fields,
 exists(select 1 from storage.buckets where id='learning-originals' and public is false and file_size_limit=4194304) as private_bucket,
 exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='own_learning_originals') as file_policy,
 (select count(*)=7 and bool_and(relrowsecurity) from pg_class where relnamespace='public'::regnamespace and relname in ('study_records','profiles','documents','turns','tasks','attempts','chunks')) as protected_records,
 exists(select 1 from pg_constraint where conrelid='public.study_records'::regclass and conname='study_records_kind_check' and pg_get_constraintdef(oid) like '%assessment%' and pg_get_constraintdef(oid) like '%syllabus%') as record_types,
 exists(select 1 from pg_proc where oid=to_regprocedure('public.delete_tutor_thread(uuid)') and not prosecdef and not has_function_privilege('anon',oid,'EXECUTE') and has_function_privilege('authenticated',oid,'EXECUTE')) as thread_permissions,
 exists(select 1 from pg_indexes where schemaname='public' and indexname='documents_owner_digest' and indexdef like 'CREATE UNIQUE INDEX%') as owner_digest;
