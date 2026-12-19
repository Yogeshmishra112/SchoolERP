import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, JsonColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';
import type { Permission, Role } from '../../../common/auth/permissions.js';
import { User } from './user.entity.js';

/** A user's seat in one school: role, own permission list, optional staff record. */
@Entity('school_memberships')
@Index('uq_membership_user_school', ['userId', 'schoolId'], { unique: true })
export class Membership extends BaseEntity {
  @Index()
  @UuidColumn()
  schoolId: string;

  @UuidColumn()
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @VarcharColumn(20)
  role: Role;

  @JsonColumn<Permission[]>([])
  permissions: Permission[];

  @UuidColumn({ nullable: true })
  staffId: string | null;

  @BoolColumn(true)
  active: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  lastUsedAt: Date | null;
}
