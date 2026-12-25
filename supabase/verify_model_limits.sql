select not has_schema_privilege('authenticated','nexus_limits','usage') as private_schema,
       not has_table_privilege('authenticated','nexus_limits.calls','select') as private_table,
       not has_function_privilege('anon','public.reserve_model_call(text)','execute') as no_anon,
       has_function_privilege('authenticated','public.reserve_model_call(text)','execute') as authenticated_only,
       (select relrowsecurity from pg_class where oid='nexus_limits.calls'::regclass) as rls;
