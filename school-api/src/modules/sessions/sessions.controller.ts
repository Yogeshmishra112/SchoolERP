import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { SessionsService } from './sessions.service.js';
import { sessionSchema, sessionUpdateSchema, type SessionInput, type SessionUpdate } from './sessions.schemas.js';

@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Get() list() { return this.sessions.list(); }

  @RequirePermissions('school.manage') @Post() create(@Body({ schema: sessionSchema }) body: SessionInput) { return this.sessions.create(body); }

  @RequirePermissions('school.manage') @Patch(':id') update(@Param('id', idParam) id: string, @Body({ schema: sessionUpdateSchema }) body: SessionUpdate) { return this.sessions.update(id, body); }

  @RequirePermissions('school.manage') @Post(':id/activate') @HttpCode(200) activate(@Param('id', idParam) id: string) { return this.sessions.activate(id); }
}
