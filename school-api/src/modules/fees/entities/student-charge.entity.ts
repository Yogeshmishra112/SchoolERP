import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { MoneyColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** A one-off charge on one student in one session, such as a cheque bounce charge. Collected like any fee. */
@Entity('student_charges')
@Index(['schoolId', 'sessionId', 'studentId'])
export class StudentCharge extends SessionEntity {
  @UuidColumn()
  studentId: string;

  @VarcharColumn(80)
  label: string;

  @MoneyColumn()
  amount: number;

  @TextColumn({ nullable: true })
  reason: string | null;

  /** The bounced receipt that caused it, if any. */
  @UuidColumn({ nullable: true })
  receiptId: string | null;

  @UuidColumn()
  createdBy: string;
}
