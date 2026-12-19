import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

@Entity('departments')
@Index('uq_department_name', ['schoolId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class Department extends TenantEntity {
  @VarcharColumn(80)
  name: string;

  /** Head of department (a staff id). */
  @UuidColumn({ nullable: true })
  hodId: string | null;
}
