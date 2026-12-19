import { Entity, Index, OneToMany, type Relation } from 'typeorm';
import { BaseEntity } from '../../../common/database/base.entity.js';
import { TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';
import { TicketMessage } from './ticket-message.entity.js';

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved';

/** A support request from a school to the vendor (not a student complaint). */
@Entity('tickets')
@Index(['schoolId', 'createdAt'])
export class Ticket extends BaseEntity {
  @UuidColumn()
  schoolId: string;

  @Index('uq_ticket_number', { unique: true })
  @VarcharColumn(20)
  number: string;

  @VarcharColumn(40)
  kind: string;

  @VarcharColumn(60)
  module: string;

  @VarcharColumn(200)
  title: string;

  @VarcharColumn(60)
  severity: string;

  @VarcharColumn(20, { default: 'Open' })
  status: TicketStatus;

  @UuidColumn()
  raisedBy: string;

  @TextColumn({ nullable: true })
  screen: string | null;

  @OneToMany(() => TicketMessage, (m) => m.ticket, { cascade: ['insert'] })
  messages: Relation<TicketMessage[]>;
}
