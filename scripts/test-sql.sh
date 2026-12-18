#!/usr/bin/env bash
# Runs every Supabase migration plus the Row Level Security tests against a
# throwaway local Postgres (15+). No Supabase account or Docker needed.
#
#   npm run test:sql
#
# Finds Postgres automatically (Linux packages, Homebrew, Postgres.app).
# Or point it at the server binaries: PGBIN=/path/to/postgres/bin npm run test:sql
set -euo pipefail
cd "$(dirname "$0")/.."

find_pgbin() {
  if [ -n "${PGBIN:-}" ] && [ -x "$PGBIN/initdb" ]; then echo "$PGBIN"; return; fi
  if command -v initdb >/dev/null 2>&1; then dirname "$(command -v initdb)"; return; fi
  if command -v pg_config >/dev/null 2>&1 && [ -x "$(pg_config --bindir)/initdb" ]; then pg_config --bindir; return; fi
  for d in $(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V -r) \
           /opt/homebrew/opt/postgresql@17/bin /opt/homebrew/opt/postgresql@16/bin /opt/homebrew/opt/postgresql@15/bin \
           /usr/local/opt/postgresql@17/bin /usr/local/opt/postgresql@16/bin /usr/local/opt/postgresql@15/bin \
           /Applications/Postgres.app/Contents/Versions/latest/bin; do
    if [ -x "$d/initdb" ]; then echo "$d"; return; fi
  done
}

PGBIN="$(find_pgbin || true)"
if [ -z "$PGBIN" ]; then
  echo "Postgres server tools (initdb) not found."
  echo "  macOS:  brew install postgresql@16"
  echo "  Ubuntu: sudo apt-get install postgresql"
  echo "  Or set PGBIN=/path/to/postgres/bin"
  exit 1
fi

# initdb refuses to run as root, so use the postgres user when we are root (e.g. in some containers).
RUN_AS=""
if [ "$(id -u)" = "0" ]; then RUN_AS="runuser -u postgres --"; fi

DIR=$(mktemp -d)
chmod 777 "$DIR"
$RUN_AS "$PGBIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUN_AS "$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses='' -p 54329" -l "$DIR/log" -w start >/dev/null
cleanup() { $RUN_AS "$PGBIN/pg_ctl" -D "$DIR/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT

PSQL=("$PGBIN/psql" -h "$DIR" -p 54329 -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f supabase/tests/harness.sql
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f supabase/tests/rls_test.sql
