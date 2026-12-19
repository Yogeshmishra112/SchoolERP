import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { AcademicsController } from './academics.controller.js';
import { AcademicsService } from './academics.service.js';
import { SubjectTeacher, SyllabusChapter, SyllabusProgress } from './entities/academics.entities.js';

/** Academics: subject teachers and syllabus tracking (timetable, homework and exams build on these). */
@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession])],
  controllers: [AcademicsController],
  providers: [
    scopedRepository(SubjectTeacher, { session: true, label: 'Subject teacher' }),
    scopedRepository(SyllabusChapter, { session: true, label: 'Chapter' }),
    scopedRepository(SyllabusProgress, { session: true, label: 'Progress' }),
    scopedRepository(Subject, { label: 'Subject' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(Staff, { label: 'Staff' }),
    AcademicsService,
  ],
  exports: [AcademicsService],
})
export class AcademicsModule {}
