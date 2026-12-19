import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Platform } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { TicketsService } from '../support/tickets.service.js';
import { PlatformService } from './platform.service.js';
import {
  changePlanSchema,
  planSchema,
  registerSchoolSchema,
  renewSchema,
  schoolListSchema,
  statusSchema,
  ticketListSchema,
  ticketReplySchema,
  ticketStatusSchema,
  vendorSchema,
  type ChangePlanInput,
  type PlanInput,
  type RegisterSchoolInput,
  type RenewInput,
  type SchoolListQuery,
  type StatusInput,
  type TicketListQuery,
  type VendorInput,
} from './platform.schemas.js';

/** Vendor console. Every route requires the super admin (`@Platform`). */
@Platform()
@Controller('platform')
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly tickets: TicketsService,
  ) {}

  @Get('state') state() { return this.platform.state(); }
  @Get('dashboard') dashboard() { return this.platform.dashboard(); }

  @Get('schools') schools(@Query({ schema: schoolListSchema }) q: SchoolListQuery) { return this.platform.listSchools(q); }
  @Get('schools/:id') school(@Param('id', idParam) id: string) { return this.platform.getSchool(id); }
  @Post('schools') register(@Body({ schema: registerSchoolSchema }) b: RegisterSchoolInput) { return this.platform.registerSchool(b); }
  @Post('schools/:id/renew') renew(@Param('id', idParam) id: string, @Body({ schema: renewSchema }) b: RenewInput) { return this.platform.renew(id, b); }
  @Patch('schools/:id/plan') changePlan(@Param('id', idParam) id: string, @Body({ schema: changePlanSchema }) b: ChangePlanInput) { return this.platform.changePlan(id, b); }
  @Patch('schools/:id/status') status(@Param('id', idParam) id: string, @Body({ schema: statusSchema }) b: StatusInput) { return this.platform.setStatus(id, b); }

  @Get('plans') plans() { return this.platform.listPlans(); }
  @Post('plans') createPlan(@Body({ schema: planSchema }) b: PlanInput) { return this.platform.createPlan(b); }
  @Put('plans/:id') updatePlan(@Param('id', idParam) id: string, @Body({ schema: planSchema }) b: PlanInput) { return this.platform.updatePlan(id, b); }

  @Get('settings/vendor') vendor() { return this.platform.vendor(); }
  @Put('settings/vendor') saveVendor(@Body({ schema: vendorSchema }) b: VendorInput) { return this.platform.saveVendor(b); }

  @Get('tickets') listTickets(@Query({ schema: ticketListSchema }) q: TicketListQuery) { return this.tickets.list(q, null); }
  @Get('tickets/:id') ticket(@Param('id', idParam) id: string) { return this.tickets.get(id, null); }
  @Post('tickets/:id/replies') reply(@Param('id', idParam) id: string, @Body({ schema: ticketReplySchema }) b: { text: string }) { return this.tickets.reply(id, b.text, 'vendor', null); }
  @Patch('tickets/:id/status') ticketStatus(@Param('id', idParam) id: string, @Body({ schema: ticketStatusSchema }) b: { status: 'Open' | 'In Progress' | 'Resolved' }) { return this.tickets.setStatus(id, b.status); }
}
