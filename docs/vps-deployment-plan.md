# VPS deployment plan

Goal: a fresh VPS runs SchoolERP in a few commands, the same way MSM is deployed, with one first command that sets up the
database, the super admin and (for a demo server) the demo schools and users.

Status: **phases 1 to 5 built (19 Dec 2026).** How to use it: `deploy/README.md`. Phase 6 (images built by GitHub
Actions) is not built. `docs/deployment.md` still describes the manual install (Node, systemd, Nginx) as the alternative.

What was tested: the compose file resolves; the production seed guards (no demo data without `SEED_DEMO=true`, no public
super admin password, no `--reset`, nothing seeded over existing users); a full demo seed and the API in production mode
on a throwaway database (generated super admin signs in, must change its password; the public demo super admin login is
refused); and every script path in a dry run with a stand-in `docker`. Not yet tested: a real `docker compose build` and
start (Docker Desktop was not running on the build machine), so the first real run is on a test VPS.

---

## 1. What we copy from MSM, and what changes

MSM (`msm-api/deploy/`) runs everything with Docker Compose: Postgres 17, the API, the web app and Caddy (automatic HTTPS),
plus three scripts: `first-up.sh` (first start), `deploy.sh` (every update) and `backup-db.sh`.

| MSM | SchoolERP |
|---|---|
| Two repos cloned side by side (`msm-api`, dashboard) | One repo: `school-api/` and `school-ui/` together. One `git clone`. |
| `deploy/` inside msm-api | `deploy/` at the repo root |
| Postgres 17 + Redis 7 | Postgres 17 only (SchoolERP does not use Redis) |
| Images built by GitHub Actions (GHCR), pulled by `deploy.sh` | Phase 1 builds on the VPS (simplest). GHCR images in phase 6, like MSM. |
| `cp .env.example .env` then `nano .env` | `setup.sh` **writes `.env` itself**: asks 4 questions and generates every secret |
| `SEED_ON_FIRST_UP=true` seeds after start | `setup.sh --demo` or `--production` decides what is seeded |
| Caddy, ports 80/443 only | Same |

## 2. Server layout

```text
/opt/schoolerp/                 git clone of github.com/Yogeshmishra112/SchoolERP
  school-api/                   Dockerfile (new)
  school-ui/                    Dockerfile (new)
  deploy/
    docker-compose.yml          postgres, migrate, api, web, caddy
    Caddyfile                   HTTPS for both names
    .env.example                template, committed (no secrets)
    .env                        real values, created by setup.sh, never committed (chmod 600)
    setup.sh                    first command
    deploy.sh                   every update
    backup.sh / restore.sh      backups and restore drill
    backups/                    database dumps (ignored by git)
```

Two DNS names point at the VPS: `APP_HOST` for the web app (e.g. `erp.example.in`) and `API_HOST` for the API
(e.g. `api.erp.example.in`). Only ports 80 and 443 are open. Postgres is reachable only inside Docker.

## 3. The env question: folder in git, or nano on the server?

