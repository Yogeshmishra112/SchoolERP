import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { RequestContext } from './request-context.js';

const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Opens the per-request store and echoes a request id for tracing. */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const incoming = req.header('x-request-id');
    const requestId = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('x-request-id', requestId);
    RequestContext.run({ requestId, ip: req.ip ?? '', actor: null, schoolId: null, sessionId: null, manager: null }, next);
  }
}
