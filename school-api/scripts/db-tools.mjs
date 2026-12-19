// Shared helpers for backup.mjs and restore.mjs: database settings from .env and the PostgreSQL client tools.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { config } from 'dotenv';

config({ quiet: true });

/** DATABASE_URL split into the parts pg_dump/pg_restore take. The password travels in PGPASSWORD, never on the command line. */
export function dbSettings() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error('DATABASE_URL is not set (see .env.example)');
  const u = new URL(raw);
  return {
    host: u.hostname,
    port: u.port || '5432',
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
    schema: process.env.DATABASE_SCHEMA || 'public',
    ssl: /^(1|true|yes|on)$/i.test(process.env.DATABASE_SSL ?? ''),
  };
}

/** Finds a PostgreSQL client tool: PG_BIN, then PATH, then the newest C:\Program Files\PostgreSQL\<n>\bin on Windows. */
export function pgTool(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  if (process.env.PG_BIN) {
    const p = join(process.env.PG_BIN, exe);
    if (existsSync(p)) return p;
    throw new Error(`${exe} not found in PG_BIN (${process.env.PG_BIN})`);
  }
  const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
  if (which.status === 0 && which.stdout.trim()) return which.stdout.trim().split(/\r?\n/)[0];
  const root = 'C:\\Program Files\\PostgreSQL';
  if (process.platform === 'win32' && existsSync(root)) {
    const versions = readdirSync(root).filter((v) => /^\d+$/.test(v)).sort((a, b) => Number(b) - Number(a));
    for (const v of versions) {
      const p = join(root, v, 'bin', exe);
      if (existsSync(p)) return p;
    }
  }
  throw new Error(`${name} not found: install the PostgreSQL client tools or set PG_BIN to their folder`);
}

export function pgEnv(db, database = db.database) {
  return { ...process.env, PGHOST: db.host, PGPORT: db.port, PGUSER: db.user, PGPASSWORD: db.password, PGDATABASE: database, PGSSLMODE: db.ssl ? 'require' : 'prefer' };
}

/** Runs a tool and throws with its stderr when it fails. */
export function run(tool, args, env) {
  const r = spawnSync(tool, args, { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${tool.split(/[\\/]/).pop()} failed (exit ${r.status}):\n${(r.stderr || r.stdout).trim().slice(0, 2000)}`);
  return r.stdout;
}

/** A one-line query through psql (tuples only, unaligned). */
export function psql(db, sql, database) {
  return run(pgTool('psql'), ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', sql], pgEnv(db, database)).replace(/\r/g, '').trim();
}

/** Row counts of every table in the schema, by table name. */
export function tableCounts(db, database) {
  const tables = psql(db, `SELECT tablename FROM pg_tables WHERE schemaname = '${db.schema}' ORDER BY 1`, database).split('\n').filter(Boolean);
  if (!tables.length) return {};
  const sql = tables.map((t) => `SELECT '${t}', count(*) FROM "${db.schema}"."${t}"`).join(' UNION ALL ');
  return Object.fromEntries(
    psql(db, sql, database)
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const [t, n] = l.split('|');
        return [t, Number(n)];
      }),
  );
}
