import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { idParam } from '../../common/http/schemas.js';
import { complaintActionSchema, complaintListSchema, complaintSchema, type ComplaintActionInput, type ComplaintInput, type ComplaintListQuery } from './complaints.schemas.js';
import { ComplaintsService } from './complaints.service.js';

@Controller('complaints')
export class ComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get()
  list(@Query({ schema: complaintListSchema }) q: ComplaintListQuery) {
    return this.complaints.list(q);
  }

  @Get(':id')
  get(@Param('id', idParam) id: string) {
    return this.complaints.get(id);
  }

  @Post()
  create(@Body({ schema: complaintSchema }) b: ComplaintInput) {
    return this.complaints.create(b);
  }

  @Put(':id')
  update(@Param('id', idParam) id: string, @Body({ schema: complaintSchema }) b: ComplaintInput) {
    return this.complaints.update(id, b);
  }

  @HttpCode(200)
  @Post(':id/action')
  act(@Param('id', idParam) id: string, @Body({ schema: complaintActionSchema }) b: ComplaintActionInput) {
    return this.complaints.act(id, b);
  }
}
