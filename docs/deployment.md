# Deploying SchoolERP for real schools

**The quick way is Docker: `deploy/README.md`** (`./setup.sh --production` on a fresh VPS, `./deploy.sh` for updates).
This guide is the manual install without Docker (Node, systemd, Nginx), and the reference for what the server needs. The
go-live checklist in section 9 applies to both.

## 1. What you need

- A Linux server (Ubuntu 24.04 LTS or similar) with 2 vCPU and 4 GB RAM. That is enough for about 20 schools of 1,000 students each.
- PostgreSQL 16 or 17, on the same server or a managed database. Give it its own disk if you can.
- Node.js 22 LTS.
- A domain with two names: one for the web app (for example `erp.example.in`) and one for the API (for example `api.erp.example.in`).
- Nginx (or Caddy) for HTTPS, with a free Let's Encrypt certificate.
- Somewhere off the server for backups: another machine, object storage, or a second disk that is synced away.

## 2. Database

```sql
CREATE ROLE erp_app LOGIN PASSWORD '<long random password>';
CREATE DATABASE schoolerp OWNER erp_app;
```

Use a long random password (never `schoolerp`, `postgres` or `password`: the API refuses to start in production with those).
Keep PostgreSQL listening on localhost or a private network only. The `erp_app` role also needs `CREATEDB` if you want to
run the restore drill with it (section 7).

## 3. API (school-api)

```bash
cd /srv/schoolerp/school-api
npm ci
npm run build
cp .env.example .env   # then edit it, see below
npm run migration:run  # applies every database change; run it on every release, before starting the new build
node dist/main.js      # or under systemd / pm2, below
```

`.env` for production (the API checks it at start and refuses unsafe values):

| Setting | Value |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `3001` (Nginx forwards to it) |
| `CORS_ORIGINS` | `https://erp.example.in`: the web app's address, https only |
| `DATABASE_URL` | `postgresql://erp_app:<password>@localhost:5432/schoolerp` |
| `DATABASE_SCHEMA` | `school_erp` (or `public`) |
| `DATABASE_SSL` | `true` for a managed database across a network, `false` on localhost |
| `JWT_ACCESS_SECRET` | 48+ random characters: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `TRUST_PROXY` | `true` behind Nginx, so rate limits and audit logs see the real visitor address |
| `SWAGGER` | ignored in production (the API docs page is never served there) |
| `LOG_FORMAT` | `json` (the default in production) |
| `ALERT_WEBHOOK_URL` | optional: an https incoming-webhook address (Slack, Teams, Discord or your own) |

**Never run `npm run seed` in production.** It loads the fake demo schools and refuses to run when `NODE_ENV=production`.
Create the platform super admin once (the password comes from the environment, so it stays out of shell history; it must
be changed at first sign-in):

```bash
SUPER_ADMIN_PASSWORD='<temporary password>' npm run create-super-admin -- --email you@example.in --name "Your Name"
```

The super admin then adds each school (Super Admin › Schools); each school's admin works through **Getting started**.

### Keep it running (systemd)

`/etc/systemd/system/schoolerp-api.service`:

```ini
[Unit]
Description=SchoolERP API
After=network.target postgresql.service

[Service]
WorkingDirectory=/srv/schoolerp/school-api
ExecStart=/usr/bin/node dist/main.js
Restart=always
User=schoolerp
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

`sudo systemctl enable --now schoolerp-api`, then `journalctl -u schoolerp-api -f` for the logs.

## 4. Web app (school-ui)

```bash
cd /srv/schoolerp/school-ui
npm ci
NEXT_PUBLIC_API_URL=https://api.erp.example.in/api/v1 NEXT_PUBLIC_DEMO_LOGINS=false npm run build
npm run start -- -p 3000   # under systemd as above
```

`NEXT_PUBLIC_*` values are fixed at build time: rebuild after changing them. `NEXT_PUBLIC_DEMO_LOGINS=false` hides the demo
logins and the "demo data" footer; without it they are shown (handy while testing, wrong for a real school).

## 5. HTTPS (Nginx)

```nginx
server {
  server_name erp.example.in;
  location / { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto https; }
}
server {
  server_name api.erp.example.in;
  client_max_body_size 4m;   # attachments are up to 2 MB, sent base64-encoded
  location / { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto https; proxy_read_timeout 60s; }
}
```

Then `sudo certbot --nginx -d erp.example.in -d api.erp.example.in`. Both names must use HTTPS: the sign-in cookie is
marked secure in production.

## 6. Monitoring

- **Uptime:** point an uptime monitor (UptimeRobot, Better Stack or similar) at `https://api.erp.example.in/api/v1/health/ready` every minute.
  It answers 200 when the database is up and every migration is applied, and 503 otherwise (the message says which).
  `/api/v1/health/live` only says the process answers, for a load balancer.
