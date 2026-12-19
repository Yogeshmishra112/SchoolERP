import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { DateColumn, IntColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/**
 * One class-section's register for one day. The counts are kept with it so the class-wise
 * dashboard reads one row per section instead of counting marks.
 */
@Entity('attendance_registers')
@Index('uq_attendance_register', ['sessionId', 'classId', 'section', 'date'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'date'])
export class AttendanceRegister extends SessionEntity {
  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @DateColumn()
  date: string;

  @UuidColumn()
  takenById: string;

  @VarcharColumn(120)
  takenByName: string;

  @IntColumn({ default: 0 })
  total: number;

  @IntColumn({ default: 0 })
  present: number;

  @IntColumn({ default: 0 })
  absent: number;

  @IntColumn({ default: 0 })
  leave: number;

  @IntColumn({ default: 0 })
  halfDay: number;
}
