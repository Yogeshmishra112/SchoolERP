import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { Department } from '../setup/entities/department.entity.js';
import { HrModule } from '../hr/hr.module.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { Payslip, SalaryAdvance, SalaryHead, SalaryStructure, SalaryTransaction, SecurityDeposit } from './entities/payroll.entities.js';
import { PayrollController } from './payroll.controller.js';
import { PayrollService } from './payroll.service.js';

/** Human Resources › Payroll: heads, salaries, payslips, advances, security money, payouts. */
@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession]), HrModule],
  controllers: [PayrollController],
  providers: [
    scopedRepository(SalaryHead, { label: 'Salary head' }),
    scopedRepository(SalaryStructure, { label: 'Salary' }),
    scopedRepository(Payslip, { label: 'Payslip' }),
    scopedRepository(SalaryAdvance, { label: 'Advance' }),
    scopedRepository(SecurityDeposit, { label: 'Security money' }),
    scopedRepository(SalaryTransaction, { label: 'Salary transaction' }),
    scopedRepository(Staff, { label: 'Staff' }),
    scopedRepository(Department, { label: 'Department' }),
    PayrollService,
  ],
})
export class PayrollModule {}
