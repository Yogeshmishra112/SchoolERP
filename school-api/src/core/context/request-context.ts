import { AsyncLocalStorage } from 'node:async_hooks';
import type { EntityManager } from 'typeorm';
import type { Permission, Role } from '../../common/auth/permissions.js';
import { AppError } from '../../common/errors/app-error.js';
import { HttpStatus } from '@nestjs/common';

export interface Actor {
  userId: string;
  name: string;
  isSuperAdmin: boolean;
  role: Role | null;
  permissions: ReadonlySet<Permission>;
  membershipId: string | null;
  staffId: string | null;
}

export interface ContextStore {
  requestId: string;
  ip: string;
  actor: Actor | null;
  schoolId: string | null;
  sessionId: string | null;
  /** The signed-in parent app account, on parent routes only (see ParentGuard). */
  parentId?: string | null;
  /** Set by TransactionService so nested repositories join the open transaction. */
  manager: EntityManager | null;
}

const storage = new AsyncLocalStorage<ContextStore>();

/** Per-request state without request-scoped providers. */
export const RequestContext = {
  run<T>(store: ContextStore, fn: () => T): T {
    return storage.run(store, fn);
  },
  get(): ContextStore | undefined {
    return storage.getStore();
  },
  require(): ContextStore {
    const store = storage.getStore();
    if (!store) throw new Error('RequestContext used outside a request');
    return store;
  },
  actor(): Actor {
    const actor = storage.getStore()?.actor;
    if (!actor) throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in again');
    return actor;
  },
  /** Throws loudly when a school-scoped query runs without a school. */
  schoolId(): string {
    const id = storage.getStore()?.schoolId;
    if (!id) throw new AppError(HttpStatus.FORBIDDEN, 'SCHOOL_REQUIRED', 'Pick a school first');
    return id;
  },
  sessionId(): string {
    const id = storage.getStore()?.sessionId;
    if (!id) throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'BUSINESS_RULE', 'This school has no active academic session');
    return id;
  },
};
