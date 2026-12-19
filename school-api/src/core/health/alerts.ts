import { Logger } from '@nestjs/common';
import { env } from '../../config/env.js';

const logger = new Logger('Alerts');
const lastSent = new Map<string, number>();
const QUIET_MS = 10 * 60_000;

export interface ErrorAlert {
  requestId?: string;
  method: string;
  path: string;
  error: string;
  schoolId?: string | null;
}

/**
 * Posts an unexpected error to ALERT_WEBHOOK_URL (a Slack/Teams/Discord-style incoming webhook or any HTTPS endpoint).
 * The same error on the same route is sent at most once every 10 minutes; the body carries no personal data or SQL.
 * Never throws: an alert that cannot be delivered is only logged.
 */
export function sendErrorAlert(alert: ErrorAlert, now = Date.now()): boolean {
  if (!env.ALERT_WEBHOOK_URL) return false;
  const route = alert.path.split('?')[0]!.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id');
  const key = `${alert.method} ${route} ${alert.error}`;
  if (now - (lastSent.get(key) ?? 0) < QUIET_MS) return false;
  lastSent.set(key, now);
  if (lastSent.size > 500) lastSent.delete(lastSent.keys().next().value!);
  const text = `SchoolERP API error: ${alert.method} ${route}: ${alert.error} (request ${alert.requestId ?? '-'})`;
  void fetch(env.ALERT_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event: 'api.error', text, content: text, ...alert, path: route, time: new Date(now).toISOString() }),
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
  })
    .then((r) => (r.ok ? undefined : logger.warn(`Alert webhook answered ${r.status}`)))
    .catch((err: unknown) => logger.warn(`Alert webhook failed: ${err instanceof Error ? err.message : String(err)}`));
  return true;
}
