import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { School } from '../platform/entities/school.entity.js';
import { Ticket } from './entities/ticket.entity.js';
import { TicketMessage } from './entities/ticket-message.entity.js';
import { SupportController } from './support.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Ticket, TicketMessage, School])],
  controllers: [SupportController],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class SupportModule {}
