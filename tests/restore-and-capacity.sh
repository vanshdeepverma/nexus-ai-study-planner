#!/bin/bash
# Private Postgres cluster. No live Supabase reads, writes or credentials.
set -euo pipefail
unset PGDATABASE PGHOST PGPORT PGUSER PGSERVICE PGPASSWORD PGOPTIONS
root=$(mktemp -d "${TMPDIR:-/tmp}/nexus-ci.XXXXXXXX")
export PGHOST="$root" PGPORT=55490 PGUSER=postgres PGDATABASE=postgres
initdb -D "$root/db" -U postgres --no-sync -A trust >"$root/init.log"
pg_ctl -D "$root/db" -l "$root/server.log" -o "-c listen_addresses='' -k $root -p $PGPORT" -w start
trap 'pg_ctl -D "$root/db" -m fast -w stop' EXIT
psql -X -v ON_ERROR_STOP=1 -f tests/postgres.sql >"$root/test.log"
# Optional test of the real HTTP tutor and private database with 60 test identities.
# Cloudflare calls require explicit opt-in. No model traffic in default or rehearsal mode.
if [[ ${1:-} == tutor || ${1:-} == tutor-live ]]; then
  if [[ $1 == tutor-live ]]; then
    NEXUS_COHORT="$root" node --env-file-if-exists=apps/api/.env --import tsx tests/tutor-cohort.ts live
  else
    NEXUS_COHORT="$root" node --import tsx tests/tutor-cohort.ts rehearsal
  fi
  exit
fi
pg_dump -Fc -f "$root/backup.dump"
createdb drill
pg_restore -e --single-transaction -d drill "$root/backup.dump"
psql -X -v ON_ERROR_STOP=1 -d drill <<'SQL'
set role authenticated;
set test.uid='11111111-1111-4111-8111-111111111111';
do $$ begin
  assert (select count(*)=1 from public.tasks where title='Private task');
  assert (select count(*)=1 from public.profiles where name='First learner');
  assert (select count(*)=1 from public.match_notes(auth.uid(),array_fill(1,array[768])::vector));
  assert exists(select from public.study_records where kind='syllabus');
  assert exists(select from storage.objects where bucket_id='learning-originals');
end $$;
set test.uid='22222222-2222-4222-8222-222222222222';
do $$ begin
  assert not exists(select from public.tasks);
  assert not exists(select from public.chunks);
  assert not exists(select from storage.objects);
  assert (select count(*)=1 from public.profiles where name='Second learner');
end $$;
reset role;
insert into auth.users select md5(i::text)::uuid from generate_series(0,59) as i;
SQL
echo "PASS isolated restore including vectors and row security"
cat >"$root/load.sql" <<'SQL'
begin;
set local role authenticated;
select set_config('test.uid',md5(:client_id::text)::uuid::text,true);
insert into public.profiles(name,course,university,semester,subjects,goals)
 values ('Learner '||:client_id,'Physics','Local test','1',array['Optics'],'');
insert into public.tasks(title,subject,due) values ('Task '||:client_id,'Physics',current_date);
update public.tasks set completed_at=now();
insert into public.documents(id,name) values(auth.uid(),'Mechanics');
insert into public.chunks(document_id,page,body,embedding)
 values(auth.uid(),1,'Lab '||:client_id,array_fill(1,array[768])::vector);
insert into public.turns(thread,subject,mode,question,answer)
 values(auth.uid(),'Physics','Direct answer','Which lab?','Lab '||:client_id);
select public.reserve_model_call('text');
select public.reserve_model_call('embedding');
select public.reserve_hosted_tutor(auth.uid());
commit;
SQL
pgbench -n -c 60 -j 4 -t 1 -f "$root/load.sql" drill
psql -X -d drill -v ON_ERROR_STOP=1 <<'SQL'
do $$ begin
  assert (select count(*)=60 from public.profiles where name like 'Learner %');
  assert (select count(*)=60 from public.tasks where title like 'Task %' and completed_at is not null);
  assert (select count(distinct learner)=60 from nexus_limits.tutor_calls);
  assert (select count(*)=15 from nexus_limits.calls where kind='text');
  assert (select count(*)=60 from nexus_limits.calls where kind='embedding');
end $$;
SQL
psql -X -d drill -v ON_ERROR_STOP=1 <<'SQL'
set role authenticated;
do $$ begin
 for i in 0..59 loop
   perform set_config('test.uid',md5(i::text)::uuid::text,true);
   assert (select count(*)=1 and min(answer)='Lab '||i from public.turns);
   assert (select count(*)=1 and min(body)='Lab '||i from public.chunks);
   assert (select count(*)=1 and min(name)='Learner '||i from public.profiles);
   assert (select count(*)=1 and min(title)='Task '||i from public.tasks);
 end loop;
end $$;
SQL
echo "PASS 60 isolated profiles, documents, saved tutor answers and tasks"
echo "PASS 60 simultaneous hosted tutor reservations, plus 15 legacy text and 60 embedding reservations"
