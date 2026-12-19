import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { SubjectTeacher } from '../academics/entities/academics.entities.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { BellSchedule, Room, Substitution, TimetableSlot } from './entities/timetable.entities.js';
import { TimetableController } from './timetable.controller.js';
import { TimetableService } from './timetable.service.js';

/** Bell schedule, rooms, weekly class timetables and substitutes. */
@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession])],
  controllers: [TimetableController],
  providers: [
    scopedRepository(BellSchedule, { session: true, label: 'Bell schedule' }),
    scopedRepository(Room, { label: 'Room' }),
    scopedRepository(TimetableSlot, { session: true, label: 'Timetable period' }),
    scopedRepository(Substitution, { session: true, label: 'Substitution' }),
    scopedRepository(SubjectTeacher, { session: true, label: 'Subject teacher' }),
    scopedRepository(Subject, { label: 'Subject' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(Staff, { label: 'Staff' }),
    TimetableService,
  ],
  exports: [TimetableService],
})
export class TimetableModule {}
