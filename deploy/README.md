# Running SchoolERP on a VPS

Docker Compose runs four containers: `schoolerp-db` (Postgres 17), `schoolerp-api`, `schoolerp-web` and
`schoolerp-caddy` (HTTPS). Only ports 80 and 443 are open to the world. Why it is built this way:
`docs/vps-deployment-plan.md`.

**A server that already runs another app (MSM):** `setup.sh` sees that another Caddy holds ports 80/443 and shares it.
SchoolERP then starts no Caddy of its own; it adds its two sites to the end of that Caddy's Caddyfile (between
`# >>> SchoolERP` and `# <<< SchoolERP`), checks the file and reloads Caddy. The other app keeps running; its containers,
database and data are not touched. Details in section 8.

## 1. Before you start

- An Ubuntu 24.04 VPS, 2 vCPU and 4 GB RAM or more, with 20 GB of disk.
- Two DNS **A records** pointing at the VPS: one for the web app (`erp.example.in`) and one for the API (`api.erp.example.in`).
  **No domain yet?** Skip this: `setup.sh` offers a free name made from the server's IP, such as `erp.1-2-3-4.sslip.io`,
  which works at once with real HTTPS. Move to your own domain later (section 9).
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

`setup.sh` asks four things: the web app address (press Enter for the free sslip.io name), the API address (default `api.` plus the web address), an email for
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

To change a setting: `nano .env`, then `./deploy.sh`. Changing `APP_HOST` or `API_HOST` needs both the API and the web
app rebuilt, so run the full `./deploy.sh` (section 9). `DEMO_LOGINS` needs only `./deploy.sh web`. Changing
`JWT_ACCESS_SECRET` signs everybody out.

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
docker compose ps                         # what is running and healthy (run inside deploy/)
docker logs -f schoolerp-api              # API logs (one JSON object per line)
docker logs --tail=100 schoolerp-caddy    # HTTPS certificate problems (shared server: docker logs msm-caddy-1)
docker exec -it schoolerp-db psql -U schoolerp schoolerp
docker restart schoolerp-api
```

Going live after a demo: set `DEMO_LOGINS=false` in `.env` and run `./deploy.sh web` (no demo buttons on the sign-in page), then
block the demo accounts, whose passwords were public: `./block-demo-accounts.sh` lists them (every login ending in `.test`;
super admins are never touched), `--apply` backs up and blocks them, `--undo` reverses it. Nothing is deleted.

## 7. When something is wrong

| You see | Do |
|---|---|
| `setup.sh` says a name "does not resolve yet" | Add the DNS A record. Caddy keeps retrying; HTTPS starts on its own once DNS is right. |
| The browser warns about the certificate | DNS was wrong when Caddy started. Fix DNS, then `./deploy.sh web --no-pull` (reloads Caddy). |
| The web build is killed (out of memory) | Add swap (`setup.sh` does it with sudo rights), or use a 4 GB+ VPS. |
| Sign-in fails with a network error | The web app was built for another API address: `./deploy.sh web`. |
| `deploy.sh` stops: "Only N GB free" | `docker system df`, `sudo apt-get clean`, `sudo journalctl --vacuum-size=200M`, remove old backups after copying them away. |

Before the first real school: the checklist at the end of `docs/deployment.md`.

## 8. Sharing a server with MSM

What `setup.sh` does differently when MSM's Caddy (`msm-caddy-1`) holds ports 80/443:

- `deploy/.env` gets `PROXY=shared`, `SHARED_PROXY_CONTAINER=msm-caddy-1` and `SHARED_PROXY_NETWORK=msm_internal`.
- `schoolerp-api` and `schoolerp-web` also join `msm_internal`, so MSM's Caddy can reach them. `schoolerp-db` does not.
  The `schoolerp-` names never clash with MSM's `postgres`, `api` and `web`.
- Two sites are appended to `/opt/msm/msm-api/deploy/Caddyfile`; the original is saved beside it as
  `Caddyfile.before-schoolerp`. If Caddy rejects the result, the original is put back and setup stops.
- Every `./deploy.sh` checks the sites are still there (adds them back if not) and reloads MSM's Caddy, which only
  re-reads its config: MSM keeps serving.

**Make the Caddyfile change permanent.** The two sites are a local change to a file in MSM's git checkout. MSM's own
`deploy.sh` runs `git pull --ff-only`, which stops if MSM's repository ever changes its Caddyfile. To avoid that, copy
the block between the `SchoolERP` marker lines into `deploy/Caddyfile` in the MSM repository and push it. Until then,
if MSM's deploy stops on the Caddyfile: `cd /opt/msm/msm-api && git stash && ./deploy/deploy.sh && git stash pop`.

**Memory.** Both apps share the RAM. The web build needs about 3 GB, so `setup.sh` adds a 2 GB swap file when less is free.

**Removing SchoolERP from a shared server:** delete the SchoolERP block from MSM's Caddyfile, reload MSM's Caddy
(`docker exec msm-caddy-1 caddy reload --config /etc/caddy/Caddyfile`), then `cd /opt/schoolerp/deploy && docker compose down`
(add `-v` only if the SchoolERP database should be deleted too).

## 9. Moving to your own domain

Started on an sslip.io name, or changing domains later:

1. Add two DNS **A records** for the new names, pointing at this server's IP. Wait until they resolve
   (`getent hosts erp.yourdomain.com` prints the IP).
2. Change the two addresses: `nano /opt/schoolerp/deploy/.env`, set `APP_HOST=erp.yourdomain.com` and
   `API_HOST=api.erp.yourdomain.com`, save.
3. `cd /opt/schoolerp/deploy && ./deploy.sh --no-pull`. This rebuilds the web app for the new API address, restarts the
   API (it only accepts requests from the web app's address), and points Caddy at the new names. On a shared server it
   rewrites SchoolERP's block in MSM's Caddyfile; MSM's sites are not touched. Caddy gets the new certificates by itself.
4. Open the new address and sign in again (sign-ins are per address). The old sslip.io address stops working.

The data is not affected: same database, same schools, same logins.
