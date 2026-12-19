#!/usr/bin/env bash
# Restores a backup. It never overwrites the live database.
#
#   ./restore.sh --drill                          restore the newest backup into a temporary database, check it, drop it
#   ./restore.sh backups/<file>.dump --into NAME  restore into a NEW database NAME, to check or switch to
#
# To switch the app to a restored database: set POSTGRES_DB=NAME in deploy/.env, then ./deploy.sh api --no-pull.
# Keep the old database until the school confirms the data.

source "$(dirname "$0")/scripts/lib.sh"
load_env

FILE=""; INTO=""; DRILL=0
while [ $# -gt 0 ]; do
  case "$1" in
    --drill) DRILL=1 ;;
    --into) shift; INTO="${1:?--into needs a database name}" ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) FILE="$1" ;;
  esac
  shift
done

psql_() { compose exec -T schoolerp-db psql -U "$POSTGRES_USER" -d "${2:-postgres}" -v ON_ERROR_STOP=1 -tAc "$1"; }

[ -n "$FILE" ] || FILE="$(ls -1t backups/schoolerp-*.dump 2>/dev/null | head -1)"
[ -n "$FILE" ] && [ -f "$FILE" ] || die "No backup file found. Run ./backup.sh first, or give the file."
if [ -f "$FILE.sha256" ]; then
  ( cd "$(dirname "$FILE")" && sha256sum -c --quiet "$(basename "$FILE").sha256" ) || die "Checksum does not match: $FILE is damaged."
  ok "Checksum OK: $FILE"
else
  warn "No .sha256 beside $FILE: cannot check it is intact."
fi

if [ "$DRILL" -eq 1 ]; then INTO="restore_drill_$(date +%s)"; fi
[ -n "$INTO" ] || die "Say where to restore: --into <new database name>, or --drill."
[[ "$INTO" =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || die "Database name must be lower-case letters, digits and _."
[ "$INTO" != "$POSTGRES_DB" ] || die "Refusing to restore over the live database ($POSTGRES_DB)."
[ -z "$(psql_ "SELECT 1 FROM pg_database WHERE datname = '$INTO'")" ] || die "Database $INTO already exists: choose a new name."

log "Restoring $FILE into $INTO"
psql_ "CREATE DATABASE \"$INTO\""
compose exec -T schoolerp-db pg_restore -U "$POSTGRES_USER" -d "$INTO" --no-owner --exit-on-error < "$FILE"

tables="$(psql_ "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'" "$INTO")"
migrations="$(psql_ "SELECT count(*) FROM schema_migrations" "$INTO")"
live_migrations="$(psql_ "SELECT count(*) FROM schema_migrations" "$POSTGRES_DB")"
schools="$(psql_ "SELECT count(*) FROM schools" "$INTO")"
students="$(psql_ "SELECT count(*) FROM students" "$INTO")"
echo "  tables: $tables   migrations: $migrations (live: $live_migrations)   schools: $schools   students: $students"
[ "$tables" -gt 0 ] && [ "$migrations" -gt 0 ] || { psql_ "DROP DATABASE \"$INTO\"" >/dev/null || true; die "The restored database looks empty."; }

if [ "$DRILL" -eq 1 ]; then
  psql_ "DROP DATABASE \"$INTO\"" >/dev/null
  ok "Drill passed: the backup restores and its data is readable. Temporary database dropped."
else
  ok "Restored into $INTO. To use it: set POSTGRES_DB=$INTO in deploy/.env, then ./deploy.sh api --no-pull"
fi
