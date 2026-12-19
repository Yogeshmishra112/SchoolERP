import { createHmac } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/** Fills {name}, {class}, {father}, {school} and any other key given; unknown placeholders stay as typed. */
export function personalize(template: string, vars: Record<string, string | null | undefined>) {
  return template.replace(/\{(\w+)\}/g, (all, key: string) => {
    const v = vars[key];
    return v === undefined ? all : (v ?? '');
  });
}

// The GSM 03.38 basic set plus its extension table (extension characters count twice).
const GSM = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
const GSM_EXT = /[\^{}\\[~\]|€]/g;

/** SMS parts a text takes: 160/153 characters in plain English, 70/67 when it has Hindi or emoji. */
export function smsParts(text: string): { unicode: boolean; length: number; parts: number } {
  if (!text) return { unicode: false, length: 0, parts: 0 };
  const unicode = !GSM.test(text);
  // UCS-2 counts UTF-16 units, so an emoji takes two.
  const length = unicode ? text.length : text.length + (text.match(GSM_EXT)?.length ?? 0);
  const [single, multi] = unicode ? [70, 67] : [160, 153];
  return { unicode, length, parts: length <= single ? 1 : Math.ceil(length / multi) };
}

/** A gateway URL the school may use: https, or http to this machine while developing. */
export function webhookUrlProblem(url: string, production: boolean): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'Enter a full URL, like https://sms.example.com/send';
  }
  if (u.username || u.password) return 'Do not put a user name or password in the URL; use the secret';
  if (u.protocol === 'https:') return null;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol === 'http:' && local && !production) return null;
  return 'The gateway URL must start with https://';
}

/**
 * True for addresses inside a private network or this machine: loopback, RFC 1918, link-local
 * (cloud metadata lives at 169.254.169.254), carrier-grade NAT, unique-local IPv6 and the like.
 */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x.startsWith('::ffff:')) return isPrivateAddress(x.slice(7));
    return x === '::' || x === '::1' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('ff');
  }
  return true;
}

/**
 * In production a school's gateway must be on the public internet: a URL that resolves to a
 * private or local address is refused, so the "test" button cannot be used to probe the
 * server's own network. Checked again right before each send (the DNS answer can change).
 */
export async function webhookHostProblem(url: string, production: boolean, resolve: (host: string) => Promise<string[]> = defaultResolve): Promise<string | null> {
  if (!production) return null;
  let host: string;
  try {
    host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return 'Enter a full URL, like https://sms.example.com/send';
  }
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : await resolve(host);
  } catch {
    return `Could not find ${host}. Check the gateway URL.`;
  }
  if (!addresses.length || addresses.some(isPrivateAddress)) return 'The gateway must be a public internet address, not a private or local one';
  return null;
}

const defaultResolve = async (host: string) => (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);

/** The value of the X-Signature header: sha256=<hex HMAC of the exact body>. */
export function sign(secret: string, body: string) {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

/** Indian mobile in E.164, for the gateway. */
export const e164 = (mobile: string) => `+91${mobile.replace(/\D/g, '').slice(-10)}`;

/** One message per number and text: siblings sharing a phone get one message unless their texts differ. */
export function dedupe<T extends { mobile: string; body: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = `${r.mobile}\u0000${r.body}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Runs tasks with at most `limit` at a time, keeping order. */
export async function pool<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = Array.from({ length: items.length });
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await run(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** A file we keep: PDF, PNG or JPEG, told by its first bytes, not by its name. */
export function sniffFile(data: Buffer): 'application/pdf' | 'image/png' | 'image/jpeg' | null {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (data[0] === 0x89 && data.subarray(1, 4).toString('latin1') === 'PNG') return 'image/png';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  return null;
}
