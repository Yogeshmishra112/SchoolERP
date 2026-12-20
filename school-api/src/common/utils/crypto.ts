import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const scrypt = (password: string, salt: Buffer, keylen: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, options, (err, key) => (err ? reject(err) : resolve(key))));

/** scrypt N=2^15 r=8 p=1 → ~32 MiB and ~50–100 ms per hash. Stored as `scrypt$N$r$p$salt$hash`. */
const PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, PARAMS);
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

// Checked when the account does not exist, so a miss costs the same time as a wrong password.
const DUMMY_HASH = 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA$' + 'A'.repeat(86);

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [algo, n, r, p, saltB64, keyB64] = (stored ?? DUMMY_HASH).split('$');
  if (algo !== 'scrypt' || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, 'base64url');
  const actual = await scrypt(password.normalize('NFKC'), Buffer.from(saltB64, 'base64url'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: PARAMS.maxmem,
  });
  return stored != null && actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** 256-bit URL-safe random token (refresh tokens, invitation codes). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * A lighter scrypt (N=2^12, ~5 ms) for one-time passwords the office issues in bulk, so creating a whole
 * school's parent logins takes seconds, not minutes. Safe because those passwords are random (~40 bits) and
 * must be replaced at first sign-in, which stores the parent's own password with the full cost above.
 * verifyPassword reads the cost from the stored value, so both kinds check the same way.
 */
const TEMP_PARAMS = { N: 2 ** 12, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashTemporaryPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, TEMP_PARAMS);
  return ['scrypt', TEMP_PARAMS.N, TEMP_PARAMS.r, TEMP_PARAMS.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}
