import { Module } from '@nestjs/common';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { Department } from './entities/department.entity.js';
import { SchoolClass } from './entities/school-class.entity.js';
import { Subject } from './entities/subject.entity.js';
import { ClassesController, DepartmentsController, SubjectsController } from './setup.controller.js';
import { ClassesService, DepartmentsService, SubjectsService } from './setup.services.js';

/** School-wide masters: departments, classes with sections, subjects. */
@Module({
  controllers: [DepartmentsController, ClassesController, SubjectsController],
  providers: [
    scopedRepository(Department),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(Subject),
    DepartmentsService,
    ClassesService,
    SubjectsService,
  ],
  exports: [ClassesService],
})
export class SetupModule {}
