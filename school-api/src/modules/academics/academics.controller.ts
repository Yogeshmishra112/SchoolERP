import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { AcademicsService } from './academics.service.js';
import {
  allocationSaveSchema,
  progressQuerySchema,
  progressSaveSchema,
  sectionQuerySchema,
  subjectTeachersSchema,
  syllabusCopySchema,
  syllabusQuerySchema,
  syllabusSaveSchema,
  trackerQuerySchema,
  type AllocationSaveInput,
  type ProgressSaveInput,
  type SubjectTeachersInput,
  type SyllabusCopyInput,
  type SyllabusSaveInput,
  type TrackerQuery,
} from './academics.schemas.js';

/**
 * Academics › Syllabus: subject teachers, the class-wise chapter plan and section-wise progress.
 * Reading needs academics.view; changing the plan or teachers needs academics.manage (checked in
 * the service); progress can be updated by the section's subject teacher too.
 */
@RequirePermissions('academics.view')
@Controller('academics')
export class AcademicsController {
  constructor(private readonly academics: AcademicsService) {}

  /** Subject allocation: every section's subjects with teacher and periods a week. */
  @Get('allocation')
  allocation() {
    return this.academics.allocation();
  }

  @Put('allocation')
  saveAllocation(@Body({ schema: allocationSaveSchema }) b: AllocationSaveInput) {
    return this.academics.saveAllocation(b);
  }

  @Get('subject-teachers')
  subjectTeachers(@Query({ schema: sectionQuerySchema }) q: { classId: string; section: string }) {
    return this.academics.subjectTeachers(q.classId, q.section);
  }

  @Put('subject-teachers')
  saveSubjectTeachers(@Body({ schema: subjectTeachersSchema }) b: SubjectTeachersInput) {
    return this.academics.saveSubjectTeachers(b);
  }

  @Get('syllabus')
  syllabus(@Query({ schema: syllabusQuerySchema }) q: { classId: string; subjectId: string }) {
    return this.academics.syllabus(q.classId, q.subjectId);
  }

  @Put('syllabus')
  saveSyllabus(@Body({ schema: syllabusSaveSchema }) b: SyllabusSaveInput) {
    return this.academics.saveSyllabus(b);
  }

  @Post('syllabus/copy')
  copy(@Body({ schema: syllabusCopySchema }) b: SyllabusCopyInput) {
    return this.academics.copySyllabus(b);
  }

  @Get('syllabus/progress')
  progress(@Query({ schema: progressQuerySchema }) q: { classId: string; section: string; subjectId: string }) {
    return this.academics.sectionProgress(q.classId, q.section, q.subjectId);
  }

  @Put('syllabus/progress')
  saveProgress(@Body({ schema: progressSaveSchema }) b: ProgressSaveInput) {
    return this.academics.saveProgress(b);
  }

  @Get('syllabus/tracker')
  tracker(@Query({ schema: trackerQuerySchema }) q: TrackerQuery) {
    return this.academics.tracker(q);
  }
}
