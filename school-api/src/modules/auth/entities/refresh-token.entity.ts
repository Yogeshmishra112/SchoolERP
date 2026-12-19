import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/database/base.entity.js';
import { UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** Refresh tokens are stored hashed. A family is one sign-in; reuse of a spent token revokes the family. */
@Entity('refresh_tokens')
export class RefreshToken extends BaseEntity {
  @Index()
  @UuidColumn()
  userId: string;

  @Index()
  @UuidColumn()
  familyId: string;

  @Index('uq_refresh_hash', { unique: true })
  @VarcharColumn(64)
  tokenHash: string;

  /** The school picked in this sign-in, so a refresh keeps it. */
  @UuidColumn({ nullable: true })
  schoolId: string | null;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @VarcharColumn(255, { nullable: true })
  userAgent: string | null;

  @VarcharColumn(64, { nullable: true })
  ip: string | null;
}
