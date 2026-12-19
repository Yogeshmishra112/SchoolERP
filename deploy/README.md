# Running SchoolERP on a VPS

Docker Compose runs four containers: Postgres 17, the API, the web app and Caddy (HTTPS). Only ports 80 and 443 are open
to the world. Why it is built this way: `docs/vps-deployment-plan.md`.

## 1. Before you start

- An Ubuntu 24.04 VPS, 2 vCPU and 4 GB RAM or more, with 20 GB of disk.
- Two DNS **A records** pointing at the VPS: one for the web app (`erp.example.in`) and one for the API (`api.erp.example.in`).
- The firewall lets in 22, 80 and 443 only: `sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable`.
- Decide: **demo** server (fake schools, for showing the product) or **production** server (real schools). Never both on one
  server.

## 2. First start

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER          # then log out and back in
sudo mkdir -p /opt/schoolerp && sudo chown $USER /opt/schoolerp
git clone https://github.com/Yogeshmishra112/SchoolERP.git /opt/schoolerp
cd /opt/schoolerp/deploy
./setup.sh --demo                      # or: ./setup.sh --production
```

If the repository is private, `git clone` needs access: add a read-only **deploy key** (GitHub: repository Settings >
Deploy keys) and clone with `git@github.com:Yogeshmishra112/SchoolERP.git`.

`setup.sh` asks four things: the web app address, the API address (default `api.` plus the web address), an email for
the HTTPS certificate, and the super admin's email. Then it:

1. checks Docker, disk and memory (adds a 2 GB swap file on a small server so the web build fits);
2. writes `deploy/.env` with a generated database password and sign-in secret (`chmod 600`);
3. builds the images, starts Postgres and creates every table;
4. seeds:
   - `--demo`: the 9 demo schools (fake people), their exams and the demo school logins. The super admin gets a
     **generated** password, and its demo button is not on the sign-in page;
   - `--production`: only the super admin, with a generated password. No demo data, no demo logins;
5. starts everything, waits until `https://<api address>/api/v1/health/ready` answers, and installs a daily backup;
6. prints the super admin's one-time password. It is also saved in `deploy/first-login.txt`. Sign in, choose a new
   password (the app asks you to), then delete that file.

Running it again is safe: it keeps `.env`, applies only new migrations and never seeds a database that has users.

To answer without prompts (for a script): `APP_HOST=erp.example.in ACME_EMAIL=you@example.in SUPER_ADMIN_EMAIL=you@example.in ./setup.sh --production`.

## 3. The .env file

`deploy/.env` is created on the server by `setup.sh` and never leaves it. It is not in git (`.gitignore`); only the
template `.env.example` is. **Save a copy in your password manager**: it holds the database password, and without it a
restored server cannot open its own database.

To change a setting: `nano .env`, then `./deploy.sh`. Changing `APP_HOST`, `API_HOST` or `DEMO_LOGINS` needs the web app
rebuilt, which `./deploy.sh` (or `./deploy.sh web`) does. Changing `JWT_ACCESS_SECRET` signs everybody out.

## 4. Updates

```bash
cd /opt/schoolerp/deploy
./deploy.sh              # backup, git pull, build, migrate, restart, health check
./deploy.sh api          # only the API
./deploy.sh web          # only the web app
```

If the new version does not come up healthy, the script stops and prints the rollback command, for example
`./deploy.sh --to 1a2b3c4 --skip-backup`. After a rollback, `./deploy.sh --to main` returns to the latest version.
Database data and HTTPS certificates live in Docker volumes and are never removed by these scripts.

## 5. Backups

- `./backup.sh` writes `backups/schoolerp-<date>.dump` and a `.sha256`. It keeps the newest 14 (`BACKUP_KEEP` in `.env`).
- It runs every day at 01:30 from cron (installed by `setup.sh`; see `crontab -l`) and before every `./deploy.sh`.
- **Copy `deploy/backups/` off the server every day.** For example, with rclone and an object storage bucket:
  `35 1 * * * rclone copy /opt/schoolerp/deploy/backups remote:schoolerp-backups`.
- Once a month: `./restore.sh --drill`. It restores the newest backup into a temporary database, checks it and drops it.
- A real restore never overwrites: `./restore.sh backups/<file>.dump --into schoolerp_restored`. Then set
  `POSTGRES_DB=schoolerp_restored` in `.env` and run `./deploy.sh api --no-pull`.

## 6. Everyday commands

```bash
docker compose ps                         # what is running and healthy
docker compose logs -f api                # API logs (one JSON object per line)
docker compose logs --tail=100 caddy      # HTTPS certificate problems
docker compose exec postgres psql -U schoolerp schoolerp
docker compose restart api
```

## 7. When something is wrong

| You see | Do |
|---|---|
| `setup.sh` says a name "does not resolve yet" | Add the DNS A record. Caddy keeps retrying; HTTPS starts on its own once DNS is right. |
| The browser warns about the certificate | DNS was wrong when Caddy started. Fix DNS, then `docker compose restart caddy`. |
| The web build is killed (out of memory) | Add swap (`setup.sh` does it with sudo rights), or use a 4 GB+ VPS. |
| Sign-in fails with a network error | The web app was built for another API address: `./deploy.sh web`. |
| `deploy.sh` stops: "Only N GB free" | `docker system df`, `sudo apt-get clean`, `sudo journalctl --vacuum-size=200M`, remove old backups after copying them away. |

Before the first real school: the checklist at the end of `docs/deployment.md`.
