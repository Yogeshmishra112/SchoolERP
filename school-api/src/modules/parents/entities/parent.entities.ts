import { Column, Entity, Index } from 'typeorm';
import { BaseEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, IntColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/**
 * One family's sign-in to one school's parent app: the school and a mobile number. Kept apart from
 * staff users, so a number only has to be unique within a school (a parent with children in two
 * schools, or a teacher who is also a parent, never clashes).
 */
@Entity('parent_accounts')
@Index('uq_parent_school_mobile', ['schoolId', 'mobile'], { unique: true, where: 'deleted_at IS NULL' })
export class ParentAccount extends TenantEntity {
  @VarcharColumn(10)
  mobile: string;

  /** Shown in the app and on the slip: the father's (or mother's) name from the student record. */
  @VarcharColumn(120)
  name: string;

  @VarcharColumn(255, { select: false })
  passwordHash: string;

  /** True while the temporary password from the office is in use. */
  @BoolColumn(true)
  mustChangePassword: boolean;

  /** False when the school has blocked this sign-in. */
  @BoolColumn(true)
  active: boolean;

  @IntColumn({ default: 0 })
  failedLogins: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  /** When the office last issued a temporary password (created or reset). */
  @Column({ type: 'timestamptz', nullable: true })
  passwordIssuedAt: Date | null;
}

/** A student a parent sign-in can see. Rebuilt from the students' mobile numbers by "Create parent logins". */
@Entity('parent_children')
@Index('uq_parent_child', ['parentId', 'studentId'], { unique: true })
export class ParentChild extends BaseEntity {
  @Index()
  @UuidColumn()
  schoolId: string;

  @Index()
  @UuidColumn()
  parentId: string;

  @Index()
  @UuidColumn()
  studentId: string;
}

/** Parent app refresh tokens, stored hashed. A family is one sign-in on one device; reusing a spent token revokes it. */
@Entity('parent_refresh_tokens')
export class ParentRefreshToken extends BaseEntity {
  @Index()
  @UuidColumn()
  parentId: string;

  @Index()
  @UuidColumn()
  familyId: string;

  @Index('uq_parent_refresh_hash', { unique: true })
  @VarcharColumn(64)
  tokenHash: string;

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
