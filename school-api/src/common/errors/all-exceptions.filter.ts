import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger, type ExceptionFilter } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { RequestContext } from '../../core/context/request-context.js';
import { sendErrorAlert } from '../../core/health/alerts.js';
import { AppError, type ErrorCode } from './app-error.js';

interface ErrorBody {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details: unknown[];
  requestId: string | undefined;
  timestamp: string;
  path: string;
}

/** One error shape for every failure. Stack traces and SQL never reach the client. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const { statusCode, code, message, details } = this.describe(exception);

    if (statusCode >= 500) {
      const ctx = RequestContext.get();
      this.logger.error({ requestId: ctx?.requestId, path: req.originalUrl, err: exception });
      const error = exception instanceof Error ? `${exception.name}: ${exception.message}`.slice(0, 200) : 'Unknown error';
      // SQL errors can quote row values, so only their class name goes to the webhook.
      sendErrorAlert({ requestId: ctx?.requestId, method: req.method, path: req.originalUrl, error: exception instanceof QueryFailedError ? 'Database query failed' : error, schoolId: ctx?.schoolId });
    }

    const body: ErrorBody = {
      statusCode,
      code,
      message,
      details,
      requestId: RequestContext.get()?.requestId,
      timestamp: new Date().toISOString(),
      path: req.originalUrl.split('?')[0] ?? req.originalUrl,
    };
    res.status(statusCode).json(body);
  }

  private describe(exception: unknown): Pick<ErrorBody, 'statusCode' | 'code' | 'message' | 'details'> {
    if (exception instanceof AppError) {
      return { statusCode: exception.getStatus(), code: exception.code, message: exception.message, details: exception.details };
    }
    if (exception instanceof ThrottlerException) {
      return { statusCode: 429, code: 'RATE_LIMITED', message: 'Too many requests. Try again in a minute.', details: [] };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse() as string | { message?: string | string[] };
      const raw = typeof response === 'string' ? response : response.message;
      const messages = Array.isArray(raw) ? raw : [raw ?? exception.message];
      // Body parser failures: say what happened in plain words, without the parser's internals.
      if (status === HttpStatus.BAD_REQUEST && messages.some((m) => typeof m === 'string' && /JSON/.test(m))) {
        return { statusCode: 400, code: 'BAD_REQUEST', message: 'The request could not be read (invalid JSON).', details: [] };
      }
      if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
        return { statusCode: 413, code: 'BAD_REQUEST', message: 'What was sent is too large. Use a smaller file or fewer rows at a time.', details: [] };
      }
      if (status === HttpStatus.BAD_REQUEST) {
        return { statusCode: 400, code: 'VALIDATION_FAILED', message: 'Some fields are invalid', details: messages };
      }
      const code: ErrorCode =
        status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : status === 409 ? 'CONFLICT' : status === 413 ? 'BAD_REQUEST' : 'BAD_REQUEST';
      return { statusCode: status, code, message: messages[0] ?? 'Request failed', details: [] };
    }
    if (exception instanceof QueryFailedError) {
      const pg = exception.driverError as { code?: string; detail?: string };
      if (pg?.code === '23505') return { statusCode: 409, code: 'CONFLICT', message: 'A record with these details already exists', details: [] };
      if (pg?.code === '23503') return { statusCode: 422, code: 'BUSINESS_RULE', message: 'A linked record is missing or still in use', details: [] };
      if (pg?.code === '22P02') return { statusCode: 400, code: 'VALIDATION_FAILED', message: 'Invalid identifier', details: [] };
    }
    return { statusCode: 500, code: 'INTERNAL', message: 'Something went wrong. Try again.', details: [] };
  }
}
