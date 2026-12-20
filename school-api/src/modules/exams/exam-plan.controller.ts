import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { admitQuerySchema, autoDutiesSchema, dutiesSaveSchema, generateSchema, nameQuerySchema, type AutoDutiesInput, type DutiesInput, type GenerateInput } from './exam-plan.schemas.js';
import { ExamPlanService } from './exam-plan.service.js';

/** Date sheet, invigilation and admit cards. Changes need exams.manage (checked in the service); POSTs preview unless `dryRun: false`. */
@RequirePermissions('exams.view')
@Controller('exam-plan')
export class ExamPlanController {
  constructor(private readonly plan: ExamPlanService) {}

  @Get('date-sheet') dateSheet(@Query({ schema: nameQuerySchema }) q: { name?: string }) { return this.plan.dateSheet(q.name); }
  @Post('date-sheet/generate') @HttpCode(200) generate(@Body({ schema: generateSchema }) body: GenerateInput) { return this.plan.generate(body); }

  @Get('duties') duties(@Query({ schema: nameQuerySchema }) q: { name?: string }) { return this.plan.duties(q.name ?? ''); }
  @Put('duties') saveDuties(@Body({ schema: dutiesSaveSchema }) body: DutiesInput) { return this.plan.saveDuties(body); }
  @Post('rooms/from-classes') @HttpCode(200) roomsFromClasses() { return this.plan.roomsFromClasses(); }
  @Post('duties/auto') @HttpCode(200) autoDuties(@Body({ schema: autoDutiesSchema }) body: AutoDutiesInput) { return this.plan.autoDuties(body); }

  @Get('admit-cards/:examId') admitCards(@Param('examId', idParam) examId: string, @Query({ schema: admitQuerySchema }) q: { section?: string }) {
    return this.plan.admitCards(examId, q.section);
  }
}
