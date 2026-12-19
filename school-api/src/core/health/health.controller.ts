import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { Public } from '../../common/auth/decorators.js';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const startedAt = Date.now();
/** Migrations shipped in this build, by the timestamp each file name starts with. */
const shipped = readdirSync(join(import.meta.dirname, '../database/migrations'))
  .filter((f) => /^\d+-.*\.js$/.test(f))
  .map((f) => Number(f.split('-')[0]));
const version = process.env.APP_VERSION || process.env.npm_package_version || 'dev';

/**
 * Probes for the load balancer and an uptime monitor:
 * - GET /health/live: the process answers (never touches the database).
 * - GET /health and /health/ready: the database answers and every migration in this build has been applied.
 */
@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get('live')
  live() {
    return { status: 'ok', version, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) };
  }

  @Get()
  check() {
    return this.ready();
  }

  @Get('ready')
  async ready() {
    let applied: Set<string>;
    try {
      const schema = this.dataSource.driver.schema ?? 'public';
      const rows: Array<{ timestamp: string }> = await this.dataSource.query(`SELECT timestamp FROM "${schema}"."schema_migrations"`);
      applied = new Set(rows.map((r) => String(r.timestamp)));
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
    const pending = shipped.filter((t) => !applied.has(String(t)));
    if (pending.length) throw new ServiceUnavailableException(`${pending.length} database migration(s) not applied: run npm run migration:run`);
    return { status: 'ok', database: 'up', migrations: applied.size, version, time: new Date().toISOString() };
  }
}
