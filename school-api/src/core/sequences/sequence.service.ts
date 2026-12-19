import { Injectable } from '@nestjs/common';
import { TransactionService } from '../database/transaction.service.js';

/** Next number for a document. One atomic upsert, so concurrent requests never collide. */
@Injectable()
export class SequenceService {
  constructor(private readonly tx: TransactionService) {}

  async next(scope: string, key: string): Promise<number> {
    const rows: Array<{ value: number }> = await this.tx.manager().query(
      `INSERT INTO document_sequences (scope, key, value) VALUES ($1, $2, 1)
       ON CONFLICT (scope, key) DO UPDATE SET value = document_sequences.value + 1
       RETURNING value`,
      [scope, key],
    );
    return rows[0]!.value;
  }

  async format(scope: string, key: string, prefix: string, width = 4): Promise<string> {
    const n = await this.next(scope, key);
    return `${prefix}${String(n).padStart(width, '0')}`;
  }
}
