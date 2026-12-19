import { Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { IntColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export const PHOTO_KINDS = ['student', 'father', 'mother', 'guardian'] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];
export const PHOTO_MAX_BYTES = 512 * 1024;

/** One photo per student per kind. Kept in the database so backups and every API instance have it. */
@Entity('student_photos')
@Index('uq_student_photo_kind', ['schoolId', 'studentId', 'kind'], { unique: true, where: 'deleted_at IS NULL' })
export class StudentPhoto extends TenantEntity {
  @UuidColumn()
  studentId: string;

  @VarcharColumn(10)
  kind: PhotoKind;

  @VarcharColumn(20)
  mime: 'image/png' | 'image/jpeg';

  @IntColumn()
  bytes: number;

  @Column({ type: 'bytea', select: false })
  data: Buffer;
}
