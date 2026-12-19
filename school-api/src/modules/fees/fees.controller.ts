import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { listQuerySchema, type ListQuery } from '../../common/http/pagination.js';
import { idParam, patchOf } from '../../common/http/schemas.js';
import { FeeTypesService } from './fee-types.service.js';
import { FeesService } from './fees.service.js';
import {
  bounceSchema,
  refundSchema,
  type BounceInput,
  type RefundInput,
  cancelSchema,
  collectSchema,
  duesQuerySchema,
  feeStructureSchema,
  feeTypeSchema,
  receiptListSchema,
  reportQuerySchema,
  type CollectInput,
  type FeeStructureInput,
  type FeeTypeInput,
  type ReceiptListQuery,
} from './fees.schemas.js';

const feeTypeUpdateSchema = patchOf(feeTypeSchema);

@RequirePermissions('fees.view')
@Controller('fees')
export class FeesController {
  constructor(
    private readonly fees: FeesService,
    private readonly types: FeeTypesService,
  ) {}

  @Get('types')
  listTypes(@Query({ schema: listQuerySchema }) q: ListQuery) {
    return this.types.list({ ...q, pageSize: 100, order: 'asc' });
  }

  @RequirePermissions('fees.structure')
  @Post('types')
  createType(@Body({ schema: feeTypeSchema }) b: FeeTypeInput) {
    return this.types.create(b);
  }

  @RequirePermissions('fees.structure')
  @Patch('types/:id')
  updateType(@Param('id', idParam) id: string, @Body({ schema: feeTypeUpdateSchema }) b: Partial<FeeTypeInput>) {
    return this.types.update(id, b);
  }

  @RequirePermissions('fees.structure')
  @Delete('types/:id')
  @HttpCode(204)
  removeType(@Param('id', idParam) id: string) {
    return this.types.remove(id);
  }

  @Get('structures')
  structures() {
    return this.fees.listStructures();
  }

  @RequirePermissions('fees.structure')
  @Post('structures')
  createStructure(@Body({ schema: feeStructureSchema }) b: FeeStructureInput) {
    return this.fees.createStructure(b);
  }

  @RequirePermissions('fees.structure')
  @Put('structures/:id')
  updateStructure(@Param('id', idParam) id: string, @Body({ schema: feeStructureSchema }) b: FeeStructureInput) {
    return this.fees.updateStructure(id, b);
  }

  @RequirePermissions('fees.structure')
  @Delete('structures/:id')
  @HttpCode(204)
  removeStructure(@Param('id', idParam) id: string) {
    return this.fees.removeStructure(id);
  }

  @Get('students/:id/dues')
  dues(@Param('id', idParam) id: string, @Query({ schema: duesQuerySchema }) q: { upto?: string }) {
    return this.fees.dues(id, q.upto);
  }

  @RequirePermissions('fees.collect')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('receipts')
  collect(@Body({ schema: collectSchema }) b: CollectInput) {
    return this.fees.collect(b);
  }

  @Get('receipts')
  receipts(@Query({ schema: receiptListSchema }) q: ReceiptListQuery) {
    return this.fees.listReceipts(q);
  }

  @Get('receipts/:id')
  receipt(@Param('id', idParam) id: string) {
    return this.fees.getReceipt(id);
  }

  @RequirePermissions('fees.collect')
  @Post('receipts/:id/cancel')
  @HttpCode(200)
  cancel(@Param('id', idParam) id: string, @Body({ schema: cancelSchema }) b: { reason: string }) {
    return this.fees.cancel(id, b.reason);
  }

  @RequirePermissions('fees.collect')
  @Post('receipts/:id/bounce')
  @HttpCode(200)
  bounce(@Param('id', idParam) id: string, @Body({ schema: bounceSchema }) b: BounceInput) {
    return this.fees.bounce(id, b);
  }

  /** A student's advance credit and its history. */
  @Get('students/:id/credit')
  credit(@Param('id', idParam) id: string) {
    return this.fees.credit(id);
  }

  /** Refunding credit is money going out: it needs both collecting and discount rights (admin, principal). */
  @RequirePermissions('fees.collect', 'fees.discount')
  @Post('students/:id/credit/refund')
  @HttpCode(200)
  refund(@Param('id', idParam) id: string, @Body({ schema: refundSchema }) b: RefundInput) {
    return this.fees.refund(id, b);
  }

  @RequirePermissions('fees.report')
  @Get('reports/collection')
  report(@Query({ schema: reportQuerySchema }) q: { from: string; to: string }) {
    return this.fees.report(q.from, q.to);
  }

  @RequirePermissions('fees.report')
  @Get('reports/defaulters')
  defaulters() {
    return this.fees.defaulters();
  }
}
