import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, VarcharColumn } from '../../../common/database/columns.js';

@Entity('fee_types')
@Index('uq_fee_type_name', ['schoolId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class FeeType extends TenantEntity {
  @VarcharColumn(80)
  name: string;

  /** Monthly fees repeat each session month; one-time fees are charged once. */
  @VarcharColumn(20, { default: 'Monthly' })
  frequency: 'Monthly' | 'One Time' | 'Quarterly' | 'Yearly';

  @BoolColumn(true)
  active: boolean;
}
