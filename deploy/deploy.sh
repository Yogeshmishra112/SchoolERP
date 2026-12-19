#!/usr/bin/env bash
# Every update after setup.sh. Backs up the database, pulls the code, rebuilds, migrates, restarts, checks health.
#
#   ./deploy.sh                 update everything
#   ./deploy.sh api             only the API (migrations run first)
#   ./deploy.sh web             only the web app (also after changing APP_HOST/API_HOST/DEMO_LOGINS in .env)
#   ./deploy.sh --to v1.4.0     go to a tag or commit (a rollback); ./deploy.sh --to main returns to the latest
#
# Options: --no-pull (use the code as it is), --skip-backup, MIN_FREE_GB=4 (stop if less disk is free).
# Never removes Docker volumes: the database and the HTTPS certificates are always kept.

source "$(dirname "$0")/scripts/lib.sh"

PULL=1; BACKUP=1; TO=""; SERVICES=()
while [ $# -gt 0 ]; do
  case "$1" in
    api|web) SERVICES+=("$1") ;;
    --no-pull) PULL=0 ;;
    --skip-backup) BACKUP=0 ;;
    --to) shift; TO="${1:?--to needs a tag, branch or commit}" ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) die "Unknown option: $1 (use api, web, --to <ref>, --no-pull, --skip-backup)" ;;
  esac
  shift
done
[ "${#SERVICES[@]}" -gt 0 ] || SERVICES=(api web)
wants() { local s; for s in "${SERVICES[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
NAMES=(); for s in "${SERVICES[@]}"; do NAMES+=("schoolerp-$s"); done   # api -> schoolerp-api

need_docker
load_env
PREVIOUS="$(git -C "$REPO_DIR" rev-parse --short HEAD)"

# 1. Backup first, so a bad migration can be undone.
if [ "$BACKUP" -eq 1 ] && wants api && [ -n "$(compose ps -q schoolerp-db 2>/dev/null)" ]; then
  "$DEPLOY_DIR/backup.sh"
fi

# 2. Code
if [ -n "$TO" ]; then
  log "Switching the code to $TO"
  git -C "$REPO_DIR" fetch --tags --quiet origin || warn "Could not fetch from origin; using what is here."
  if git -C "$REPO_DIR" show-ref --verify --quiet "refs/remotes/origin/$TO"; then
    git -C "$REPO_DIR" checkout --quiet "$TO" && git -C "$REPO_DIR" pull --ff-only --quiet
  else
    git -C "$REPO_DIR" checkout --quiet --detach "$TO"
  fi
elif [ "$PULL" -eq 1 ]; then
  log "Pulling the latest code"
  git -C "$REPO_DIR" symbolic-ref -q HEAD >/dev/null || die "The code is pinned to a version (after --to). Use ./deploy.sh --to main to return to the latest."
  git -C "$REPO_DIR" pull --ff-only
fi
NOW="$(git -C "$REPO_DIR" rev-parse --short HEAD)"
ok "Code: $PREVIOUS -> $NOW"

# 3. Disk
log "Cleaning unused images and build cache (volumes are kept)"
docker image prune -f >/dev/null
docker builder prune -f --filter until=168h >/dev/null
need_disk "${MIN_FREE_GB:-4}"

# 4. Build
log "Building: ${SERVICES[*]}"
compose build "${NAMES[@]}"

# 5. Migrations, with the new API image, before the new API starts.
if wants api; then
  log "Applying database migrations"
  compose run --rm migrate
fi

# 6. Restart
log "Restarting: ${SERVICES[*]}"
compose up -d --no-deps --force-recreate "${NAMES[@]}"

failed=0
for s in "${NAMES[@]}"; do
  wait_healthy "$s" 60 || { warn "$s is not healthy. Logs: docker logs --tail=80 $s"; failed=1; }
done
[ "$failed" -ne 0 ] || proxy_up
if [ "$failed" -eq 0 ] && wants api; then check_https || { warn "The API does not answer through HTTPS."; failed=1; }; fi

if [ "$failed" -ne 0 ]; then
  warn ""
  warn "The update did not come up cleanly. To go back to the version that ran before:"
  warn "  ./deploy.sh --to $PREVIOUS --skip-backup"
  warn "If a migration must be undone too: docker compose run --rm migrate node node_modules/typeorm/cli.js -d dist/core/database/data-source.js migration:revert"
  warn "(or restore the backup taken at the start: ./restore.sh --help)"
  exit 1
fi

docker image prune -f >/dev/null
log "Done: $NOW is live. $(free_gb) GB free disk."
compose ps
