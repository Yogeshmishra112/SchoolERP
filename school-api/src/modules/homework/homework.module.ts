import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { CommunicationModule } from '../communication/communication.module.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { Homework, HomeworkCheckRow } from './entities/homework.entities.js';
import { HomeworkController } from './homework.controller.js';
import { HomeworkService } from './homework.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession]), CommunicationModule],
  controllers: [HomeworkController],
  providers: [
    scopedRepository(Homework, { session: true, label: 'Homework' }),
    scopedRepository(HomeworkCheckRow, { session: true, label: 'Homework check' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(Subject, { label: 'Subject' }),
    HomeworkService,
  ],
})
export class HomeworkModule {}
