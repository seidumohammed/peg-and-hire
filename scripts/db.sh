#!/usr/bin/env bash
# Private PostgreSQL for this project, on port 5442. Usage: scripts/db.sh start|stop
set -euo pipefail
BIN="${PG_BIN:-/c/Program Files/PostgreSQL/16/bin}"
HOME_DIR="$HOME/.peg-and-hire"
DATA="$HOME_DIR/pg16"
HERE="$(cd "$(dirname "$0")/.." && pwd)"

start() {
  if [ ! -d "$DATA" ]; then
    mkdir -p "$HOME_DIR"
    local owner app admin
    owner=$(openssl rand -hex 16); app=$(openssl rand -hex 16); admin=$(openssl rand -hex 16)
    printf '%s' "$admin" > "$HOME_DIR/admin.pw"
    "$BIN/initdb" -D "$DATA" -U postgres -E UTF8 --locale=C -A scram-sha-256 --pwfile="$HOME_DIR/admin.pw" > /dev/null
    printf "port = 5442\nlisten_addresses = '127.0.0.1'\nshared_buffers = 32MB\nmax_connections = 40\n" >> "$DATA/postgresql.conf"
    printf 'peg.owner-password=%s\npeg.app-password=%s\n' "$owner" "$app" > "$HOME_DIR/local.properties"
    "$BIN/pg_ctl" -D "$DATA" -l "$HOME_DIR/pg.log" -w start > /dev/null
    PGPASSWORD="$admin" "$BIN/psql" -q -h 127.0.0.1 -p 5442 -U postgres -v ON_ERROR_STOP=1 \
      -v owner_password="$owner" -v app_password="$app" -f "$HERE/server/db/init.sql"
    echo "Database created on port 5442"
  elif "$BIN/pg_ctl" -D "$DATA" status > /dev/null; then
    echo "Database is already running"
  else
    "$BIN/pg_ctl" -D "$DATA" -l "$HOME_DIR/pg.log" -w start > /dev/null
    echo "Database started on port 5442"
  fi
}

case "${1:-}" in
  start) start ;;
  stop) "$BIN/pg_ctl" -D "$DATA" -m fast stop ;;
  *) echo "Usage: scripts/db.sh start|stop"; exit 1 ;;
esac
