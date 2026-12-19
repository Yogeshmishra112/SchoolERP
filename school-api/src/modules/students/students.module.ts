import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { FeesModule } from '../fees/fees.module.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { School } from '../platform/entities/school.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Enrolment } from './entities/enrolment.entity.js';
import { Student } from './entities/student.entity.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';
import { StudentProfileService } from './student-profile.service.js';
import { StudentPhoto } from './entities/student-photo.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession, School]), FeesModule],
  controllers: [StudentsController],
  providers: [
    scopedRepository(Student),
    scopedRepository(Enrolment, { session: true, label: 'Enrolment' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(StudentPhoto, { label: 'Photo' }),
    StudentsService,
    StudentProfileService,
  ],
  exports: [StudentsService],
})
export class StudentsModule {}
