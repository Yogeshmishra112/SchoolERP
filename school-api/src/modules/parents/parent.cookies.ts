import type { CookieOptions, Request, Response } from 'express';
import { isProd } from '../../config/env.js';
import { cookieSuffix } from './parents.rules.js';

/** Parents stay signed in on their phone for 30 days of not opening the app; each use renews it. */
export const PARENT_REFRESH_DAYS = 30;

/**
 * One cookie per school (its code in the name), so a phone with two schools' parent apps keeps both
 * sign-ins, and the staff app's cookie is never touched.
 */
const name = (code: string) => `${isProd ? '__Host-' : ''}serp_prt_${cookieSuffix(code)}`;

const options = (): CookieOptions => ({
  httpOnly: true,
  secure: isProd,
  sameSite: 'strict',
  // __Host- cookies must use path "/"; in dev keep it on the parent routes only.
  path: isProd ? '/' : '/api/v1/parent',
  maxAge: PARENT_REFRESH_DAYS * 86_400_000,
});

export const setParentCookie = (res: Response, code: string, token: string) => res.cookie(name(code), token, options());
export const clearParentCookie = (res: Response, code: string) => res.clearCookie(name(code), { ...options(), maxAge: undefined });
export const readParentCookie = (req: Request, code: string): string | undefined => (req.cookies as Record<string, string> | undefined)?.[name(code)];
