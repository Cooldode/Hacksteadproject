#!/usr/bin/env bash
# Runs the Supabase migration and RLS tests against a throwaway local Postgres 16.
# Usage: bash scripts/test-sql.sh   (needs Postgres 16 server binaries)
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
RUN_AS=""
if [ "$(id -u)" = "0" ]; then RUN_AS="runuser -u postgres --"; fi
DIR=$(mktemp -d)
chmod 777 "$DIR"
$RUN_AS "$PGBIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN_AS "$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
cleanup() { $RUN_AS "$PGBIN/pg_ctl" -D "$DIR/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
PSQL=(psql -h "$DIR" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f supabase/tests/harness.sql
"${PSQL[@]}" -f supabase/migrations/20261211000000_init.sql
"${PSQL[@]}" -f supabase/tests/rls_test.sql
