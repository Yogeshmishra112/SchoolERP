import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { RequestContext, type Actor } from '../../core/context/request-context.js';
import type { Permission } from './permissions.js';

export const IS_PUBLIC = 'auth:public';
export const IS_PLATFORM = 'auth:platform';
export const NO_SCHOOL = 'auth:no-school';
export const PERMISSIONS = 'auth:permissions';
export const ALLOW_PASSWORD_CHANGE = 'auth:allow-password-change';

/** No sign-in needed (login, refresh, health). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Super admin (vendor) only. Platform routes never read a school scope. */
export const Platform = () => SetMetadata(IS_PLATFORM, true);

/** Signed in, but no school picked yet (/auth/me, /auth/schools, /auth/select-school). */
export const NoSchool = () => SetMetadata(NO_SCHOOL, true);

/** All listed permissions are needed. Admin and super admin pass every check. */
export const RequirePermissions = (...permissions: Permission[]) => SetMetadata(PERMISSIONS, permissions);

/** Reachable while the account must still change its password. */
export const AllowDuringPasswordChange = () => SetMetadata(ALLOW_PASSWORD_CHANGE, true);

export const CurrentActor = createParamDecorator((_: unknown, _ctx: ExecutionContext): Actor => RequestContext.actor());
