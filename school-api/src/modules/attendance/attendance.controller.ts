import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import {
  absenteesQuery,
  assignTeacherSchema,
  dateQuery,
  monthlyQuery,
  registerQuery,
  saveRegisterSchema,
  type AbsenteesQuery,
  type AssignTeacherInput,
  type DateQuery,
  type MonthlyQuery,
  type RegisterQuery,
  type SaveRegisterInput,
} from './attendance.schemas.js';
import { AttendanceService } from './attendance.service.js';

@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  // Taking the register: class teachers for their own section, managers for any.

  @RequirePermissions('attendance.mark')
  @Get('my-classes')
  myClasses(@Query({ schema: dateQuery }) q: DateQuery) {
    return this.attendance.myClasses(q.date);
  }

  @RequirePermissions('attendance.mark')
  @Get('register')
  register(@Query({ schema: registerQuery }) q: RegisterQuery) {
    return this.attendance.register(q);
  }

  @RequirePermissions('attendance.mark')
  @Put('register')
  save(@Body({ schema: saveRegisterSchema }) body: SaveRegisterInput) {
    return this.attendance.save(body);
  }

  // Reports.

  @RequirePermissions('attendance.view')
  @Get('summary')
  summary(@Query({ schema: dateQuery }) q: DateQuery) {
    return this.attendance.summary(q.date);
  }

  @RequirePermissions('attendance.view')
  @Get('absentees')
  absentees(@Query({ schema: absenteesQuery }) q: AbsenteesQuery) {
    return this.attendance.absentees(q);
  }

  @RequirePermissions('attendance.view')
  @Get('monthly')
  monthly(@Query({ schema: monthlyQuery }) q: MonthlyQuery) {
    return this.attendance.monthly(q);
  }

  @RequirePermissions('attendance.view')
  @Get('students/:id')
  student(@Param('id', idParam) id: string) {
    return this.attendance.forStudent(id);
  }

  // Class teachers.

  @RequirePermissions('attendance.manage')
  @Get('class-teachers')
  classTeachers() {
    return this.attendance.listClassTeachers();
  }

  @RequirePermissions('attendance.manage')
  @Put('class-teachers')
  assign(@Body({ schema: assignTeacherSchema }) body: AssignTeacherInput) {
    return this.attendance.assignClassTeacher(body);
  }
}
