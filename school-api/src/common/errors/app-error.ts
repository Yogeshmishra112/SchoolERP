import { HttpException, HttpStatus } from '@nestjs/common';

/** Stable machine-readable codes; the UI switches on these, never on messages. */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'TOKEN_EXPIRED'
  | 'FORBIDDEN'
  | 'SCHOOL_REQUIRED'
  | 'SCHOOL_SUSPENDED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly details: unknown[] = [],
  ) {
    super({ code, message, details }, status);
  }
}

export const NotFound = (entity: string) => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${entity} not found`);
export const Conflict = (message: string) => new AppError(HttpStatus.CONFLICT, 'CONFLICT', message);
export const RuleViolation = (message: string, details: unknown[] = []) =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'BUSINESS_RULE', message, details);
export const Forbidden = (message = 'You do not have permission to do this') => new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', message);
export const Unauthenticated = (message = 'Sign in again', code: ErrorCode = 'UNAUTHENTICATED') =>
  new AppError(HttpStatus.UNAUTHORIZED, code, message);
