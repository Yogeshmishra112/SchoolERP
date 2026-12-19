import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { ExamsService } from './exams.service.js';
import {
  copyExamSchema,
  examListSchema,
  examSchema,
  marksSaveSchema,
  remarksSchema,
  resultQuerySchema,
  settingsSchema,
  sheetQuerySchema,
  statusSchema,
  type ExamInput,
  type MarksSaveInput,
  type SettingsInput,
} from './exams.schemas.js';
import type { ExamStatus } from './entities/exams.entities.js';

const finalQuery = z.strictObject({ classId: z.uuid() });
const sectionOnly = z.strictObject({ section: z.string().trim().toUpperCase().min(1).max(10) });

/**
 * Examinations: setup (exams.manage), marks entry (subject teacher of the section or exams.manage),
 * results and report cards (exams.view). Rights beyond the class-level permission are checked in the service.
 */
@RequirePermissions('exams.view')
@Controller('exams')
export class ExamsController {
  constructor(private readonly exams: ExamsService) {}

  @Get('settings') settings() { return this.exams.settings(); }
  @Put('settings') saveSettings(@Body({ schema: settingsSchema }) b: SettingsInput) { return this.exams.saveSettings(b); }

  @Get('my-papers') myPapers() { return this.exams.myPapers(); }
  @Get('results') results(@Query({ schema: resultQuerySchema }) q: { classId: string; section?: string; examId?: string }) { return this.exams.results(q); }
  /** Final result of each student of a class (only Published exams count): Promotion uses it. */
  @Get('final-results') async finalResults(@Query({ schema: finalQuery }) q: { classId: string }) {
    return [...(await this.exams.finalResults(q.classId)).entries()].map(([studentId, r]) => ({ studentId, ...r }));
  }
  @Get('report-card/:studentId') reportCard(@Param('studentId', idParam) id: string) { return this.exams.reportCard(id); }

  @Get() list(@Query({ schema: examListSchema }) q: { classId?: string; status?: ExamStatus }) { return this.exams.list(q); }
  @Post() create(@Body({ schema: examSchema }) b: ExamInput) { return this.exams.create(b); }
  @Get(':id') detail(@Param('id', idParam) id: string) { return this.exams.detail(id); }
  @Put(':id') update(@Param('id', idParam) id: string, @Body({ schema: examSchema }) b: ExamInput) { return this.exams.update(id, b); }
  @Patch(':id/status') status(@Param('id', idParam) id: string, @Body({ schema: statusSchema }) b: { status: ExamStatus }) { return this.exams.setStatus(id, b.status); }
  @Post(':id/copy') copy(@Param('id', idParam) id: string, @Body({ schema: copyExamSchema }) b: { toClassIds: string[]; name?: string }) { return this.exams.copy(id, b.toClassIds, b.name); }
  @Delete(':id') @HttpCode(204) remove(@Param('id', idParam) id: string) { return this.exams.remove(id); }

  @Get(':id/marks') sheet(@Param('id', idParam) id: string, @Query({ schema: sheetQuerySchema }) q: { section: string; subjectId: string }) { return this.exams.sheet(id, q.section, q.subjectId); }
  @Put(':id/marks') saveMarks(@Param('id', idParam) id: string, @Body({ schema: marksSaveSchema }) b: MarksSaveInput) { return this.exams.saveMarks(id, b); }

  @Get(':id/remarks') remarks(@Param('id', idParam) id: string, @Query({ schema: sectionOnly }) q: { section: string }) { return this.exams.getRemarks(id, q.section); }
  @Put(':id/remarks') saveRemarks(@Param('id', idParam) id: string, @Query({ schema: sectionOnly }) q: { section: string }, @Body({ schema: remarksSchema }) b: { items: Array<{ studentId: string; remark: string }> }) {
    return this.exams.saveRemarks(id, q.section, b.items);
  }
}
