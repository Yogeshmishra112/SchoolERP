import { HttpStatus, Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { AppError, Unauthenticated } from '../../common/errors/app-error.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TokenService } from '../../core/security/token.service.js';
import { School } from '../platform/entities/school.entity.js';
import { ParentAccount } from './entities/parent.entities.js';

const PARENT_PASSWORD_CHANGE = 'parent:allow-password-change';
/** Reachable while the parent still has the office's temporary password. */
export const ParentPasswordChange = () => SetMetadata(PARENT_PASSWORD_CHANGE, true);

/**
 * Parent app routes (marked @Public so the staff guard steps aside): a parent token, an active
 * account, and an active school whose code matches the address the parent app was opened at.
 * Puts the school and the parent on the request context; nothing else from staff is set.
 */
@Injectable()
export class ParentGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    @InjectRepository(ParentAccount) private readonly parents: Repository<ParentAccount>,
    @InjectRepository(School) private readonly schools: Repository<School>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const [scheme, token] = (req.header('authorization') ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw Unauthenticated();
    const claims = this.tokens.verifyParent(token);

    const [parent, school] = await Promise.all([
      this.parents.findOne({ where: { id: claims.sub, schoolId: claims.tid }, select: { id: true, name: true, active: true, mustChangePassword: true, schoolId: true } }),
      this.schools.findOne({ where: { id: claims.tid }, select: { id: true, code: true, status: true } }),
    ]);
    if (!parent || !parent.active || !school) throw Unauthenticated('Your sign-in has ended. Sign in again.');
    const code = req.params['code'];
    if (typeof code === 'string' && code.toLowerCase() !== school.code.toLowerCase()) throw Unauthenticated('Sign in again');
    if (school.status !== 'active') throw new AppError(HttpStatus.FORBIDDEN, 'SCHOOL_SUSPENDED', 'The parent app is not available right now. Contact the school.');
    const targets = [context.getHandler(), context.getClass()];
    if (parent.mustChangePassword && !this.reflector.getAllAndOverride<boolean>(PARENT_PASSWORD_CHANGE, targets)) {
      throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Set your own password to continue');
    }

    const store = RequestContext.require();
    store.schoolId = school.id;
    store.parentId = parent.id;
    // A minimal actor so shared code (audit) can name who acted; parents carry no permissions.
    store.actor = { userId: parent.id, name: parent.name, isSuperAdmin: false, role: null, permissions: new Set(), membershipId: null, staffId: null };
    return true;
  }
}
