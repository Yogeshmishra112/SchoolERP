import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC, PERMISSIONS } from '../../common/auth/decorators.js';
import type { Permission } from '../../common/auth/permissions.js';
import { Forbidden } from '../../common/errors/app-error.js';
import { RequestContext } from '../context/request-context.js';

/** Checks @RequirePermissions. Admin and super admin carry every permission. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const needed = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS, targets);
    if (!needed?.length) return true;
    const actor = RequestContext.actor();
    if (!needed.every((p) => actor.permissions.has(p))) throw Forbidden();
    return true;
  }
}
