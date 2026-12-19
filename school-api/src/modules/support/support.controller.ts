import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { idParam } from '../../common/http/schemas.js';
import { RequestContext } from '../../core/context/request-context.js';
import { ticketListSchema, ticketReplySchema, type TicketListQuery } from '../platform/platform.schemas.js';
import { createTicketSchema, type CreateTicketInput } from './support.schemas.js';
import { TicketsService } from './tickets.service.js';

/** The school side of support: any signed-in school user may raise and follow tickets. */
@Controller('support/tickets')
export class SupportController {
  constructor(private readonly tickets: TicketsService) {}

  @Get() list(@Query({ schema: ticketListSchema }) q: TicketListQuery) { return this.tickets.list(q, RequestContext.schoolId()); }

  @Get(':id') get(@Param('id', idParam) id: string) { return this.tickets.get(id, RequestContext.schoolId()); }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post() create(@Body({ schema: createTicketSchema }) body: CreateTicketInput) { return this.tickets.create(body); }

  @Post(':id/replies') reply(@Param('id', idParam) id: string, @Body({ schema: ticketReplySchema }) body: { text: string }) {
    return this.tickets.reply(id, body.text, 'school', RequestContext.schoolId());
  }
}
