import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { idParam } from '../../common/http/schemas.js';
import { HrService } from './hr.service.js';
import {
  attendanceSaveSchema,
  dateQuerySchema,
  decisionSchema,
  joiningApproveSchema,
  joiningListSchema,
  joiningSchema,
  leaveApplySchema,
  leaveListSchema,
  monthQuerySchema,
  type AttendanceSaveInput,
  type DateQuery,
  type DecisionInput,
  type JoiningApproveInput,
  type JoiningInput,
  type JoiningListQuery,
  type LeaveApplyInput,
  type LeaveListQuery,
  type MonthQuery,
} from './hr.schemas.js';

/**
 * Staff attendance, leave and joining requests. Any staff login reaches these routes:
 * the service lets staff see and apply for their own leave, and checks HR or front-desk rights for the rest.
 */
@Controller('hr')
export class HrController {
  constructor(private readonly hr: HrService) {}

  @Get('me')
  me() {
    return this.hr.me_();
  }

  @Get('attendance')
  register(@Query({ schema: dateQuerySchema }) q: DateQuery) {
    return this.hr.register(q.date);
  }

  @Put('attendance')
  saveRegister(@Body({ schema: attendanceSaveSchema }) b: AttendanceSaveInput) {
    return this.hr.saveRegister(b);
  }

  @Get('attendance/monthly')
  monthly(@Query({ schema: monthQuerySchema }) q: MonthQuery) {
    return this.hr.monthly(q);
  }

  @Get('leave')
  listLeave(@Query({ schema: leaveListSchema }) q: LeaveListQuery) {
    return this.hr.listLeave(q);
  }

  @Get('leave/balance')
  myBalance() {
    return this.hr.balance();
  }

  @Get('leave/balance/:staffId')
  balance(@Param('staffId', idParam) staffId: string) {
    return this.hr.balance(staffId);
  }

  @Post('leave')
  apply(@Body({ schema: leaveApplySchema }) b: LeaveApplyInput) {
    return this.hr.apply(b);
  }

  @HttpCode(200)
  @Post('leave/:id/approve')
  approve(@Param('id', idParam) id: string, @Body({ schema: decisionSchema }) b: DecisionInput) {
    return this.hr.approve(id, b);
  }

  @HttpCode(200)
  @Post('leave/:id/reject')
  reject(@Param('id', idParam) id: string, @Body({ schema: decisionSchema }) b: DecisionInput) {
    return this.hr.reject(id, b);
  }

  @HttpCode(200)
  @Post('leave/:id/cancel')
  cancel(@Param('id', idParam) id: string) {
    return this.hr.cancel(id);
  }

  @Get('joining')
  listJoining(@Query({ schema: joiningListSchema }) q: JoiningListQuery) {
    return this.hr.listJoining(q);
  }

  @Get('joining/:id')
  getJoining(@Param('id', idParam) id: string) {
    return this.hr.getJoining(id);
  }

  @Post('joining')
  createJoining(@Body({ schema: joiningSchema }) b: JoiningInput) {
    return this.hr.createJoining(b);
  }

  @Put('joining/:id')
  updateJoining(@Param('id', idParam) id: string, @Body({ schema: joiningSchema }) b: JoiningInput) {
    return this.hr.updateJoining(id, b);
  }

  @HttpCode(200)
  @Post('joining/:id/approve')
  approveJoining(@Param('id', idParam) id: string, @Body({ schema: joiningApproveSchema }) b: JoiningApproveInput) {
    return this.hr.approveJoining(id, b);
  }

  @HttpCode(200)
  @Post('joining/:id/reject')
  rejectJoining(@Param('id', idParam) id: string, @Body({ schema: decisionSchema }) b: DecisionInput) {
    return this.hr.rejectJoining(id, b);
  }
}
