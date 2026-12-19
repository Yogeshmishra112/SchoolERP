import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { PayrollService } from './payroll.service.js';
import {
  advanceSchema,
  bulkCreateSchema,
  createSlipSchema,
  headSchema,
  headUpdateSchema,
  idsSchema,
  payrollQuerySchema,
  paySchema,
  refundSchema,
  rejectSchema,
  securitySchema,
  structureSchema,
  txnQuerySchema,
  type AdvanceInput,
  type CreateSlipInput,
  type HeadInput,
  type HeadUpdateInput,
  type PayInput,
  type RefundInput,
  type SecurityInput,
  type StructureInput,
  type TxnQuery,
} from './payroll.schemas.js';

/** Human Resources › Payroll. Salary figures are sensitive, so every route needs the payroll permission. */
@RequirePermissions('hr.payroll')
@Controller('payroll')
export class PayrollController {
  constructor(private readonly service: PayrollService) {}

  @Get('heads') listHeads() { return this.service.listHeads(); }
  @Post('heads') createHead(@Body({ schema: headSchema }) b: HeadInput) { return this.service.createHead(b); }
  @Patch('heads/:id') updateHead(@Param('id', idParam) id: string, @Body({ schema: headUpdateSchema }) b: HeadUpdateInput) { return this.service.updateHead(id, b); }
  @Delete('heads/:id') @HttpCode(204) removeHead(@Param('id', idParam) id: string) { return this.service.removeHead(id); }

  @Get('staff/:id') staffSalary(@Param('id', idParam) id: string) { return this.service.staffSalary(id); }
  @Put('staff/:id/structure') saveStructure(@Param('id', idParam) id: string, @Body({ schema: structureSchema }) b: StructureInput) { return this.service.saveStructure(id, b); }

  @Get() month(@Query({ schema: payrollQuerySchema }) q: { month: string }) { return this.service.month(q.month); }
  @Post('payslips') createSlip(@Body({ schema: createSlipSchema }) b: CreateSlipInput) { return this.service.createSlip(b); }
  @Post('payslips/bulk') createBulk(@Body({ schema: bulkCreateSchema }) b: { month: string; staffIds?: string[] }) { return this.service.createBulk(b.month, b.staffIds); }
  @Post('payslips/approve') @HttpCode(200) approve(@Body({ schema: idsSchema }) b: { ids: string[] }) { return this.service.approve(b.ids); }
  @Get('payslips/:id') getSlip(@Param('id', idParam) id: string) { return this.service.getSlip(id); }
  @Post('payslips/:id/reject') @HttpCode(200) reject(@Param('id', idParam) id: string, @Body({ schema: rejectSchema }) b: { reason: string }) { return this.service.reject(id, b.reason); }
  @Post('payslips/:id/pay') @HttpCode(200) pay(@Param('id', idParam) id: string, @Body({ schema: paySchema }) b: PayInput) { return this.service.pay(id, b); }

  @Get('advances') listAdvances() { return this.service.listAdvances(); }
  @Post('advances') giveAdvance(@Body({ schema: advanceSchema }) b: AdvanceInput) { return this.service.giveAdvance(b); }

  @Get('security') listSecurity() { return this.service.listSecurity(); }
  @Post('security') startSecurity(@Body({ schema: securitySchema }) b: SecurityInput) { return this.service.startSecurity(b); }
  @Post('security/:id/refund') @HttpCode(200) refund(@Param('id', idParam) id: string, @Body({ schema: refundSchema }) b: RefundInput) { return this.service.refundSecurity(id, b); }

  @Get('transactions') transactions(@Query({ schema: txnQuerySchema }) q: TxnQuery) { return this.service.listTransactions(q); }
}