- **Logs:** one JSON object per line on stdout (journald keeps them). Every response carries an `X-Request-Id`; an unexpected
  error in the app ends with "(ref 1a2b3c4d)", the start of that id, so a school's complaint can be matched to its log line. Requests slower than `SLOW_REQUEST_MS` (3 s)
  are logged as warnings; every failed request (HTTP 500) is logged as an error.
- **Alerts:** with `ALERT_WEBHOOK_URL` set, every unexpected error is posted there as JSON (`text` and `content` carry a one-line
  summary, so Slack and Discord show it as is). The same error on the same route is sent at most once every 10 minutes.
  It never includes request bodies, SQL or personal data.
- **Disk:** keep an eye on free space on the database disk and the backup folder.

## 7. Backups and restore

```bash
npm run db:backup                                          # writes backups/schoolerp-<schema>-<date>.dump and a .sha256
npm run db:restore -- --drill                              # restores the newest backup into a temporary database, checks it, drops it
npm run db:restore -- backups/<file>.dump --into schoolerp_restored   # a real restore, into a NEW database
```

- **Daily backup:** cron `30 1 * * * cd /srv/schoolerp/school-api && npm run db:backup >> /var/log/schoolerp-backup.log 2>&1`.
  It keeps the newest 14 (`BACKUP_KEEP`). Copy the folder off the server every day (`rclone`, `rsync`, or object storage).
  A backup on the same disk as the database is lost with it.
- **Monthly drill:** run `npm run db:restore -- --drill` and keep the output. It checks the checksum, that every table came
  back, the row counts and the migrations. A backup that has never been restored is only a hope.
- **A real restore never overwrites:** `--into` needs a database name that does not exist yet. Check the restored data, then
  point `DATABASE_URL` at it, run `npm run migration:run` and restart the API. Keep the old database until the school confirms.
- The scripts find `pg_dump`, `pg_restore` and `psql` on the PATH, in `PG_BIN`, or under `C:\Program Files\PostgreSQL` on Windows.
  Use client tools of the same or a newer major version than the server.

## 8. Releasing a new version

1. `npm run db:backup`.
2. `git pull`, `npm ci` and `npm run build` in both apps.
3. `npm run migration:run` in school-api.
4. Restart the API, then the web app.
5. Check `/health/ready` and sign in once.

Every migration can be reverted (`npm run migration:revert`, one step at a time) if a release has to be rolled back.

## 9. Before the first school goes live

- [ ] `.env` set as in section 3; the API starts with `NODE_ENV=production`.
- [ ] HTTPS on both names; the web app's address is in `CORS_ORIGINS`.
- [ ] The web app was built with `NEXT_PUBLIC_DEMO_LOGINS=false`: no demo logins on the sign-in page.
- [ ] Daily backup scheduled and copied off the server; one restore drill passed.
- [ ] Uptime monitor on `/health/ready`; alert webhook tested (trigger a test alert from your chat tool's webhook page).
- [ ] The school's admin has worked through **School Management › Getting started** until every step is ticked.
- [ ] Teacher, principal and accountant have done their acceptance checklist (`docs/uat-checklists.md`).
