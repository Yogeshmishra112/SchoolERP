// Backs up the school database: `npm run db:backup`.
//
// Writes backups/schoolerp-<schema>-YYYYMMDD-HHMMSS.dump (pg_dump custom format: compressed, restorable table by table)
// plus a .sha256 beside it, then keeps only the newest BACKUP_KEEP backups (default 14). Settings come from .env;
// BACKUP_DIR moves the folder (put it on another disk, or sync it off the server: a backup on the same disk is not a backup).
//
// Schedule it daily: cron `30 1 * * * cd /srv/school-api && npm run db:backup >> /var/log/schoolerp-backup.log 2>&1`,
// or Windows Task Scheduler running `npm run db:backup` in this folder.
import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dbSettings, pgEnv, pgTool, run } from './db-tools.mjs';

const db = dbSettings();
const dir = resolve(process.env.BACKUP_DIR || 'backups');
const keep = Math.max(1, Number(process.env.BACKUP_KEEP || 14));
mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const file = join(dir, `schoolerp-${db.schema}-${stamp}.dump`);
const started = Date.now();
run(pgTool('pg_dump'), ['--format=custom', '--compress=6', '--no-owner', '--no-privileges', `--schema=${db.schema}`, `--file=${file}`], pgEnv(db));

const hash = createHash('sha256');
await new Promise((ok, fail) => createReadStream(file).on('data', (d) => hash.update(d)).on('end', ok).on('error', fail));
const sha = hash.digest('hex');
writeFileSync(`${file}.sha256`, `${sha}  ${file.split(/[\\/]/).pop()}\n`);

const old = readdirSync(dir)
  .filter((f) => /^schoolerp-.*\.dump$/.test(f))
  .sort()
  .reverse()
  .slice(keep);
for (const f of old) {
  rmSync(join(dir, f), { force: true });
  rmSync(join(dir, `${f}.sha256`), { force: true });
}

const mb = (statSync(file).size / 1024 / 1024).toFixed(1);
console.log(`Backup written: ${file} (${mb} MB, ${((Date.now() - started) / 1000).toFixed(1)} s, sha256 ${sha.slice(0, 12)}…)`);
if (old.length) console.log(`Removed ${old.length} old backup(s); keeping the newest ${keep}.`);
