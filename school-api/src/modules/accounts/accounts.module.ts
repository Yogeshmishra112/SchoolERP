import { Module } from '@nestjs/common';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { CommunicationModule } from '../communication/communication.module.js';
import { FeeConcession } from '../fees/entities/fee-concession.entity.js';
import { FeeType } from '../fees/entities/fee-type.entity.js';
import { FeesModule } from '../fees/fees.module.js';
import { Enrolment } from '../students/entities/enrolment.entity.js';
import { AccountsController } from './accounts.controller.js';
import { BooksService } from './books.service.js';
import { AccountHead, LedgerEntry, LedgerOpening } from './entities/accounts.entities.js';
import { FeeDeskService } from './fee-desk.service.js';

@Module({
  imports: [FeesModule, CommunicationModule],
  controllers: [AccountsController],
  providers: [
    scopedRepository(FeeConcession, { session: true, label: 'Concession' }),
    scopedRepository(FeeType, { label: 'Fee type' }),
    scopedRepository(Enrolment, { session: true, label: 'Enrolment' }),
    scopedRepository(AccountHead, { label: 'Account head' }),
    scopedRepository(LedgerEntry, { session: true, label: 'Entry' }),
    scopedRepository(LedgerOpening, { session: true, label: 'Opening balance' }),
    FeeDeskService,
    BooksService,
  ],
})
export class AccountsModule {}
