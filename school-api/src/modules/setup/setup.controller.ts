import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { listQuerySchema, type ListQuery } from '../../common/http/pagination.js';
import { idParam } from '../../common/http/schemas.js';
import { ClassesService, DepartmentsService, SubjectsService } from './setup.services.js';
import {
  classSchema,
  classUpdateSchema,
  departmentSchema,
  departmentUpdateSchema,
  subjectListSchema,
  subjectSchema,
  subjectUpdateSchema,
  type ClassInput,
  type DepartmentInput,
  type SubjectInput,
} from './setup.schemas.js';

@Controller('departments')
export class DepartmentsController {
  constructor(private readonly service: DepartmentsService) {}
  @Get() list(@Query({ schema: listQuerySchema }) q: ListQuery) { return this.service.list(q); }
  @RequirePermissions('school.manage') @Post() create(@Body({ schema: departmentSchema }) b: DepartmentInput) { return this.service.create(b); }
  @RequirePermissions('school.manage') @Patch(':id') update(@Param('id', idParam) id: string, @Body({ schema: departmentUpdateSchema }) b: Partial<DepartmentInput>) { return this.service.update(id, b); }
  @RequirePermissions('school.manage') @Delete(':id') @HttpCode(204) remove(@Param('id', idParam) id: string) { return this.service.remove(id); }
}

@Controller('classes')
export class ClassesController {
  constructor(private readonly service: ClassesService) {}
  @Get() list(@Query({ schema: listQuerySchema }) q: ListQuery) { return this.service.list({ ...q, pageSize: Math.max(q.pageSize, 100) }); }
  @RequirePermissions('school.manage') @Get('overview') overview() { return this.service.overview(); }
  @Get(':id') get(@Param('id', idParam) id: string) { return this.service.get(id); }
  @RequirePermissions('school.manage') @Post() create(@Body({ schema: classSchema }) b: ClassInput) { return this.service.create(b); }
  @RequirePermissions('school.manage') @Patch(':id') update(@Param('id', idParam) id: string, @Body({ schema: classUpdateSchema }) b: Partial<ClassInput>) { return this.service.update(id, b); }
  @RequirePermissions('school.manage') @Delete(':id') @HttpCode(204) remove(@Param('id', idParam) id: string) { return this.service.remove(id); }
}

@Controller('subjects')
export class SubjectsController {
  constructor(private readonly service: SubjectsService) {}
  @Get() list(@Query({ schema: subjectListSchema }) q: ListQuery & { classId?: string }) { return this.service.list(q); }
  @RequirePermissions('academics.manage') @Post() create(@Body({ schema: subjectSchema }) b: SubjectInput) { return this.service.create(b); }
  @RequirePermissions('academics.manage') @Patch(':id') update(@Param('id', idParam) id: string, @Body({ schema: subjectUpdateSchema }) b: Partial<SubjectInput>) { return this.service.update(id, b); }
  @RequirePermissions('academics.manage') @Delete(':id') @HttpCode(204) remove(@Param('id', idParam) id: string) { return this.service.remove(id); }
}
