#!/usr/bin/env bash
# Blocks the demo sign-ins on a live server. Their passwords were shown on the sign-in page, so anyone may know them.
#
#   ./block-demo-accounts.sh            lists the accounts it would block; changes nothing
#   ./block-demo-accounts.sh --apply    backs up the database, then blocks them
#   ./block-demo-accounts.sh --undo     lets them sign in again (same list)
#
# A demo account is a login whose email ends in .test (admin@greenfield.test, admin@orchid.demo.schoolerp.test...):
# real people never have such an address. Super admins are never touched, whatever their email, so this cannot lock
# you out. Blocking signs the account out at once (every request checks it) and ends its saved sign-ins.
# Nothing is deleted: the demo schools, their students and records stay, and --undo reverses it.

source "$(dirname "$0")/scripts/lib.sh"
load_env
need_docker

MODE="${1:-}"
case "$MODE" in
  "" | --apply | --undo) ;;
  *) die "Unknown option $MODE. Use no option (list only), --apply or --undo." ;;
esac

psql_() { compose exec -T schoolerp-db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tA -F ' | ' -c "$1"; }

DEMO="email ILIKE '%.test' AND is_super_admin = false AND deleted_at IS NULL"
WANT=$([ "$MODE" = --undo ] && echo false || echo true)

log "Demo accounts in $POSTGRES_DB (email ending in .test, super admins left out)"
list="$(psql_ "SELECT email, name, CASE WHEN active THEN 'can sign in' ELSE 'blocked' END FROM users WHERE $DEMO ORDER BY email")"
if [ -z "$list" ]; then
  ok "None found. Nothing to do."
  exit 0
fi
printf '%s\n' "$list"
todo="$(psql_ "SELECT count(*) FROM users WHERE $DEMO AND active = $WANT")"

admins="$(psql_ "SELECT email FROM users WHERE is_super_admin AND email ILIKE '%.test' AND deleted_at IS NULL")"
if [ -n "$admins" ]; then
  warn "Not touched, super admin with a .test email: $admins"
  warn "If it still has the public demo password, change it from Settings after signing in."
fi

if [ -z "$MODE" ]; then
  log "$todo of them can sign in now. Nothing changed."
  echo "To block them: ./block-demo-accounts.sh --apply"
  exit 0
fi
if [ "$todo" = 0 ]; then
  ok "All of them are already $([ "$MODE" = --undo ] && echo 'able to sign in' || echo blocked). Nothing to do."
  exit 0
fi

if [ "$MODE" = --apply ]; then
  log "Backing up first"
  "$DEPLOY_DIR/backup.sh"
  log "Blocking $todo demo accounts"
  psql_ "BEGIN;
    UPDATE refresh_tokens SET revoked_at = now() WHERE revoked_at IS NULL AND user_id IN (SELECT id FROM users WHERE $DEMO);
    UPDATE users SET active = false, updated_at = now() WHERE $DEMO AND active = true;
    COMMIT;" >/dev/null
  ok "Blocked. They cannot sign in, and anyone signed in with them is signed out."
  echo "To undo: ./block-demo-accounts.sh --undo"
else
  log "Letting $todo demo accounts sign in again"
  psql_ "UPDATE users SET active = true, updated_at = now() WHERE $DEMO AND active = false" >/dev/null
  ok "Done. Their passwords are still the public demo ones."
fi

log "Now"
psql_ "SELECT email, CASE WHEN active THEN 'can sign in' ELSE 'blocked' END FROM users WHERE $DEMO ORDER BY email"
