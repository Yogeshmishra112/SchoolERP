import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';
import { JsonColumn, UuidColumn, VarcharColumn } from '../../common/database/columns.js';

/** Append-only trail of who changed what. */
@Entity('audit_logs')
@Index(['schoolId', 'createdAt'])
export class AuditLog {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @UuidColumn({ nullable: true })
  schoolId: string | null;

  @UuidColumn({ nullable: true })
  userId: string | null;

  @VarcharColumn(40)
  action: string;

  @VarcharColumn(60)
  entity: string;

  @UuidColumn({ nullable: true })
  entityId: string | null;

  @JsonColumn<Record<string, unknown>>({})
  data: Record<string, unknown>;

  @VarcharColumn(64, { nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  requestId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
