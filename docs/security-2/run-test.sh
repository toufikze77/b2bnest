#!/usr/bin/env bash
# docs/security-2 SQL tests on a DISPOSABLE local Postgres (port 55441, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/security-2/run-test.sh
# Base: the support-ticketing test set-up (docs/support-ticketing-2026-10-15/test.sql, up to its proposal) and that
# proposal, which created the storage policies exactly as production has them; then fixture.sql.
set -u
D=/tmp/sec2pg; S=/tmp/sec2sock; PORT=55441; U=${PG_RUN_USER:-postgres}
R="setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
P="psql -h $S -p $PORT -U postgres -q -X"
$R "$BIN/pg_ctl" -D $D stop >/dev/null 2>&1; rm -rf $D $S; mkdir -p $D $S; chown "$U" $D $S
$R "$BIN/initdb" -U postgres -D $D >/dev/null 2>&1 && $R "$BIN/pg_ctl" -D $D -o "-p $PORT -k $S -c listen_addresses=''" -l $S/log start >/dev/null && sleep 2
SETUP=$(mktemp)
sed -n '1,/^\\i docs\/support-ticketing-2026-10-15\/proposal.sql/p' docs/support-ticketing-2026-10-15/test.sql > "$SETUP"
$P -v ON_ERROR_STOP=1 -f "$SETUP" >/dev/null 2>&1 || echo "FAIL|support set-up"
$P -v ON_ERROR_STOP=1 -f docs/security-2/fixture.sql >/dev/null 2>&1 || echo "FAIL|fixture"
$P -At -f docs/security-2/test.sql 2>/dev/null | grep -E '^(PASS|FAIL)\||[0-9]+ PASS'
rm -f "$SETUP"
$R "$BIN/pg_ctl" -D $D stop >/dev/null 2>&1; rm -rf $D $S