| Option | Verdict |
|---|---|
| Put production `.env` files in a folder in git, the VPS pulls them | **No.** Every secret (database password, JWT secret) would live in git history forever, readable by anyone who ever gets repo access, and cannot be removed by a later commit. |
| `nano .env` on the server (MSM's way) | Works, but it's easy to make typos or leave weak or placeholder secrets, and you have to know every variable. |
| **`setup.sh` writes `.env` for you** (recommended) | It asks only for the two domain names, an email for the HTTPS certificate, and the mode. It generates the database password, JWT secret and super admin password with `openssl rand`, writes `deploy/.env` with `chmod 600`, and prints the super admin login once. No nano needed. |
| GitHub Actions secrets, pushed to the VPS over SSH | Good later, with automatic deploys (phase 6). |
| Encrypted env in git (sops/age) | Overkill for one or two servers. |

So the folder you had in mind is `deploy/`, and it **is** in git, but it holds `.env.example` (the list of settings with
safe defaults, no secrets). The VPS pulls that template with `git pull`. The real `.env` is created once on the server by
`setup.sh`. Save a copy of it in a password manager: if the server is lost, the database password and JWT secret are in it.

To change a setting later: `nano deploy/.env`, then `./deploy.sh`. Web settings (`NEXT_PUBLIC_*`) are baked into the web
build, so `deploy.sh` rebuilds the web app when they change.

## 4. The first command

On a fresh Ubuntu 24.04 VPS (2 vCPU, 4 GB RAM; add 2 GB swap so the web build fits):

```bash
curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker $USER   # once; log out and in again
sudo mkdir -p /opt/schoolerp && sudo chown $USER /opt/schoolerp
git clone https://github.com/Yogeshmishra112/SchoolERP.git /opt/schoolerp
cd /opt/schoolerp/deploy && ./setup.sh --demo        # or --production
```

`setup.sh` does, in order:

1. Checks Docker, free disk (4 GB), free memory (adds a swap file if under 3 GB), and that both domains point at this server.
2. Asks: app domain, API domain, certificate email. Writes `.env` with generated secrets (skips this step if `.env` exists, so re-running is safe).
3. Builds the two images and starts Postgres.
4. Runs every migration (`migrate` container, same image as the API).
5. Seeds, depending on the mode:
   - `--demo`: the 9 demo schools with their fake staff, students, fees and exams, the demo school logins, and the
     super admin. The super admin's password is **generated**, not the fixed demo one, and its demo button is **not**
     shown on the login page (see section 5).
   - `--production`: only the super admin (email asked, password generated, must be changed at first sign-in). No demo data.
     The login page shows no demo logins.
6. Starts the API, web app and Caddy. Caddy gets the Let's Encrypt certificates.
7. Waits for `https://API_HOST/api/v1/health/ready` to answer 200, then prints:
   the app address, the super admin email and its one-time password, and (demo mode) the demo school logins.
8. Installs the daily backup cron (section 7).

Running it twice does no harm: it keeps `.env`, migrations only apply what is new, and seeding is skipped when the data is
already there.

## 5. Code changes the first command needs

| Change | Why |
|---|---|
| `school-api/Dockerfile` (multi-stage: build, then a slim runtime image) | No Docker image today |
| `school-ui/Dockerfile` + `output: 'standalone'` in `next.config.ts` | Small, fast web image; `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_DEMO_LOGINS` passed as build arguments |
| Demo seed runs in production **only** with an explicit `SEED_DEMO=true` (set by `setup.sh --demo`), and only on an empty database | Today it refuses whenever `NODE_ENV=production`, which is right for real schools but blocks a demo server. `--reset` stays refused in production. |
| Demo seed takes the super admin's email and password from the environment when given | The fixed demo super admin password is shown on the login page: on a public server anyone could sign in as the platform owner |
| New build flag that shows only the demo *school* logins, never the super admin button | Same reason |
| `create-super-admin` callable from the container with the password from the environment | Already exists; only wired into `setup.sh` |
| `backup.sh` / `restore.sh` run `pg_dump` / `pg_restore` inside the Postgres container | The current backup scripts expect Postgres tools on the host |

The demo school logins (admin, accountant, teacher) keep their known passwords on purpose: they only see fake data. To
take a demo server down to zero demo data later, use a production server instead; don't mix real schools into a demo one.

## 6. Every update: `./deploy.sh`

Same steps as MSM's script:

1. Backs up the database (`backup.sh`).
2. `git pull --ff-only`.
3. Cleans old images and build cache (never volumes: data and certificates are kept); stops if free disk is under the limit.
4. Builds the new images (`./deploy.sh api` or `./deploy.sh web` for one of them).
5. Runs migrations with the new API image, **before** the new API starts.
6. Recreates the containers and waits for `/health/ready`.
7. If the health check fails: prints the last API log lines and the rollback command.

Rollback: `./deploy.sh --to <git tag or commit>` checks out that version and redeploys. Every migration can be reverted
(`docker compose run --rm migrate revert`) if a release added a bad one.

## 7. Backups

- `backup.sh`: `pg_dump` from the Postgres container into `deploy/backups/`, with a `.sha256`. Keeps the newest 14.
- Cron (installed by `setup.sh`): every day at 01:30.
- Copy off the server every day (`rclone` to object storage, or `rsync` to another machine). A backup on the same disk is
  lost with it.
- `restore.sh --drill`: restores the newest dump into a temporary database, checks it, drops it. Run it monthly.

## 8. Useful commands (will be in `deploy/README.md`)

```bash
docker compose --env-file .env ps                 # what is running
docker compose --env-file .env logs -f api        # API logs (JSON lines)
docker compose --env-file .env exec postgres psql -U schoolerp schoolerp
./deploy.sh                                        # update everything
./backup.sh                                        # backup now
```

## 9. Phases

| # | Phase | Done when |
|---|---|---|
| 1 | Dockerfiles for API and web, `output: 'standalone'` | Both images build and run locally |
| 2 | `deploy/` stack: compose, Caddyfile, `.env.example` | `docker compose up` serves the app on a test machine |
| 3 | `setup.sh` (demo and production) + the seed changes in section 5 | Fresh server to signed-in demo in one command |
| 4 | `deploy.sh` with backup, migrate, health check and rollback | An update and a rollback both tested |
| 5 | `backup.sh`, `restore.sh --drill`, cron | A drill passes on the server |
| 6 | Optional: GitHub Actions builds images to GHCR, `deploy.sh` pulls them (like MSM) | The VPS no longer builds; deploys take seconds |

Phases 1 to 5 give the "few commands" setup. Phase 6 is what MSM has today; it's worth adding once the VPS is low on RAM or
deploys feel slow.

## 10. Decisions needed before building

- The two domain names (app and API), and whether the first VPS is a **demo** server, a **production** server, or both
  (two separate stacks on two domain pairs; never real schools on a demo server).
- VPS size. 2 vCPU / 4 GB is enough for both containers plus Postgres for about 20 schools; building the web app on the
  server needs the swap file mentioned above (or phase 6).
- Where backups are copied off the server (object storage bucket or another machine).
