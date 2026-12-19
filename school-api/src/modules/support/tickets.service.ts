import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { newId } from '../../common/utils/id.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { School } from '../platform/entities/school.entity.js';
import { toTicket } from '../platform/platform.mappers.js';
import type { TicketListQuery } from '../platform/platform.schemas.js';
import { Ticket, type TicketStatus } from './entities/ticket.entity.js';
import { TicketMessage } from './entities/ticket-message.entity.js';
import type { CreateTicketInput } from './support.schemas.js';

/**
 * Support tickets from both sides. A school sees only its own (filter is the actor's school,
 * never a parameter); the vendor sees all. Replies append to the thread.
 */
@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(Ticket) private readonly tickets: Repository<Ticket>,
    @InjectRepository(School) private readonly schools: Repository<School>,
    private readonly tx: TransactionService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
  ) {}

  private async withNames(rows: Ticket[]) {
    const ids = [...new Set(rows.map((t) => t.schoolId))];
    const schools = ids.length ? await this.schools.find({ where: ids.map((id) => ({ id })), select: { id: true, name: true } }) : [];
    const names = new Map(schools.map((s) => [s.id, s.name]));
    return rows.map((t) => toTicket(t, names.get(t.schoolId)));
  }

  /** `schoolId` is forced to the caller's school on the school side. */
  async list(query: Partial<TicketListQuery>, schoolId: string | null) {
    const qb = this.tickets.createQueryBuilder('t').leftJoinAndSelect('t.messages', 'm').orderBy('t.updatedAt', 'DESC');
    const scope = schoolId ?? query.schoolId;
    if (scope) qb.andWhere('t.schoolId = :sid', { sid: scope });
    if (query.status === 'Active') qb.andWhere("t.status <> 'Resolved'");
    else if (query.status) qb.andWhere('t.status = :st', { st: query.status });
    if (query.q) qb.andWhere('(t.title ILIKE :q OR t.number ILIKE :q)', { q: `%${query.q.replace(/[%_\\]/g, '\\$&')}%` });
    return this.withNames(await qb.take(200).getMany());
  }

  async get(id: string, schoolId: string | null) {
    const ticket = await this.tickets.findOne({ where: schoolId ? { id, schoolId } : { id }, relations: { messages: true } });
    if (!ticket) throw NotFound('Ticket');
    return (await this.withNames([ticket]))[0]!;
  }

  async create(input: CreateTicketInput) {
    const schoolId = RequestContext.schoolId();
    const actor = RequestContext.actor();
    const id = await this.tx.run(async (m) => {
      const number = await this.sequences.format('platform', 'ticket', 'TKT-', 4);
      const ticket = m.getRepository(Ticket).create({
        id: newId(),
        schoolId,
        number,
        kind: input.kind,
        module: input.module,
        title: input.title,
        severity: input.severity,
        status: 'Open',
        raisedBy: actor.userId,
        screen: input.screen ?? null,
      });
      await m.save(ticket);
      await m.getRepository(TicketMessage).insert({ id: newId(), ticketId: ticket.id, side: 'school', authorId: actor.userId, authorName: actor.name, text: input.text });
      await this.audit.record('support.ticket_created', 'Ticket', ticket.id, { number }, schoolId);
      return ticket.id;
    });
    return this.get(id, schoolId);
  }

  /** A vendor reply moves an Open ticket to In Progress; a school reply reopens a Resolved one. */
  async reply(id: string, text: string, side: 'school' | 'vendor', schoolId: string | null) {
    const actor = RequestContext.actor();
    const ticket = await this.tickets.findOne({ where: schoolId ? { id, schoolId } : { id } });
    if (!ticket) throw NotFound('Ticket');
    await this.tx.run(async (m) => {
      await m.getRepository(TicketMessage).insert({ id: newId(), ticketId: id, side, authorId: actor.userId, authorName: side === 'vendor' ? 'SchoolERP Support' : actor.name, text });
      const next: TicketStatus = side === 'vendor' && ticket.status === 'Open' ? 'In Progress' : side === 'school' && ticket.status === 'Resolved' ? 'Open' : ticket.status;
      await m.getRepository(Ticket).update(id, { status: next, updatedAt: new Date() });
    });
    return this.get(id, schoolId);
  }

  async setStatus(id: string, status: TicketStatus) {
    const ticket = await this.tickets.findOne({ where: { id } });
    if (!ticket) throw NotFound('Ticket');
    if (ticket.status === status) throw RuleViolation(`Ticket is already ${status}`);
    await this.tickets.update(id, { status });
    await this.audit.record('support.ticket_status', 'Ticket', id, { status }, ticket.schoolId);
    return this.get(id, null);
  }
}
