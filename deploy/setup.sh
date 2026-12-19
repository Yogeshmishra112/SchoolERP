#!/usr/bin/env bash
# First start of SchoolERP on a fresh server. One command:
#
#   ./setup.sh --demo          demo schools, demo logins and a super admin (a demo or sales server)
#   ./setup.sh --production    only the super admin; real schools are added from Super Admin > Schools
#
# It asks for the two domain names, an email for the HTTPS certificate and the super admin's email, writes deploy/.env
# with generated secrets, builds the images, creates the database tables, seeds, starts everything and prints the
# logins. To answer without prompts, set APP_HOST, API_HOST, ACME_EMAIL and SUPER_ADMIN_EMAIL in the environment.
#
# Safe to run again: an existing .env is kept, migrations apply only what is new, and nothing is seeded twice.
# Options: --skip-swap (don't add a swap file), --skip-cron (don't install the daily backup).

source "$(dirname "$0")/scripts/lib.sh"

MODE_ARG=""; SKIP_SWAP=0; SKIP_CRON=0
for arg in "$@"; do
  case "$arg" in
    --demo) MODE_ARG=demo ;;
    --production) MODE_ARG=production ;;
    --skip-swap) SKIP_SWAP=1 ;;
    --skip-cron) SKIP_CRON=1 ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) die "Unknown option: $arg (use --demo or --production)" ;;
  esac
done

# ---- 1. Checks ---------------------------------------------------------------------------------------------------------
log "Checking this server"
need_docker
command -v openssl >/dev/null || die "openssl is missing (apt install openssl)."
command -v curl >/dev/null || die "curl is missing (apt install curl)."
need_disk 6
ok "Docker $(docker version --format '{{.Server.Version}}'), $(free_gb) GB free disk"

# The web app's build needs about 3 GB of memory. Add a 2 GB swap file on a small server (needs sudo).
mem_mb="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0)"
swap_mb="$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0)"
if [ "$SKIP_SWAP" -eq 0 ] && [ "$mem_mb" -gt 0 ] && [ $((mem_mb + swap_mb)) -lt 3500 ]; then
  if [ ! -f /swapfile ] && sudo -n true 2>/dev/null; then
    log "Adding a 2 GB swap file (${mem_mb} MB memory)"
    sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  else
    warn "Only ${mem_mb} MB memory and ${swap_mb} MB swap: the web build may run out of memory. Add swap, or rerun with sudo rights."
  fi
fi

# ---- 2. deploy/.env ----------------------------------------------------------------------------------------------------
ask() { # ask VAR "Question" [default]
  local var="$1" q="$2" def="${3:-}" val="${!1:-}"
  if [ -z "$val" ] && [ -t 0 ]; then
    read -r -p "$q${def:+ [$def]}: " val
  fi
  val="${val:-$def}"
  [ -n "$val" ] || [ -t 0 ] || die "$var is not set and there is no terminal to ask. Set $var in the environment."
  [ -n "$val" ] || die "$var is required."
  printf -v "$var" '%s' "$val"
}
valid_host() { [[ "$1" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] && [[ "$1" == *.* || "$1" == *localhost ]]; }

if [ -f .env ]; then
  log "Keeping the existing deploy/.env"
  load_env
  [ -z "$MODE_ARG" ] || [ "$MODE_ARG" = "$MODE" ] || die "This server was set up as '$MODE'. Mixing demo data and real schools is not allowed; use a separate server."
else
  [ -n "$MODE_ARG" ] || die "Choose: ./setup.sh --demo or ./setup.sh --production"
  MODE="$MODE_ARG"
  log "Writing deploy/.env ($MODE)"
  ask APP_HOST "Web app address, e.g. erp.example.in"
  ask API_HOST "API address" "api.$APP_HOST"
  APP_HOST="${APP_HOST,,}"; API_HOST="${API_HOST,,}"
  valid_host "$APP_HOST" || die "Not a domain name: $APP_HOST"
  valid_host "$API_HOST" || die "Not a domain name: $API_HOST"
  [ "$APP_HOST" != "$API_HOST" ] || die "The web app and the API need two different names."
  ask ACME_EMAIL "Email for the HTTPS certificate (Let's Encrypt)"
  [ "$MODE" = demo ] && DEMO_LOGINS=schools || DEMO_LOGINS=false
  umask 077
  sed -e "s|^APP_HOST=.*|APP_HOST=$APP_HOST|" \
      -e "s|^API_HOST=.*|API_HOST=$API_HOST|" \
      -e "s|^ACME_EMAIL=.*|ACME_EMAIL=$ACME_EMAIL|" \
      -e "s|^MODE=.*|MODE=$MODE|" \
      -e "s|^DEMO_LOGINS=.*|DEMO_LOGINS=$DEMO_LOGINS|" \
      -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(gen_secret | head -c 40)|" \
      -e "s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(gen_secret)|" \
      .env.example > .env
  chmod 600 .env
  umask 022
  ok "deploy/.env written (chmod 600). Save a copy in your password manager: it holds the database password."
  load_env
fi

# DNS: both names should point at this server, or Let's Encrypt cannot issue the certificates.
case "$APP_HOST" in
  *localhost) ;;
  *)
    public_ip="$(curl -s --max-time 5 https://api.ipify.org || true)"
    for h in "$APP_HOST" "$API_HOST"; do
      resolved="$( (getent ahostsv4 "$h" 2>/dev/null || true) | awk 'NR==1 {print $1}')"
      if [ -z "$resolved" ]; then warn "$h does not resolve yet. Add a DNS A record pointing at ${public_ip:-this server}; HTTPS starts once it does."
      elif [ -n "$public_ip" ] && [ "$resolved" != "$public_ip" ]; then warn "$h points at $resolved, but this server is $public_ip."
      else ok "$h points at this server"; fi
    done
    ;;
