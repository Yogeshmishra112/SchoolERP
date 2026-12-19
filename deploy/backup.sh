#!/usr/bin/env bash
# Backs up the database into deploy/backups/schoolerp-<date>.dump (pg_dump custom format) with a .sha256 beside it.
# Keeps the newest BACKUP_KEEP (14). setup.sh runs it daily at 01:30 from cron; deploy.sh runs it before every update.
# Copy deploy/backups off this server every day (rclone, rsync): a backup on the same disk is lost with it.

source "$(dirname "$0")/scripts/lib.sh"
load_env

mkdir -p backups
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
out="backups/schoolerp-$stamp.dump"

log "Backing up $POSTGRES_DB to deploy/$out"
compose exec -T schoolerp-db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --compress=6 > "$out.part"
[ -s "$out.part" ] || { rm -f "$out.part"; die "The backup is empty: pg_dump failed."; }
mv "$out.part" "$out"
( cd backups && sha256sum "$(basename "$out")" > "$(basename "$out").sha256" )
ok "Backup written: deploy/$out ($(du -h "$out" | cut -f1))"

keep="${BACKUP_KEEP:-14}"
ls -1t backups/schoolerp-*.dump 2>/dev/null | tail -n +"$((keep + 1))" | while read -r old; do rm -f "$old" "$old.sha256"; done
