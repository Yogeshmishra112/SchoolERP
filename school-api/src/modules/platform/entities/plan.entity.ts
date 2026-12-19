import { Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, IntColumn, JsonColumn, MoneyColumn, TextColumn, VarcharColumn } from '../../../common/database/columns.js';

@Entity('plans')
export class Plan extends BaseEntity {
  @Index('uq_plans_code', { unique: true })
  @VarcharColumn(30)
  code: string;

  @VarcharColumn(80)
  name: string;

  /** Price per student for a full year; shorter periods are pro rata. */
  @MoneyColumn()
  pricePerStudent: number;

  @IntColumn({ default: 300 })
  defaultLimit: number;

  @JsonColumn<string[]>([])
  modules: string[];

  @TextColumn({ default: '' })
  description: string;

  @BoolColumn(true)
  active: boolean;

  @IntColumn({ default: 0 })
  sortOrder: number;
}
