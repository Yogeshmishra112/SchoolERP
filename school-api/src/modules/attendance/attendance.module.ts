import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { Enrolment } from '../students/entities/enrolment.entity.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AttendanceMark } from './entities/attendance-mark.entity.js';
import { AttendanceRegister } from './entities/attendance-register.entity.js';
import { ClassTeacher } from './entities/class-teacher.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession])],
  controllers: [AttendanceController],
  providers: [
    scopedRepository(AttendanceRegister, { session: true, label: 'Register' }),
    scopedRepository(AttendanceMark, { session: true, label: 'Attendance' }),
    scopedRepository(ClassTeacher, { session: true, label: 'Class teacher' }),
    scopedRepository(Enrolment, { session: true, label: 'Enrolment' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(Staff, { label: 'Staff' }),
    AttendanceService,
  ],
  exports: [AttendanceService],
})
export class AttendanceModule {}
