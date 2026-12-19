import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Enrolment } from '../students/entities/enrolment.entity.js';
import { Student } from '../students/entities/student.entity.js';
import { FeeConcession } from './entities/fee-concession.entity.js';
import { FeeReceipt } from './entities/fee-receipt.entity.js';
import { FeeStructure } from './entities/fee-structure.entity.js';
import { FeeType } from './entities/fee-type.entity.js';
import { StudentCharge } from './entities/student-charge.entity.js';
import { StudentCredit } from './entities/student-credit.entity.js';
import { School } from '../platform/entities/school.entity.js';
import { FeeLedgerService } from './fee-ledger.service.js';
import { FeeTypesService } from './fee-types.service.js';
import { FeesController } from './fees.controller.js';
import { FeesService } from './fees.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([FeeStructure, FeeReceipt, AcademicSession, StudentCharge, StudentCredit, School, FeeConcession])],
  controllers: [FeesController],
  providers: [
    scopedRepository(FeeType, { label: 'Fee type' }),
    scopedRepository(FeeStructure, { session: true, label: 'Fee structure' }),
    scopedRepository(FeeReceipt, { session: true, label: 'Receipt' }),
    scopedRepository(Student),
    scopedRepository(Enrolment, { session: true, label: 'Enrolment' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(StudentCredit, { label: 'Credit' }),
    scopedRepository(StudentCharge, { session: true, label: 'Charge' }),
    FeeLedgerService,
    FeesService,
    FeeTypesService,
  ],
  exports: [FeeLedgerService, FeesService],
})
export class FeesModule {}
