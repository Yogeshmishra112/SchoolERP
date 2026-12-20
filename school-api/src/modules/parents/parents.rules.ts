import { randomInt } from 'node:crypto';

/**
 * An Indian mobile number as 10 digits, or null when the value cannot be one. Spaces, dashes and a
 * leading +91 / 91 / 0 are dropped, so "+91 98765-43210" and "09876543210" are the same family.
 */
export function normalizeMobile(value: string | null | undefined): string | null {
  const digits = (value ?? '').replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(ten) && !/^(\d)\1{9}$/.test(ten) ? ten : null;
}

export interface FamilyStudent {
  id: string;
  mobile: string | null;
}

/** Students grouped by their mobile number (one login per number), plus those with no usable number. */
export function groupFamilies<T extends FamilyStudent>(students: T[]): { families: Map<string, T[]>; withoutMobile: T[] } {
  const families = new Map<string, T[]>();
  const withoutMobile: T[] = [];
  for (const s of students) {
    const mobile = normalizeMobile(s.mobile);
    if (!mobile) withoutMobile.push(s);
    else families.set(mobile, [...(families.get(mobile) ?? []), s]);
  }
  return { families, withoutMobile };
}

/** No 0/O, 1/I/L: a temporary password is read off a slip and typed on a phone. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TEMP_PASSWORD_LENGTH = 8;

/** A random one-time password, e.g. "K7MP4RQX" (about 40 bits). */
export function temporaryPassword(): string {
  let out = '';
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** How a typed temporary password is compared: case, spaces and dashes do not matter ("k7mp-4rqx" works). */
export function normalizeTemporaryPassword(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

/** A cookie-safe form of the school code, so each school's parent app keeps its own sign-in on one phone. */
export function cookieSuffix(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'school';
}

/** The parent app's name on the phone: the school's short name, else its initials ("Greenfield Public School" → "GPS"). */
export function appName(shortName: string | null | undefined, name: string): string {
  const short = shortName?.trim();
  if (short) return short.slice(0, 20);
  const initials = name
    .split(/[\s.&-]+/)
    .filter((w) => w && !/^(of|the|and)$/i.test(w))
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (initials || name).slice(0, 6);
}
