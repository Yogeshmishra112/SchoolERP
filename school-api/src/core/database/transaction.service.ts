import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { RequestContext } from '../context/request-context.js';

/** Runs a unit of work in one transaction; nested calls join the open one. */
@Injectable()
export class TransactionService {
  constructor(private readonly dataSource: DataSource) {}

  async run<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    const store = RequestContext.get();
    if (store?.manager) return work(store.manager);
    return this.dataSource.transaction(async (manager) => {
      if (store) store.manager = manager;
      try {
        return await work(manager);
      } finally {
        if (store) store.manager = null;
      }
    });
  }

  /** The current transaction's manager, or the default one. */
  manager(): EntityManager {
    return RequestContext.get()?.manager ?? this.dataSource.manager;
  }
}
