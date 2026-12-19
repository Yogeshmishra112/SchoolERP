# Shared helpers for setup.sh, deploy.sh, backup.sh and restore.sh. Sourced, not run.
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
cd "$DEPLOY_DIR"

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m%s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*" >&2; }
die()  { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

# With PROXY=shared (another app's Caddy holds ports 80/443) the shared-proxy override is added. Call after load_env.
compose() {
  local files=(-f "$DEPLOY_DIR/docker-compose.yml")
  [ "${PROXY:-own}" = shared ] && files+=(-f "$DEPLOY_DIR/docker-compose.shared-proxy.yml")
  docker compose --env-file "$DEPLOY_DIR/.env" "${files[@]}" "$@"
}

load_env() {
  [ -f "$DEPLOY_DIR/.env" ] || die "Missing deploy/.env. Run ./setup.sh first."
  set -a
  # shellcheck disable=SC1091
  . "$DEPLOY_DIR/.env"
  set +a
}

need_docker() {
  command -v docker >/dev/null || die "Docker is not installed. Install it: curl -fsSL https://get.docker.com | sh"
  docker info >/dev/null 2>&1 || die "Cannot talk to Docker. Is it running, and is $USER in the docker group? (sudo usermod -aG docker \$USER, then log out and in)"
  docker compose version >/dev/null 2>&1 || die "The Docker Compose plugin is missing (apt install docker-compose-plugin)."
}

free_gb() {
  df -BG --output=avail "$(docker info --format '{{.DockerRootDir}}' 2>/dev/null || echo /)" | tail -1 | tr -dc '0-9'
}

need_disk() {
  local want="$1" have
  have="$(free_gb || true)"
  if [ -n "$have" ] && [ "$have" -lt "$want" ]; then
    die "Only ${have} GB free disk, need ${want} GB. Free space (sudo apt-get clean; sudo journalctl --vacuum-size=200M) and retry."
  fi
}

# Waits until a service's container reports healthy (its image has a HEALTHCHECK).
wait_healthy() {
  local svc="$1" tries="${2:-60}" id status
  for _ in $(seq 1 "$tries"); do
    id="$(compose ps -q "$svc" 2>/dev/null || true)"
    if [ -n "$id" ]; then
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || true)"
      [ "$status" = healthy ] && return 0
    fi
    sleep 3
  done
  return 1
}

# Checks the API through Caddy and HTTPS, the way a browser reaches it. Resolves the name to this machine, so it works
# before DNS has spread. localhost names use Caddy's own certificate (-k).
check_https() {
  local insecure=() code tries="${HTTPS_TRIES:-40}"
  case "$API_HOST" in *localhost) insecure=(-k) ;; esac
  for _ in $(seq 1 "$tries"); do
    code="$(curl -s "${insecure[@]}" -o /dev/null -w '%{http_code}' --max-time 5 \
      --resolve "$API_HOST:443:127.0.0.1" "https://$API_HOST/api/v1/health/ready" || true)"
    [ "$code" = 200 ] && return 0
    sleep 3
  done
  return 1
}

# ---- Sharing another app's Caddy (PROXY=shared) ------------------------------------------------------------------------
# Puts SchoolERP's two sites in that Caddy's Caddyfile (between marker lines), checks the result and reloads it. When
# APP_HOST/API_HOST change in deploy/.env (a new domain), the block is rewritten. Lines outside the markers (the other
# app's sites) are never changed; if the new file does not validate, the original is put back.
shared_proxy_sites() {
  local c="$SHARED_PROXY_CONTAINER" file begin end
  begin="# >>> SchoolERP (added by /opt/schoolerp/deploy/setup.sh; keep these lines)"
  end="# <<< SchoolERP"
  docker inspect "$c" >/dev/null 2>&1 || die "The shared Caddy container '$c' is not running."
  file="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}' "$c")"
  [ -n "$file" ] && [ -f "$file" ] || die "Cannot find the Caddyfile that '$c' uses on this server."
  local block
  block="$(cat <<SITES
$begin
$APP_HOST {
	encode zstd gzip
	reverse_proxy schoolerp-web:3000
}

$API_HOST {
	encode zstd gzip
	request_body {
		max_size 4MB
	}
	reverse_proxy schoolerp-api:3001
}
$end
SITES
)"
  # Already exactly right: only reload.
  if ! awk -v b="$begin" -v e="$end" '$0==b{on=1} on{print} $0==e{on=0}' "$file" | cmp -s - <(printf '%s\n' "$block"); then
    [ -w "$file" ] || die "Cannot write $file (run as the user that owns it, or with sudo)."
    log "Setting $APP_HOST and $API_HOST in $c ($file)"
    [ -f "$file.before-schoolerp" ] || cp "$file" "$file.before-schoolerp"   # the other app's original, kept once
    cp "$file" "$file.schoolerp-prev"                                         # for putting back if this change fails
    # The file minus any old SchoolERP block, plus the new one. Written with > into the same file (same inode), because
    # the running container mounts this one file and would not see a replaced one.
    { awk -v b="$begin" -v e="$end" '$0==b{on=1; next} on&&$0==e{on=0; next} !on' "$file.schoolerp-prev" \
        | sed -e :a -e '/^\n*$/{$d;N;ba' -e '}'
      printf '\n%s\n' "$block"; } > "$file.schoolerp-new"
    cat "$file.schoolerp-new" > "$file" && rm -f "$file.schoolerp-new"
    if ! docker exec "$c" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
      cat "$file.schoolerp-prev" > "$file"; rm -f "$file.schoolerp-prev"
      die "The Caddyfile did not validate with SchoolERP's sites, so it was put back as it was. Nothing changed for the other app."
    fi
    rm -f "$file.schoolerp-prev"
    ok "Done. The original (before SchoolERP) is kept at $file.before-schoolerp"
  fi
  docker exec "$c" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 \
    || die "Caddy in '$c' did not accept the reload. Its logs: docker logs --tail=50 $c"
}

# Restarts SchoolERP's own Caddy, or refreshes the shared one.
proxy_up() {
  if [ "${PROXY:-own}" = shared ]; then shared_proxy_sites; else compose up -d schoolerp-caddy; fi
}

# A random password the app accepts: 16 letters and digits, plus at least one lower, upper and digit.
gen_password() { printf '%s%s' "$(openssl rand -base64 32 | tr -dc 'A-Za-z0-9' | head -c 16)" "Kx7"; }
gen_secret()   { openssl rand -base64 64 | tr -dc 'A-Za-z0-9' | head -c 64; }
