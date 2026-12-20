import { Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { IntColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** A staff member's profile photo, one each. In the database (like student photos) so backups have it. */
@Entity('staff_photos')
@Index('uq_staff_photo', ['schoolId', 'staffId'], { unique: true, where: 'deleted_at IS NULL' })
export class StaffPhoto extends TenantEntity {
  @UuidColumn()
  staffId: string;

  @VarcharColumn(20)
  mime: 'image/png' | 'image/jpeg';

  @IntColumn()
  bytes: number;

  @Column({ type: 'bytea', select: false })
  data: Buffer;
}
