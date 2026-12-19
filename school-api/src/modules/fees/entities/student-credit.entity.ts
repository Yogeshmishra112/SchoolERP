import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { DateColumn, MoneyColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** advance: money kept for later (+). used: credit spent on dues (−). refund: paid back (−). reversal: undoes a cancelled or bounced receipt. */
export const CREDIT_KINDS = ['advance', 'used', 'refund', 'reversal'] as const;
export type CreditKind = (typeof CREDIT_KINDS)[number];

/**
 * A student's advance credit, as a ledger: the balance is the sum of the rows. It belongs to the
 * student, not the session, so money paid ahead carries into the next year.
 */
@Entity('student_credits')
@Index(['schoolId', 'studentId'])
export class StudentCredit extends TenantEntity {
  @UuidColumn()
  studentId: string;

  /** The session the entry was made in (for reports); the balance spans sessions. */
  @UuidColumn()
  sessionId: string;

  @VarcharColumn(12)
  kind: CreditKind;

  @MoneyColumn()
  amount: number;

  @UuidColumn({ nullable: true })
  receiptId: string | null;

  @DateColumn()
  onDate: string;

  @VarcharColumn(20, { nullable: true })
  mode: string | null;

  @TextColumn({ nullable: true })
  note: string | null;

  @UuidColumn()
  createdBy: string;
}
