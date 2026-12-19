import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { idParam } from '../../common/http/schemas.js';
import {
  checksSaveSchema,
  homeworkListSchema,
  homeworkSchema,
  notifySchema,
  summarySchema,
  type ChecksSaveInput,
  type HomeworkInput,
  type HomeworkListQuery,
  type NotifyInput,
  type SummaryQuery,
} from './homework.schemas.js';
import { HomeworkService } from './homework.service.js';

@Controller('homework')
export class HomeworkController {
  constructor(private readonly homework: HomeworkService) {}

  @Get()
  list(@Query({ schema: homeworkListSchema }) q: HomeworkListQuery) {
    return this.homework.list(q);
  }

  @Get('summary')
  summary(@Query({ schema: summarySchema }) q: SummaryQuery) {
    return this.homework.summary(q);
  }

  @Get(':id')
  get(@Param('id', idParam) id: string) {
    return this.homework.get(id);
  }

  @Post()
  create(@Body({ schema: homeworkSchema }) b: HomeworkInput) {
    return this.homework.create(b);
  }

  @Put(':id')
  update(@Param('id', idParam) id: string, @Body({ schema: homeworkSchema }) b: HomeworkInput) {
    return this.homework.update(id, b);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@Param('id', idParam) id: string) {
    return this.homework.remove(id);
  }

  @Get(':id/checks')
  checks(@Param('id', idParam) id: string) {
    return this.homework.checkSheet(id);
  }

  @Put(':id/checks')
  saveChecks(@Param('id', idParam) id: string, @Body({ schema: checksSaveSchema }) b: ChecksSaveInput) {
    return this.homework.saveChecks(id, b);
  }

  @HttpCode(200)
  @Post(':id/notify')
  notify(@Param('id', idParam) id: string, @Body({ schema: notifySchema }) b: NotifyInput) {
    return this.homework.notify(id, b);
  }
}
