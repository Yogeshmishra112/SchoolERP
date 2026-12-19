import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { month } from '../fees/fees.schemas.js';
import {
  cancelEntrySchema,
  concessionListSchema,
  concessionSchema,
  dayBookSchema,
  dueSlipSchema,
  entryListSchema,
  entrySchema,
  headSchema,
  headUpdateSchema,
  openingSchema,
  rangeSchema,
  reminderSchema,
  type ConcessionInput,
  type DueSlipQuery,
  type EntryInput,
  type EntryListQuery,
  type HeadInput,
  type Range,
  type ReminderInput,
} from './accounts.schemas.js';
import { BooksService } from './books.service.js';
import { FeeDeskService } from './fee-desk.service.js';

const endSchema = z.strictObject({ untilMonth: month.nullish().transform((v) => v ?? null) });

/** Fee desk paperwork under /fees; the school's books under /accounts. */
@Controller()
export class AccountsController {
  constructor(
    private readonly desk: FeeDeskService,
    private readonly books: BooksService,
  ) {}

  // ---- fee desk -------------------------------------------------------------------------------------

  @RequirePermissions('fees.view')
  @Get('fees/concessions')
  concessions(@Query({ schema: concessionListSchema }) q: { studentId?: string; classId?: string }) {
    return this.desk.listConcessions(q);
  }

  @RequirePermissions('fees.discount')
  @Post('fees/concessions')
  addConcession(@Body({ schema: concessionSchema }) b: ConcessionInput) {
    return this.desk.addConcession(b);
  }

  /** Ends a concession after `untilMonth`; without one it is removed. */
  @RequirePermissions('fees.discount')
  @Post('fees/concessions/:id/end')
  @HttpCode(204)
  async endConcession(@Param('id', idParam) id: string, @Body({ schema: endSchema }) b: { untilMonth: string | null }) {
    await this.desk.endConcession(id, b.untilMonth);
  }

  @RequirePermissions('fees.view')
  @Get('fees/due-slips')
  dueSlips(@Query({ schema: dueSlipSchema }) q: DueSlipQuery) {
    return this.desk.dueSlips(q);
  }

  @RequirePermissions('fees.report')
  @Get('fees/reports/summary')
  report(@Query({ schema: rangeSchema }) q: Range) {
    return this.desk.report(q);
  }

  @RequirePermissions('fees.report')
  @Get('fees/reports/discounts')
  discounts(@Query({ schema: rangeSchema }) q: Range) {
    return this.desk.discounts(q);
  }

  /** The channel's own permission (communication.sms / whatsapp) is checked by the messaging service. */
  @RequirePermissions('fees.report')
  @Post('fees/reminders/preview')
  @HttpCode(200)
  reminderPreview(@Body({ schema: reminderSchema }) b: ReminderInput) {
    return this.desk.reminderPreview(b);
  }

  @RequirePermissions('fees.report')
  @Post('fees/reminders')
  @HttpCode(200)
  sendReminder(@Body({ schema: reminderSchema }) b: ReminderInput) {
    return this.desk.sendReminder(b);
  }

  // ---- books ----------------------------------------------------------------------------------------

  @RequirePermissions('ledger.view')
  @Get('accounts/heads')
  heads() {
    return this.books.listHeads();
  }

  @RequirePermissions('ledger.report')
  @Post('accounts/heads')
  addHead(@Body({ schema: headSchema }) b: HeadInput) {
    return this.books.addHead(b);
  }

  @RequirePermissions('ledger.report')
  @Post('accounts/heads/defaults')
  @HttpCode(200)
  defaultHeads() {
    return this.books.addDefaultHeads();
  }

  @RequirePermissions('ledger.report')
  @Patch('accounts/heads/:id')
  updateHead(@Param('id', idParam) id: string, @Body({ schema: headUpdateSchema }) b: { name?: string; active?: boolean }) {
    return this.books.updateHead(id, b);
  }

  @RequirePermissions('ledger.view')
  @Get('accounts/entries')
  entries(@Query({ schema: entryListSchema }) q: EntryListQuery) {
    return this.books.listEntries(q);
  }

  /** Recording expenses and other income is the accountant's daily work: ledger.view is enough. */
  @RequirePermissions('ledger.view')
  @Post('accounts/entries')
  addEntry(@Body({ schema: entrySchema }) b: EntryInput) {
    return this.books.addEntry(b);
  }

  @RequirePermissions('ledger.report')
  @Post('accounts/entries/:id/cancel')
  @HttpCode(200)
  cancelEntry(@Param('id', idParam) id: string, @Body({ schema: cancelEntrySchema }) b: { reason: string }) {
    return this.books.cancelEntry(id, b.reason);
  }

  @RequirePermissions('ledger.view')
  @Get('accounts/opening')
  opening() {
    return this.books.opening();
  }

  @RequirePermissions('ledger.report')
  @Put('accounts/opening')
  setOpening(@Body({ schema: openingSchema }) b: { cash: number; bank: number }) {
    return this.books.setOpening(b);
  }

  @RequirePermissions('ledger.view')
  @Get('accounts/day-book')
  dayBook(@Query({ schema: dayBookSchema }) q: { date: string }) {
    return this.books.dayBook(q.date);
  }

  @RequirePermissions('ledger.report')
  @Get('accounts/ledger')
  ledger(@Query({ schema: rangeSchema }) q: Range) {
    return this.books.ledger(q);
  }
}
