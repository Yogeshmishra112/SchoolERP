import { Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { IntColumn, VarcharColumn } from '../../../common/database/columns.js';

export const SCHOOL_IMAGE_KINDS = ['signature', 'logo'] as const;
export type SchoolImageKind = (typeof SCHOOL_IMAGE_KINDS)[number];

/** One image per school per kind (the principal's signature, the school logo), kept in the database like student photos. */
@Entity('school_images')
@Index('uq_school_image_kind', ['schoolId', 'kind'], { unique: true, where: 'deleted_at IS NULL' })
export class SchoolImage extends TenantEntity {
  @VarcharColumn(10)
  kind: SchoolImageKind;

  @VarcharColumn(20)
  mime: 'image/png' | 'image/jpeg';

  @IntColumn()
  bytes: number;

  @Column({ type: 'bytea', select: false })
  data: Buffer;
}
