import { Entity, Index } from 'typeorm';
import { SessionEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, IntColumn, JsonColumn, MoneyColumn, PercentColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';
import type { HeadCalc, HeadType, SlipLine, StructureLine, SystemHead } from '../payroll-calculator.js';

/** An earning or deduction a school pays or takes: Basic, HRA, PF… */
@Entity('salary_heads')
@Index('uq_salary_head_name', ['schoolId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class SalaryHead extends TenantEntity {
  @VarcharColumn(60)
  name: string;

  @VarcharColumn(10)
  type: HeadType;

  @VarcharColumn(20, { default: 'Fixed' })
  calc: HeadCalc;

  @PercentColumn()
  rate: number;

  @BoolColumn(true)
  prorate: boolean;

  @VarcharColumn(10, { nullable: true })
  system: SystemHead | null;

  @IntColumn({ default: 0 })
  sortOrder: number;

  @BoolColumn(true)
  active: boolean;
}

/** One staff member's monthly salary: which heads apply and their amounts. */
@Entity('salary_structures')
@Index('uq_salary_structure_staff', ['schoolId', 'staffId'], { unique: true, where: 'deleted_at IS NULL' })
export class SalaryStructure extends TenantEntity {
  @UuidColumn()
  staffId: string;

  @JsonColumn<StructureLine[]>([])
  lines: StructureLine[];

  @DateColumn({ nullable: true })
  effectiveFrom: string | null;
}

export const PAYSLIP_STATUSES = ['Requested', 'Approved', 'Rejected', 'Paid'] as const;
export type PayslipStatus = (typeof PAYSLIP_STATUSES)[number];

/** A month's pay for one staff member. Lines are a snapshot: later head changes do not alter it. */
@Entity('payslips')
@Index('uq_payslip_no', ['schoolId', 'slipNo'], { unique: true })
@Index('uq_payslip_staff_month', ['schoolId', 'staffId', 'month'], { unique: true, where: `deleted_at IS NULL AND status <> 'Rejected'` })
@Index(['schoolId', 'month'])
export class Payslip extends SessionEntity {
  @VarcharColumn(30)
  slipNo: string;

  @UuidColumn()
  staffId: string;

  /** "YYYY-MM". */
  @VarcharColumn(7)
  month: string;

  @IntColumn()
  daysInMonth: number;

  @PercentColumn()
  unpaidDays: number;

  @PercentColumn()
  payDays: number;

  @JsonColumn<SlipLine[]>([])
  lines: SlipLine[];

  @MoneyColumn()
  earnings: number;

  @MoneyColumn()
  deductions: number;

  @MoneyColumn()
  net: number;

  @MoneyColumn()
  paid: number;

  @VarcharColumn(10, { default: 'Requested' })
  status: PayslipStatus;

  @UuidColumn({ nullable: true })
  advanceId: string | null;

  @UuidColumn({ nullable: true })
  securityId: string | null;

  @TextColumn({ nullable: true })
  remarks: string | null;

  @TextColumn({ nullable: true })
  rejectReason: string | null;

  @UuidColumn()
  createdBy: string;

  @UuidColumn({ nullable: true })
  approvedBy: string | null;
}

/** Salary paid ahead, recovered from later payslips. */
@Entity('salary_advances')
@Index(['schoolId', 'staffId'])
export class SalaryAdvance extends TenantEntity {
  @UuidColumn()
  staffId: string;

  @MoneyColumn()
  amount: number;

  @MoneyColumn()
  monthlyRecovery: number;

  @MoneyColumn()
  recovered: number;

  @DateColumn()
  givenOn: string;

  @VarcharColumn(10, { default: 'Open' })
  status: 'Open' | 'Closed';

  @TextColumn({ nullable: true })
  remarks: string | null;
}

/** Money held back from salary as a deposit, paid back when the staff member leaves. */
@Entity('security_deposits')
@Index(['schoolId', 'staffId'])
export class SecurityDeposit extends TenantEntity {
  @UuidColumn()
  staffId: string;

  @MoneyColumn()
  target: number;

  @MoneyColumn()
  monthlyDeduction: number;

  @MoneyColumn()
  held: number;

  @DateColumn()
  since: string;

  @VarcharColumn(12, { default: 'Collecting' })
  status: 'Collecting' | 'Held' | 'Refunded';

  @DateColumn({ nullable: true })
  refundedOn: string | null;
}

export const SALARY_TXN_KINDS = ['Salary', 'Advance', 'Security refund'] as const;
export type SalaryTxnKind = (typeof SALARY_TXN_KINDS)[number];

/** Every rupee paid out to staff: salary, advances and security refunds. */
@Entity('salary_transactions')
@Index('uq_salary_txn_no', ['schoolId', 'txnNo'], { unique: true })
@Index(['schoolId', 'paidOn'])
export class SalaryTransaction extends SessionEntity {
  @VarcharColumn(30)
  txnNo: string;

  @UuidColumn()
  staffId: string;

  @VarcharColumn(16)
  kind: SalaryTxnKind;

  @UuidColumn({ nullable: true })
  payslipId: string | null;

  @UuidColumn({ nullable: true })
  advanceId: string | null;

  @UuidColumn({ nullable: true })
  securityId: string | null;

  @DateColumn()
  paidOn: string;

  @MoneyColumn()
  amount: number;

  @VarcharColumn(20)
  mode: string;

  @VarcharColumn(60, { nullable: true })
  reference: string | null;

  @TextColumn({ nullable: true })
  remarks: string | null;

  @UuidColumn()
  paidBy: string;
}
