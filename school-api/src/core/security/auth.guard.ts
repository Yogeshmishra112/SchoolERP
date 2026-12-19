import { HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { ALLOW_PASSWORD_CHANGE, IS_PLATFORM, IS_PUBLIC, NO_SCHOOL } from '../../common/auth/decorators.js';
import { ALL_PERMISSIONS, isPermission, type Permission } from '../../common/auth/permissions.js';
import { AppError, Forbidden, Unauthenticated } from '../../common/errors/app-error.js';
import { Membership } from '../../modules/auth/entities/membership.entity.js';
import { User } from '../../modules/auth/entities/user.entity.js';
import { School } from '../../modules/platform/entities/school.entity.js';
import { AcademicSession } from '../../modules/sessions/entities/academic-session.entity.js';
import { RequestContext } from '../context/request-context.js';
import { TokenService } from './token.service.js';

const SESSION_HEADER = /^[0-9a-f-]{36}$/i;

/**
 * One guard for identity and scope: verifies the bearer token, reloads the user (so a
 * disabled account or changed role applies at once), then pins school and session.
 * Billing never blocks; only a suspended or inactive school does.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Membership) private readonly memberships: Repository<Membership>,
    @InjectRepository(School) private readonly schools: Repository<School>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const header = req.header('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw Unauthenticated();
    const claims = this.tokens.verify(token);

    const user = await this.users.findOne({ where: { id: claims.sub }, select: { id: true, name: true, active: true, isSuperAdmin: true, mustChangePassword: true } });
    if (!user || !user.active) throw Unauthenticated();

    if (user.mustChangePassword && !this.reflector.getAllAndOverride<boolean>(ALLOW_PASSWORD_CHANGE, targets)) {
      throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Change your password to continue');
    }

    const store = RequestContext.require();
    const platformRoute = this.reflector.getAllAndOverride<boolean>(IS_PLATFORM, targets);

    if (user.isSuperAdmin) {
      store.actor = { userId: user.id, name: user.name, isSuperAdmin: true, role: null, permissions: new Set(ALL_PERMISSIONS), membershipId: null, staffId: null };
      if (platformRoute || this.reflector.getAllAndOverride<boolean>(NO_SCHOOL, targets)) return true;
      throw Forbidden('The super admin works from the platform area');
    }
    if (platformRoute) throw Forbidden('Super admin only');

    if (!claims.tid) {
      store.actor = { userId: user.id, name: user.name, isSuperAdmin: false, role: null, permissions: new Set(), membershipId: null, staffId: null };
      if (this.reflector.getAllAndOverride<boolean>(NO_SCHOOL, targets)) return true;
      throw new AppError(HttpStatus.FORBIDDEN, 'SCHOOL_REQUIRED', 'Pick a school first');
    }

    const [membership, school] = await Promise.all([
      this.memberships.findOne({ where: { userId: user.id, schoolId: claims.tid } }),
      this.schools.findOne({ where: { id: claims.tid }, select: { id: true, status: true } }),
    ]);
    if (!membership || !membership.active || !school) throw Unauthenticated('Your access to this school has ended');
    // A suspended school's users may still load /auth/me and switch school (NoSchool routes),
    // so the UI can explain why the school is blocked; every school route is refused.
    const schoolless = this.reflector.getAllAndOverride<boolean>(NO_SCHOOL, targets);
    if (school.status !== 'active' && !schoolless) {
      throw new AppError(HttpStatus.FORBIDDEN, 'SCHOOL_SUSPENDED', 'This school is suspended. Contact SchoolERP support.');
    }

    const permissions: Permission[] = membership.role === 'admin' ? ALL_PERMISSIONS : membership.permissions.filter(isPermission);
    store.actor = {
      userId: user.id,
      name: user.name,
      isSuperAdmin: false,
      role: membership.role,
      permissions: new Set(permissions),
      membershipId: membership.id,
      staffId: membership.staffId,
    };
    store.schoolId = school.id;
    store.sessionId = await this.resolveSession(school.id, req.header('x-session-id'));
    return true;
  }

  /** The header's session when it belongs to this school, else the active one. */
  private async resolveSession(schoolId: string, header: string | undefined): Promise<string | null> {
    if (header && SESSION_HEADER.test(header)) {
      const found = await this.sessions.findOne({ where: { id: header, schoolId }, select: { id: true } });
      if (found) return found.id;
    }
    const active = await this.sessions.findOne({ where: { schoolId, active: true }, select: { id: true } });
    return active?.id ?? null;
  }
}
