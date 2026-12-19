import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { JsonColumn, VarcharColumn } from '../../../common/database/columns.js';

@Entity('subjects')
@Index('uq_subject_name', ['schoolId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class Subject extends TenantEntity {
  @VarcharColumn(80)
  name: string;

  @VarcharColumn(20, { nullable: true })
  code: string | null;

  @VarcharColumn(20, { default: 'Theory' })
  type: 'Theory' | 'Practical' | 'Both';

  /** Classes that study it. */
  @JsonColumn<string[]>([])
  classIds: string[];
}
