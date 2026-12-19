import { Injectable, Logger } from '@nestjs/common';
import { newId } from '../../common/utils/id.js';
import { RequestContext } from '../context/request-context.js';
import { TransactionService } from '../database/transaction.service.js';
import { AuditLog } from './audit-log.entity.js';

const SECRET_KEYS = /password|token|secret|aadhaar/i;

/** Writes an audit row inside the caller's transaction. Never stores secrets. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');

  constructor(private readonly tx: TransactionService) {}

  async record(action: string, entity: string, entityId: string | null, data: Record<string, unknown> = {}, schoolId?: string | null) {
    const ctx = RequestContext.get();
    const clean = Object.fromEntries(Object.entries(data).filter(([k]) => !SECRET_KEYS.test(k)));
    try {
      await this.tx.manager().getRepository(AuditLog).insert({
        id: newId(),
        schoolId: schoolId === undefined ? (ctx?.schoolId ?? null) : schoolId,
        userId: ctx?.actor?.userId ?? null,
        action,
        entity,
        entityId,
        data: clean as never,
        ip: ctx?.ip ?? null,
        requestId: ctx?.requestId ?? null,
      });
    } catch (err) {
      // Audit must not break the business write it describes outside a transaction.
      this.logger.error(err);
      if (ctx?.manager) throw err;
    }
  }
}