esac

# ---- 3. Build and database ---------------------------------------------------------------------------------------------
log "Building the images (the first build takes a few minutes)"
compose build api web

log "Starting the database"
compose up -d postgres
wait_healthy postgres 40 || die "Postgres did not start. Logs: docker compose logs postgres"

log "Creating the database tables (migrations)"
compose run --rm migrate

# ---- 4. Seed -----------------------------------------------------------------------------------------------------------
FIRST_LOGIN="$DEPLOY_DIR/first-login.txt"
SUPER_PASSWORD=""
has_users="$(compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc 'SELECT count(*) FROM users' | tr -d '[:space:]')"
if [ "${has_users:-0}" != 0 ]; then
  log "The database already has users: nothing is seeded"
else
  ask SUPER_ADMIN_EMAIL "Super admin email (your platform login)" "$ACME_EMAIL"
  SUPER_PASSWORD="$(gen_password)"
  if [ "$MODE" = demo ]; then
    log "Loading the demo schools (about a minute)"
    compose run --rm --no-deps -e SEED_DEMO=true -e SEED_SUPER_ADMIN_EMAIL="$SUPER_ADMIN_EMAIL" -e SEED_SUPER_ADMIN_PASSWORD="$SUPER_PASSWORD" \
      api node dist/core/database/seeds/run-seed.js
    compose run --rm --no-deps -e SEED_DEMO=true api node dist/core/database/seeds/demo-exams.js >/dev/null
  else
    log "Creating the super admin"
    compose run --rm --no-deps -e SUPER_ADMIN_PASSWORD="$SUPER_PASSWORD" \
      api node dist/core/database/seeds/create-super-admin.js --if-missing --email "$SUPER_ADMIN_EMAIL" --name "Platform Admin"
  fi
  n="$(compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT count(*) FROM users WHERE email = '${SUPER_ADMIN_EMAIL//\'/}' AND is_super_admin" | tr -d '[:space:]')"
  [ "$n" = 1 ] || die "Seeding failed: the super admin was not created. See the messages above."
  umask 077
  printf 'SchoolERP first sign-in (%s)\nAddress:  https://%s\nEmail:    %s\nPassword: %s\n\nYou must choose a new password at first sign-in. Delete this file afterwards.\n' \
    "$(date -u +%F)" "$APP_HOST" "$SUPER_ADMIN_EMAIL" "$SUPER_PASSWORD" > "$FIRST_LOGIN"
  umask 022
fi

# ---- 5. Start ----------------------------------------------------------------------------------------------------------
log "Starting the API, the web app and HTTPS"
compose up -d
wait_healthy api 60 || die "The API did not become healthy. Logs: docker compose logs --tail=80 api"
wait_healthy web 60 || die "The web app did not become healthy. Logs: docker compose logs --tail=80 web"
if check_https; then ok "https://$API_HOST answers"
else warn "HTTPS is not answering yet. If DNS was just added, Caddy retries by itself; check: docker compose logs caddy"; fi

# ---- 6. Daily backup ---------------------------------------------------------------------------------------------------
if [ "$SKIP_CRON" -eq 0 ] && command -v crontab >/dev/null; then
  line="30 1 * * * $DEPLOY_DIR/backup.sh >> $DEPLOY_DIR/backups/backup.log 2>&1 # schoolerp-backup"
  mkdir -p backups
  ( crontab -l 2>/dev/null | grep -v 'schoolerp-backup' ; echo "$line" ) | crontab -
  ok "Daily backup at 01:30 installed (crontab -l to see it)"
fi

# ---- 7. Done -----------------------------------------------------------------------------------------------------------
log "SchoolERP is up ($MODE)"
echo "  Web app:  https://$APP_HOST"
echo "  Health:   https://$API_HOST/api/v1/health/ready"
if [ -n "$SUPER_PASSWORD" ]; then
  echo ""
  echo "  Super admin:  $SUPER_ADMIN_EMAIL"
  echo "  Password:     $SUPER_PASSWORD   (one-time: you must change it at first sign-in)"
  echo "  Also saved in deploy/first-login.txt (chmod 600). Delete it after signing in."
fi
if [ "$MODE" = demo ]; then
  echo ""
  echo "  Demo school logins are on the sign-in page (fake people, demo data only)."
fi
echo ""
echo "  Updates: ./deploy.sh    Backup now: ./backup.sh    Logs: docker compose logs -f api"
