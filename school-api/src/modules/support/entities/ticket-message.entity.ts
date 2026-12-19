import { Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from '../../../common/database/base.entity.js';
import { TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';
import { Ticket } from './ticket.entity.js';

@Entity('ticket_messages')
export class TicketMessage extends BaseEntity {
  @Index()
  @UuidColumn()
  ticketId: string;

  @ManyToOne(() => Ticket, (t) => t.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ticket_id' })
  ticket: Relation<Ticket>;

  @VarcharColumn(10)
  side: 'school' | 'vendor';

  @UuidColumn()
  authorId: string;

  @VarcharColumn(120)
  authorName: string;

  @TextColumn()
  text: string;
}
