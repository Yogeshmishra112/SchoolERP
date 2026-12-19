import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { env } from '../../config/env.js';
import { Membership } from '../../modules/auth/entities/membership.entity.js';
import { User } from '../../modules/auth/entities/user.entity.js';
import { School } from '../../modules/platform/entities/school.entity.js';
import { AcademicSession } from '../../modules/sessions/entities/academic-session.entity.js';
import { AuthGuard } from './auth.guard.js';
import { PermissionsGuard } from './permissions.guard.js';
import { IpThrottlerGuard } from './throttler.guard.js';
import { TokenService } from './token.service.js';

/** Guards run in this order: rate limit → identity + scope → permissions. */
@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: env.JWT_ACCESS_SECRET,
      signOptions: { algorithm: 'HS256', expiresIn: env.JWT_ACCESS_TTL_SECONDS, issuer: 'school-api', audience: 'school-ui' },
      verifyOptions: { algorithms: ['HS256'], issuer: 'school-api', audience: 'school-ui' },
    }),
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: env.RATE_LIMIT_PER_MINUTE }] }),
    TypeOrmModule.forFeature([User, Membership, School, AcademicSession]),
  ],
  providers: [
    TokenService,
    { provide: APP_GUARD, useClass: IpThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  exports: [TokenService],
})
export class SecurityModule {}
