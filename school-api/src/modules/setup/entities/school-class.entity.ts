import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { IntColumn, JsonColumn, VarcharColumn } from '../../../common/database/columns.js';

/** A class is class + stream; sections hang off it (spec: `Nursery-ALL` section A). */
@Entity('classes')
@Index('uq_class_stream', ['schoolId', 'name', 'stream'], { unique: true, where: 'deleted_at IS NULL' })
export class SchoolClass extends TenantEntity {
  @VarcharColumn(30)
  name: string;

  @VarcharColumn(30, { default: 'ALL' })
  stream: string;

  @JsonColumn<string[]>(['A'])
  sections: string[];

  /** Order on lists (Nursery before 1st). */
  @IntColumn({ default: 0 })
  sortOrder: number;
}
