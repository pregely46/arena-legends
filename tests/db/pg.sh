#!/usr/bin/env bash
# PostgreSQL local desechable con las migraciones aplicadas (simula Supabase). Uso: bash tests/db/pg.sh start|stop   → puerto 54330, socket en /tmp/arena-pg-e2e
set -eu
cd "$(dirname "$0")/../.."
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=/tmp/arena-pg-e2e; PORT=54330
case "${1:-}" in
  start)
    rm -rf /tmp/arena-pg-e2e; mkdir -p $D; chown postgres $D
    runuser -u postgres -- $PGBIN/initdb -D $D/data -A trust >/dev/null
    runuser -u postgres -- $PGBIN/pg_ctl -D $D/data -o "-p $PORT -k $D -c listen_addresses=''" -l $D/log -w start >/dev/null
    P="psql -h $D -p $PORT -U postgres -v ON_ERROR_STOP=1 -q -X"
    $P -c "create database arena" postgres; P="$P -d arena"
    $P -f tests/db/setup.sql
    for f in supabase/migrations/*.sql; do $P -f "$f" >/dev/null 2>&1; done
    echo "$D $PORT" ;;
  stop) runuser -u postgres -- $PGBIN/pg_ctl -D $D/data -m immediate stop >/dev/null 2>&1 || true ;;
esac
