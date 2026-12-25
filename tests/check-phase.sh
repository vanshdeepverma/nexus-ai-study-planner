#!/bin/bash
# Always create a fresh private cluster. Never use the app's database URL.
set -eu
phase="${1:?phase}"
shift
root=$(mktemp -d "${TMPDIR:-/tmp}/nx.XXXXXXXX")
echo "Phase $phase evidence in $root"
initdb -D "$root/data" -U postgres --no-sync -A trust >"$root/init.log"
pg_ctl -D "$root/data" -l "$root/server.log" -o "-c listen_addresses='' -k $root -p 55489" -w start
trap 'pg_ctl -D "$root/data" -m fast -w stop' EXIT
psql -X -h "$root" -p 55489 -U postgres -v ON_ERROR_STOP=1 -f tests/postgres.sql >"$root/rls.log"
echo "PASS migrations and ownership tests"
npm run check
npm test
npm run e2e -- --workers=4 --fully-parallel --reporter=dot --project=desktop tests/e2e/isolation.spec.ts "$@"
