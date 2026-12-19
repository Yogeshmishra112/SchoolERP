// Starts a local PostgreSQL 17 without Docker (dev only). Data lives in ./.pgdata.
// Usage: npm run db:local   (Ctrl+C stops it)
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';

const dataDir = new URL('../.pgdata', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: 'schoolerp', password: 'schoolerp', port: 5432, persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'] });

const fresh = !existsSync(`${dataDir}/PG_VERSION`);
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase('schoolerp');
console.log('PostgreSQL 17 ready on postgresql://schoolerp:schoolerp@localhost:5432/schoolerp');

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
