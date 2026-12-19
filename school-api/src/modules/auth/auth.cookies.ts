import type { CookieOptions, Request, Response } from 'express';
import { env, isProd } from '../../config/env.js';
import { AppError } from '../../common/errors/app-error.js';
import { HttpStatus } from '@nestjs/common';

export const REFRESH_COOKIE = isProd ? '__Host-serp_rt' : 'serp_rt';

const options = (): CookieOptions => ({
  httpOnly: true,
  secure: isProd,
  sameSite: 'strict',
  // __Host- cookies must use path "/"; in dev keep it on the auth routes only.
  path: isProd ? '/' : '/api/v1/auth',
  maxAge: env.REFRESH_TTL_DAYS * 86_400_000,
});

export const setRefreshCookie = (res: Response, token: string) => res.cookie(REFRESH_COOKIE, token, options());
export const clearRefreshCookie = (res: Response) => res.clearCookie(REFRESH_COOKIE, { ...options(), maxAge: undefined });
export const readRefreshCookie = (req: Request): string | undefined => (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];

/**
 * Cookie-authenticated routes also need this header. A cross-site form cannot set it, and a
 * cross-origin fetch that sets it needs a CORS preflight our allow-list refuses.
 */
export function assertCsrfHeader(req: Request) {
  if (req.header('x-requested-with') !== 'schoolerp') {
    throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Missing request header');
  }
}
