import { describe, expect, it } from 'vitest';
import { productionProblems, type Env } from './env.js';

// env.ts reads the developer's .env on import; these tests only use the pure check.
const base = {
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: 'q'.repeat(48),
  CORS_ORIGINS: ['https://erp.example-school.in'],
  DATABASE_URL: 'postgresql://erp_app:Xk29-long-random@db.internal:5432/schoolerp',
  ALERT_WEBHOOK_URL: undefined,
} as unknown as Env;

describe('productionProblems', () => {
  it('accepts a proper production setup', () => {
    expect(productionProblems(base)).toEqual([]);
  });

  it('refuses the development secret, http origins, default DB passwords and an http alert hook', () => {
    const problems = productionProblems({
      ...base,
      JWT_ACCESS_SECRET: 'dev-only-change-me-dev-only-change-me-0123456789',
      CORS_ORIGINS: ['http://localhost:3000', 'https://erp.example-school.in'],
      DATABASE_URL: 'postgresql://schoolerp:schoolerp@localhost:5432/schoolerp',
      ALERT_WEBHOOK_URL: 'http://hooks.example.com/x',
    });
    expect(problems).toHaveLength(4);
    expect(problems[1]).toContain('http://localhost:3000');
  });
});
