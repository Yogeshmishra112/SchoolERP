// Restores a backup made by backup.mjs: `npm run db:restore -- <file> --into <new database>` or `--drill`.
//
//   --into <name>  restores into a NEW database of that name on the same server (it must not exist yet), so a restore can
//                  never overwrite live data. Check it, then point DATABASE_URL at it and restart the API.
//   --drill        the monthly test: restores the newest backup (or <file>) into a temporary database, checks the checksum,
//                  that every table came back, the row counts and the migrations, then drops the temporary database.
//
// The database user needs CREATEDB. Settings come from .env; BACKUP_DIR as for backup.mjs.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dbSettings, pgEnv, pgTool, psql, run, tableCounts } from './db-tools.mjs';

const args = process.argv.slice(2);
const drill = args.includes('--drill');
const intoAt = args.indexOf('--into');
const into = intoAt >= 0 ? args[intoAt + 1] : null;
const fileArg = args.find((a, i) => !a.startsWith('--') && i !== intoAt + 1);
const db = dbSettings();
const dir = resolve(process.env.BACKUP_DIR || 'backups');

if (!drill && !into) {
  console.error('Usage: npm run db:restore -- <backup.dump> --into <new_database>   or   npm run db:restore -- [backup.dump] --drill');
  process.exit(2);
}
if (into && !/^[a-z_][a-z0-9_]{0,62}$/.test(into)) throw new Error('--into must be a lower-case database name (letters, digits, _)');
if (into === db.database) throw new Error('--into must be a new database, not the live one');

const file = fileArg
  ? resolve(fileArg)
  : join(
      dir,
      readdirSync(dir)
        .filter((f) => /^schoolerp-.*\.dump$/.test(f))
        .sort()
        .at(-1) ?? '',
    );
if (!existsSync(file) || !file.endsWith('.dump')) throw new Error(`Backup not found: ${file}`);

// 1. checksum
if (existsSync(`${file}.sha256`)) {
  const want = readFileSync(`${file}.sha256`, 'utf8').split(/\s+/)[0];
  const hash = createHash('sha256');
  await new Promise((ok, fail) => createReadStream(file).on('data', (d) => hash.update(d)).on('end', ok).on('error', fail));
  if (hash.digest('hex') !== want) throw new Error(`Checksum does not match: ${file} is damaged`);
  console.log('✓ checksum matches');
} else console.log('! no .sha256 beside the backup: checksum not checked');

// 2. restore into a database that does not exist yet
const target = into ?? `schoolerp_drill_${Date.now()}`;
const exists = psql(db, `SELECT 1 FROM pg_database WHERE datname = '${target}'`, 'postgres');
if (exists) throw new Error(`Database ${target} already exists: pick a new name`);
psql(db, `CREATE DATABASE "${target}"`, 'postgres');
const started = Date.now();
try {
  run(pgTool('pg_restore'), ['--no-owner', '--no-privileges', '--exit-on-error', `--dbname=${target}`, file], pgEnv(db, target));
  console.log(`✓ restored into ${target} in ${((Date.now() - started) / 1000).toFixed(1)} s`);

  // 3. checks
  const restored = tableCounts(db, target);
  const tables = Object.keys(restored).length;
  if (!tables) throw new Error('No tables came back');
  const migrations = restored.schema_migrations ?? 0;
  if (!migrations) throw new Error('The migrations table is empty: this is not a full backup');
  const live = tableCounts(db);
  const missing = Object.keys(live).filter((t) => !(t in restored));
  if (missing.length) throw new Error(`Tables missing from the backup: ${missing.join(', ')}`);
  const rows = Object.values(restored).reduce((a, n) => a + n, 0);
  console.log(`✓ ${tables} tables, ${rows.toLocaleString('en-IN')} rows, ${migrations} migrations`);
  const changed = Object.keys(live).filter((t) => live[t] !== restored[t]);
  if (changed.length) console.log(`  ${changed.length} table(s) changed since the backup was taken (normal if the school kept working): ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? '…' : ''}`);
  for (const t of ['schools', 'students', 'staff', 'fee_receipts']) if (t in restored) console.log(`  ${t}: ${restored[t]} in the backup, ${live[t]} live`);
  if (into) console.log(`\nRestored. To use it: set DATABASE_URL to …/${into}, run npm run migration:run, restart the API.`);
  else console.log('\nRestore drill passed.');
} catch (err) {
  console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  if (drill || process.exitCode) {
    psql(db, `DROP DATABASE IF EXISTS "${target}" WITH (FORCE)`, 'postgres');
    console.log(`  temporary database ${target} dropped`);
  }
}
