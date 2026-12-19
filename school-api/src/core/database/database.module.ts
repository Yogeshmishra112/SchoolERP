import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { dataSourceOptions } from './data-source.js';
import { TransactionService } from './transaction.service.js';
import { SequenceService } from '../sequences/sequence.service.js';
import { AuditService } from '../audit/audit.service.js';

/** Infrastructure every feature needs: the connection, transactions, sequences, audit. */
@Global()
@Module({
  imports: [TypeOrmModule.forRoot({ ...dataSourceOptions, migrations: [], migrationsRun: false })],
  providers: [TransactionService, SequenceService, AuditService],
  exports: [TransactionService, SequenceService, AuditService],
})
export class DatabaseModule {}
