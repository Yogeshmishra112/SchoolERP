import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { DateColumn, JsonColumn, MoneyColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export interface ReceiptLine {
  structureId: string;
  feeTypeId: string;
  label: string;
  month: string | null;
  amount: number;
  discount: number;
  fine: number;
  paid: number;
  /** Part of `discount` given automatically by the school's advance-payment rule. */
  autoDiscount?: number;
  /** Late fine waived (not collected) on this line. */
  fineWaived?: number;
}

/** What a receipt did, printed for the parent: dues before and after, credit, where the money went. */
export interface ReceiptSummary {
  received: number;
  dueBefore: number;
  dueAfter: number;
  creditBefore: number;
  creditUsed: number;
  creditAdded: number;
  creditAfter: number;
  /** Every month up to this one is fully paid after this receipt. */
  paidTill: string | null;
  nextDueMonth: string | null;
  nextDueAmount: number;
  autoDiscount: number;
  fineWaived: number;
  waiverReason: string | null;
}

export const RECEIPT_STATUSES = ['Paid', 'Cancelled', 'Bounced'] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

/** Money received from a student. Lines say which fee and month each rupee settles. */
@Entity('fee_receipts')
@Index('uq_receipt_no', ['schoolId', 'receiptNo'], { unique: true })
@Index(['schoolId', 'sessionId', 'studentId'])
@Index(['schoolId', 'sessionId', 'paidOn'])
export class FeeReceipt extends SessionEntity {
  @VarcharColumn(30)
  receiptNo: string;

  @UuidColumn()
  studentId: string;

  @DateColumn()
  paidOn: string;

  @VarcharColumn(20)
  mode: string;

  @VarcharColumn(60, { nullable: true })
  reference: string | null;

  @JsonColumn<ReceiptLine[]>([])
  lines: ReceiptLine[];

  @MoneyColumn()
  gross: number;

  @MoneyColumn()
  discount: number;

  @MoneyColumn()
  fine: number;

  /** Cash (or cheque, UPI…) the parent handed over. lines' paid = total + creditUsed − creditAdded. */
  @MoneyColumn()
  total: number;

  @MoneyColumn({ default: 0 })
  creditUsed: number;

  @MoneyColumn({ default: 0 })
  creditAdded: number;

  @JsonColumn<Partial<ReceiptSummary>>({})
  summary: Partial<ReceiptSummary>;

  @VarcharColumn(20, { default: 'Paid' })
  status: ReceiptStatus;

  @TextColumn({ nullable: true })
  remarks: string | null;

  @UuidColumn()
  collectedBy: string;
}
