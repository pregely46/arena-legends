#!/usr/bin/env bash
# Prueba de las migraciones SQL + políticas RLS contra un PostgreSQL local (NO es Supabase real: simula roles y auth.uid()).
#   bash tests/db/run.sh        → exit 0 si todas las comprobaciones pasan
set -u
cd "$(dirname "$0")/../.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=/tmp/arena-pg-test; PORT=54329
rm -rf $D; mkdir -p $D; chown postgres $D
runuser -u postgres -- $PGBIN/initdb -D $D/data -A trust >/dev/null || exit 2
runuser -u postgres -- $PGBIN/pg_ctl -D $D/data -o "-p $PORT -k $D -c listen_addresses=''" -l $D/log -w start >/dev/null || exit 2
trap 'runuser -u postgres -- $PGBIN/pg_ctl -D $D/data -m immediate stop >/dev/null 2>&1' EXIT
PSQL="psql -h $D -p $PORT -U postgres -v ON_ERROR_STOP=1 -q -X"
$PSQL -c "create database arena" postgres || exit 2
PSQL="$PSQL -d arena"
$PSQL -f tests/db/setup.sql || exit 2
for f in supabase/migrations/*.sql; do echo "migración: $f"; $PSQL -f "$f" || { echo "FALLÓ $f"; exit 1; }; done
# idempotencia de las tablas (volver a correr 1 no debe romper) — las políticas de la 2 no son re-ejecutables y no se repiten
$PSQL -f supabase/migrations/20260101000001_core.sql || { echo "FALLÓ la repetición de la migración 1"; exit 1; }
PSQL="psql -h $D -p $PORT -U postgres -d arena -X -q -t -A"
$PSQL -f tests/db/policies.sql 2>&1 | tee $D/out.txt
FAIL=$(grep -c '^FALLA' $D/out.txt); OK=$(grep -c '^OK' $D/out.txt)
echo "---- $OK correctas · $FAIL con fallas"
[ "$FAIL" = 0 ] && [ "$OK" -gt 0 ]
