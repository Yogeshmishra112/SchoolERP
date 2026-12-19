# Shared helpers for setup.sh, deploy.sh, backup.sh and restore.sh. Sourced, not run.
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
cd "$DEPLOY_DIR"

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m%s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*" >&2; }
die()  { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

compose() { docker compose --env-file "$DEPLOY_DIR/.env" "$@"; }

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

# A random password the app accepts: 16 letters and digits, plus at least one lower, upper and digit.
gen_password() { printf '%s%s' "$(openssl rand -base64 32 | tr -dc 'A-Za-z0-9' | head -c 16)" "Kx7"; }
gen_secret()   { openssl rand -base64 64 | tr -dc 'A-Za-z0-9' | head -c 64; }
