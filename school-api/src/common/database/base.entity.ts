import { BeforeInsert, CreateDateColumn, DeleteDateColumn, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { newId } from '../utils/id.js';
import { UuidColumn } from './columns.js';

/** Platform-level rows (users, schools, plans). */
export abstract class BaseEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;

  @BeforeInsert()
  protected assignId() {
    this.id ??= newId();
  }
}

export abstract class SoftDeleteEntity extends BaseEntity {
  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt: Date | null;
}

/** Rows owned by one school. `school_id` leads every index on these tables. */
export abstract class TenantEntity extends SoftDeleteEntity {
  @Index()
  @UuidColumn({ name: 'school_id' })
  schoolId: string;
}

/** Rows owned by one school *and* one academic session. */
export abstract class SessionEntity extends TenantEntity {
  @Index()
  @UuidColumn({ name: 'session_id' })
  sessionId: string;
}
