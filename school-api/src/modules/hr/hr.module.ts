import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { Department } from '../setup/entities/department.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { JoiningRequest, LeaveApplication, StaffAttendance } from './entities/hr.entities.js';
import { HrController } from './hr.controller.js';
import { HrService } from './hr.service.js';

/** Staff attendance, leave with balances, and joining requests. */
@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession])],
  controllers: [HrController],
  providers: [
    scopedRepository(StaffAttendance, { session: true, label: 'Staff attendance' }),
    scopedRepository(LeaveApplication, { session: true, label: 'Leave application' }),
    scopedRepository(JoiningRequest, { label: 'Joining request' }),
    scopedRepository(Staff, { label: 'Staff' }),
    scopedRepository(Department, { label: 'Department' }),
    HrService,
  ],
  exports: [HrService],
})
export class HrModule {}
