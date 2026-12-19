import { Column, Entity, Index } from 'typeorm';
import { SoftDeleteEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, IntColumn, VarcharColumn } from '../../../common/database/columns.js';

/** A global login. One user can belong to many schools through memberships. */
@Entity('users')
@Index('uq_users_email', ['email'], { unique: true, where: 'email IS NOT NULL AND deleted_at IS NULL' })
@Index('uq_users_mobile', ['mobile'], { unique: true, where: 'mobile IS NOT NULL AND deleted_at IS NULL' })
export class User extends SoftDeleteEntity {
  @VarcharColumn(120)
  name: string;

  @VarcharColumn(160, { nullable: true })
  email: string | null;

  @VarcharColumn(15, { nullable: true })
  mobile: string | null;

  @Column({ type: 'varchar', length: 200, select: false })
  passwordHash: string;

  @BoolColumn(false)
  isSuperAdmin: boolean;

  @BoolColumn(true)
  active: boolean;

  @BoolColumn(false)
  mustChangePassword: boolean;

  @IntColumn({ default: 0 })
  failedLogins: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;
}
