import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv({ quiet: true });

/** Every setting the API reads. Invalid or weak values stop the process at boot. */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  DATABASE_URL: z.string().url(),
  /** Postgres schema that holds every table. Created if missing. */
  DATABASE_SCHEMA: z
    .string()
    .regex(/^[a-z_][a-z0-9_]{0,62}$/, 'DATABASE_SCHEMA must be lower-case letters, digits and _')
    .default('public'),
  DATABASE_SSL: z.stringbool().default(false),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  LOGIN_MAX_FAILURES: z.coerce.number().int().min(3).max(20).default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(10).default(300),
  TRUST_PROXY: z.stringbool().default(false),
  SWAGGER: z.stringbool().default(true),
  /** json: one JSON object per log line on stdout, for a log collector. pretty: coloured text for a terminal. */
  LOG_FORMAT: z.enum(['pretty', 'json']).optional(),
  /** Requests slower than this are logged as warnings (0 turns it off). */
  SLOW_REQUEST_MS: z.coerce.number().int().min(0).default(3000),
  /** Optional: unexpected errors (HTTP 500) are POSTed here as JSON, at most one per kind every 10 minutes. */
  ALERT_WEBHOOK_URL: z.url({ protocol: /^https?$/ }).optional().or(z.literal('').transform(() => undefined)),
});

export type Env = z.infer<typeof envSchema>;

function parse(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    // eslint-disable-next-line no-console
    console.error(`Invalid environment configuration:\n${lines}`);
    process.exit(1);
  }
  if (result.data.NODE_ENV === 'production') {
    const problems = productionProblems(result.data);
    if (problems.length) {
      console.error(`Refusing to start in production:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
      process.exit(1);
    }
  }
  return result.data;
}

/** Settings that are fine on a laptop but unsafe for a real school. Exported for the unit test. */
export function productionProblems(e: Env): string[] {
  const problems: string[] = [];
  if (/change-me|dev-only/i.test(e.JWT_ACCESS_SECRET)) problems.push('JWT_ACCESS_SECRET is the development placeholder: generate a new one');
  const local = e.CORS_ORIGINS.filter((o) => !o.startsWith('https://'));
  if (local.length) problems.push(`CORS_ORIGINS must be https addresses of the school web app (not ${local.join(', ')})`);
  if (/\/\/[^:@/]+:(schoolerp|postgres|password)@/i.test(e.DATABASE_URL)) problems.push('DATABASE_URL uses a default database password');
  if (e.ALERT_WEBHOOK_URL && !e.ALERT_WEBHOOK_URL.startsWith('https://')) problems.push('ALERT_WEBHOOK_URL must be https');
  return problems;
}

export const env: Env = parse();
export const isProd = env.NODE_ENV === 'production';
export const logJson = (env.LOG_FORMAT ?? (isProd ? 'json' : 'pretty')) === 'json';
