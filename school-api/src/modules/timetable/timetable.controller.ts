import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import {
  bellSchema,
  dateQuerySchema,
  gridSaveSchema,
  planQuerySchema,
  roomSchema,
  sectionQuerySchema,
  substitutesSaveSchema,
  teacherQuerySchema,
  type BellInput,
  type GridSaveInput,
  type RoomInput,
  type SubstitutesInput,
} from './timetable.schemas.js';
import { TimetableService } from './timetable.service.js';

/** Bell schedule, rooms, class timetables, a teacher's day and substitutes. Changes need academics.manage (checked in the service). */
@RequirePermissions('academics.view')
@Controller('timetable')
export class TimetableController {
  constructor(private readonly timetable: TimetableService) {}

  @Get('bell') bell() { return this.timetable.bell(); }
  @Put('bell') saveBell(@Body({ schema: bellSchema }) body: BellInput) { return this.timetable.saveBell(body); }

  @Get('rooms') rooms() { return this.timetable.listRooms(); }
  @Post('rooms') createRoom(@Body({ schema: roomSchema }) body: RoomInput) { return this.timetable.createRoom(body); }
  @Put('rooms/:id') updateRoom(@Param('id', idParam) id: string, @Body({ schema: roomSchema }) body: RoomInput) { return this.timetable.updateRoom(id, body); }
  @Delete('rooms/:id') @HttpCode(204) removeRoom(@Param('id', idParam) id: string) { return this.timetable.removeRoom(id); }

  @Get('overview') overview() { return this.timetable.overview(); }
  @Get('class') classGrid(@Query({ schema: sectionQuerySchema }) q: { classId: string; section: string; timing?: 'Summer' | 'Winter' }) { return this.timetable.classGrid(q.classId, q.section, q.timing); }
  @Get('class/suggest') suggest(@Query({ schema: sectionQuerySchema }) q: { classId: string; section: string; timing?: 'Summer' | 'Winter' }) { return this.timetable.suggest(q.classId, q.section, q.timing); }
  @Put('class') saveClass(@Body({ schema: gridSaveSchema }) body: GridSaveInput) { return this.timetable.saveClassGrid(body); }

  @Get('teacher') teacher(@Query({ schema: teacherQuerySchema }) q: { staffId?: string; date?: string }) { return this.timetable.teacher(q.staffId, q.date); }

  @Get('substitutions') substitutions(@Query({ schema: dateQuerySchema }) q: { date: string }) { return this.timetable.substitutions(q.date); }
  @Get('away') away(@Query({ schema: dateQuerySchema }) q: { date: string }) { return this.timetable.away(q.date); }
  @Get('substitutions/plan') plan(@Query({ schema: planQuerySchema }) q: { date: string; absentStaffId: string }) { return this.timetable.substitutePlan(q.date, q.absentStaffId); }
  @Put('substitutions') saveSubs(@Body({ schema: substitutesSaveSchema }) body: SubstitutesInput) { return this.timetable.saveSubstitutes(body); }
}
