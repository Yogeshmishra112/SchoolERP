import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, JsonColumn, MoneyColumn, PercentColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export interface RelaxationRow {
  category: string;
  general: number;
  discount: number;
  final: number;
}

export interface FineRule {
  /** Day of month after which the fine applies. */
  dueDay: number;
  type: 'None' | 'Fixed' | 'Per Day';
  amount: number;
  maxAmount: number;
}

/** One fee type for a group of classes in a session, with a final amount per relaxation category. */
@Entity('fee_structures')
@Index(['schoolId', 'sessionId', 'feeTypeId'])
export class FeeStructure extends SessionEntity {
  @VarcharColumn(120)
  name: string;

  @UuidColumn()
  feeTypeId: string;

  @JsonColumn<string[]>([])
  classIds: string[];

  @BoolColumn(false)
  optional: boolean;

  @MoneyColumn()
  generalAmount: number;

  @PercentColumn()
  taxPercent: number;

  @MoneyColumn()
  finalAmount: number;

  @JsonColumn<RelaxationRow[]>([])
  relaxations: RelaxationRow[];

  /** Months charged, as `YYYY-MM`. Monthly fees list every session month. */
  @JsonColumn<string[]>([])
  months: string[];

  @JsonColumn<FineRule>({ dueDay: 10, type: 'None', amount: 0, maxAmount: 0 })
  fine: FineRule;

  @BoolColumn(true)
  active: boolean;
}
