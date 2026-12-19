import { Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/database/base.entity.js';
import { DateColumn, IntColumn, MoneyColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** One subscription invoice the vendor recorded against a school. */
@Entity('subscription_payments')
@Index(['schoolId', 'paidOn'])
export class SubscriptionPayment extends BaseEntity {
  @UuidColumn()
  schoolId: string;

  @Index('uq_subscription_invoice', { unique: true })
  @VarcharColumn(30)
  invoiceNo: string;

  @DateColumn()
  paidOn: string;

  @DateColumn()
  periodStart: string;

  @DateColumn()
  periodEnd: string;

  @UuidColumn()
  planId: string;

  @IntColumn()
  studentLimit: number;

  @MoneyColumn()
  amount: number;

  @VarcharColumn(20)
  mode: string;

  @VarcharColumn(60, { default: '' })
  reference: string;

  @UuidColumn({ nullable: true })
  recordedBy: string | null;
}
