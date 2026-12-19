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

/** Signs and verifies short-lived access tokens (HS256, issuer and audience pinned). */
@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  sign(claims: Omit<AccessClaims, 'typ'>): { accessToken: string; expiresIn: number } {
    const accessToken = this.jwt.sign({ ...claims, typ: 'access' } satisfies AccessClaims);
    return { accessToken, expiresIn: env.JWT_ACCESS_TTL_SECONDS };
  }

  verify(token: string): AccessClaims {
    try {
      const claims = this.jwt.verify<AccessClaims>(token);
      if (claims.typ !== 'access' || typeof claims.sub !== 'string') throw new Error('wrong token type');
      return claims;
    } catch (err) {
      const expired = err instanceof Error && err.name === 'TokenExpiredError';
      throw Unauthenticated(expired ? 'Session expired' : 'Sign in again', expired ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED');
    }
  }
}
