import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { env } from '../../config/env.js';
import { Unauthenticated } from '../../common/errors/app-error.js';

export interface AccessClaims {
  sub: string;
  /** Picked school, when there is one. */
  tid?: string;
  sa?: boolean;
  typ: 'access';
}

/** A parent app sign-in: the parent account and its school. Staff routes refuse it (`typ` differs). */
export interface ParentClaims {
  sub: string;
  tid: string;
  typ: 'parent';
}

/** Signs and verifies short-lived access tokens (HS256, issuer and audience pinned). */
@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  sign(claims: Omit<AccessClaims, 'typ'>): { accessToken: string; expiresIn: number } {
    const accessToken = this.jwt.sign({ ...claims, typ: 'access' } satisfies AccessClaims);
    return { accessToken, expiresIn: env.JWT_ACCESS_TTL_SECONDS };
  }

  verify(token: string): AccessClaims {
    return this.check<AccessClaims>(token, 'access');
  }

  signParent(claims: Omit<ParentClaims, 'typ'>): { accessToken: string; expiresIn: number } {
    const accessToken = this.jwt.sign({ ...claims, typ: 'parent' } satisfies ParentClaims);
    return { accessToken, expiresIn: env.JWT_ACCESS_TTL_SECONDS };
  }

  verifyParent(token: string): ParentClaims {
    const claims = this.check<ParentClaims>(token, 'parent');
    if (typeof claims.tid !== 'string') throw Unauthenticated('Sign in again');
    return claims;
  }

  private check<T extends { sub: string; typ: string }>(token: string, typ: T['typ']): T {
    try {
      const claims = this.jwt.verify<T>(token);
      if (claims.typ !== typ || typeof claims.sub !== 'string') throw new Error('wrong token type');
      return claims;
    } catch (err) {
      const expired = err instanceof Error && err.name === 'TokenExpiredError';
      throw Unauthenticated(expired ? 'Session expired' : 'Sign in again', expired ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED');
    }
  }
}
