import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { SubjectTeacher } from '../academics/entities/academics.entities.js';
import { ClassTeacher } from '../attendance/entities/class-teacher.entity.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { ExamPlanController } from './exam-plan.controller.js';
import { ExamPlanService } from './exam-plan.service.js';
import { ExamsController } from './exams.controller.js';
import { ExamsService } from './exams.service.js';
import { Exam, ExamMark, ExamRemark, ExamSettings, ExamSubject } from './entities/exams.entities.js';

/** Examinations: exams per class, marks, results, report cards. Promotion and certificates read final results from here. */
@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession])],
  controllers: [ExamsController, ExamPlanController],
  providers: [
    scopedRepository(Exam, { session: true, label: 'Exam' }),
    scopedRepository(ExamSubject, { session: true, label: 'Exam subject' }),
    scopedRepository(ExamMark, { session: true, label: 'Marks' }),
    scopedRepository(ExamRemark, { session: true, label: 'Remark' }),
    scopedRepository(ExamSettings, { session: true, label: 'Exam settings' }),
    scopedRepository(SubjectTeacher, { session: true, label: 'Subject teacher' }),
    scopedRepository(ClassTeacher, { session: true, label: 'Class teacher' }),
    scopedRepository(Subject, { label: 'Subject' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    ExamsService,
    ExamPlanService,
  ],
  exports: [ExamsService],
})
export class ExamsModule {}
