import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, IntColumn, VarcharColumn } from '../../../common/database/columns.js';

/** An academic year. Exactly one is active per school (partial unique index). */
@Entity('academic_sessions')
@Index('uq_session_name', ['schoolId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
@Index('uq_session_active', ['schoolId'], { unique: true, where: 'active AND deleted_at IS NULL' })
export class AcademicSession extends TenantEntity {
  @VarcharColumn(20)
  name: string;

  @DateColumn()
  startDate: string;

  @DateColumn()
  endDate: string;

  @VarcharColumn(5)
  summerFrom: string;

  @VarcharColumn(5)
  summerTo: string;

  @VarcharColumn(5)
  winterFrom: string;

  @VarcharColumn(5)
  winterTo: string;

  @VarcharColumn(10, { default: 'Summer' })
  activeTiming: 'Summer' | 'Winter';

  @IntColumn({ default: 0 })
  studentLimit: number;

  @BoolColumn(false)
  active: boolean;
}
