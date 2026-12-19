import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { MoneyColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export const CONCESSION_KINDS = ['Percent', 'Amount'] as const;
export type ConcessionKind = (typeof CONCESSION_KINDS)[number];

/**
 * A standing scholarship or concession: a student pays less of one fee type, every month from
 * `fromMonth` to `untilMonth` (null = to the end of the session). Months already paid keep their amount.
 */
@Entity('fee_concessions')
@Index('idx_fee_concessions_student', ['schoolId', 'sessionId', 'studentId'])
export class FeeConcession extends SessionEntity {
  @UuidColumn()
  studentId: string;

  /** A fee type id, or 'transport'. */
  @VarcharColumn(40)
  feeTypeId: string;

  @VarcharColumn(8)
  kind: ConcessionKind;

  /** Percent (0–100) or rupees off each month's charge. */
  @MoneyColumn()
  value: number;

  @VarcharColumn(7)
  fromMonth: string;

  @VarcharColumn(7, { nullable: true })
  untilMonth: string | null;

  @VarcharColumn(160)
  reason: string;

  @VarcharColumn(120)
  approvedByName: string;

  @TextColumn({ nullable: true })
  note: string | null;
}
