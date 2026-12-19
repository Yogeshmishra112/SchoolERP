import { Entity, Index } from 'typeorm';
import { SessionEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, JsonColumn, MoneyColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export const ENTRY_KINDS = ['Income', 'Expense'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

/** What money is spent on (electricity, stationery…) or comes from besides fees (donation, book sale…). */
@Entity('account_heads')
@Index('uq_account_head_name', ['schoolId', 'kind', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class AccountHead extends TenantEntity {
  @VarcharColumn(10)
  kind: EntryKind;

  @VarcharColumn(60)
  name: string;

  @BoolColumn(true)
  active: boolean;
}

/** An expense, or income that is not a fee. Never deleted: a mistake is cancelled with a reason. */
@Entity('ledger_entries')
@Index('uq_ledger_entry_no', ['schoolId', 'entryNo'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_ledger_entries_date', ['schoolId', 'sessionId', 'date'])
export class LedgerEntry extends SessionEntity {
  @VarcharColumn(20)
  entryNo: string;

  @VarcharColumn(10)
  kind: EntryKind;

  @DateColumn()
  date: string;

  @UuidColumn()
  headId: string;

  @MoneyColumn()
  amount: number;

  @VarcharColumn(20)
  mode: string;

  /** Paid to (expense) or received from (income). */
  @VarcharColumn(120, { nullable: true })
  party: string | null;

  /** Bill, voucher or cheque number. */
  @VarcharColumn(60, { nullable: true })
  reference: string | null;

  @TextColumn({ nullable: true })
  note: string | null;

  @JsonColumn<string[]>([])
  attachmentIds: string[];

  @VarcharColumn(10, { default: 'Active' })
  status: 'Active' | 'Cancelled';

  @VarcharColumn(200, { nullable: true })
  cancelReason: string | null;

  @VarcharColumn(120)
  createdByName: string;
}

/** Cash in hand and money in the bank when the session's books start. */
@Entity('ledger_openings')
@Index('uq_ledger_opening', ['schoolId', 'sessionId'], { unique: true, where: 'deleted_at IS NULL' })
export class LedgerOpening extends SessionEntity {
  @MoneyColumn({ default: 0 })
  cash: number;

  @MoneyColumn({ default: 0 })
  bank: number;
}
