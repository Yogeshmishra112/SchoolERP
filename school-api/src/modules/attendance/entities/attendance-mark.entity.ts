import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { DateColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** P present · A absent · L leave · H half day. */
export const MARKS = ['P', 'A', 'L', 'H'] as const;
export type Mark = (typeof MARKS)[number];

/** One student on one register. Date and class are copied in so history and absentee lists need no join. */
@Entity('attendance_marks')
@Index('uq_attendance_mark', ['registerId', 'studentId'], { unique: true })
@Index(['schoolId', 'sessionId', 'studentId', 'date'])
@Index(['schoolId', 'date', 'status'])
export class AttendanceMark extends SessionEntity {
  @UuidColumn()
  registerId: string;

  @UuidColumn()
  studentId: string;

  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @DateColumn()
  date: string;

  @VarcharColumn(1)
  status: Mark;

  @VarcharColumn(120, { nullable: true })
  remark: string | null;
}
