#!/usr/bin/env bash
# docs/security-3 SQL tests on a DISPOSABLE local Postgres (port 55443, unix socket only). Never touches production.
# From the repo root:   PG_RUN_USER=postgres bash docs/security-3/run-test.sh
set -u
D=/tmp/sec3pg; S=/tmp/sec3sock; PORT=55443; U=${PG_RUN_USER:-postgres}
R="setpriv --reuid=$U --regid=$(id -gn "$U") --clear-groups"
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
P="psql -h $S -p $PORT -U postgres -q -X"
$R "$BIN/pg_ctl" -D $D stop >/dev/null 2>&1; rm -rf $D $S; mkdir -p $D $S; chown "$U" $D $S
$R "$BIN/initdb" -U postgres -D $D >/dev/null 2>&1 && $R "$BIN/pg_ctl" -D $D -o "-p $PORT -k $S -c listen_addresses=''" -l $S/log start >/dev/null && sleep 2
$P -v ON_ERROR_STOP=1 -f docs/security-3/fixture.sql >/dev/null 2>&1 || echo "FAIL|fixture"
$P -At -f docs/security-3/test.sql 2>&1 | grep -E '^(PASS|FAIL)\||[0-9]+ PASS|ERROR'
$R "$BIN/pg_ctl" -D $D stop >/dev/null 2>&1; rm -rf $D $S
