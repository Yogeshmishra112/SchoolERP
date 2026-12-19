import { Entity, Index } from 'typeorm';
import { SessionEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { DateColumn, IntColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/**
 * One period of the school day, with its clock times in summer and in winter. A period can be
 * held in one timing only (e.g. 8 periods in summer, 6 in winter); a missing flag means it is held.
 * Times of a timing the period is not held in may be empty.
 */
export interface BellPeriod {
  name: string;
  isBreak: boolean;
  summerStart: string;
  summerEnd: string;
  winterStart: string;
  winterEnd: string;
  inSummer?: boolean;
  inWinter?: boolean;
}

/** The school day for a session: working weekdays (1 = Monday … 7 = Sunday) and the periods. */
@Entity('bell_schedules')
@Index('uq_bell_schedule_session', ['sessionId'], { unique: true, where: 'deleted_at IS NULL' })
export class BellSchedule extends SessionEntity {
  @JsonColumn<number[]>([1, 2, 3, 4, 5, 6])
  days: number[];

  @JsonColumn<BellPeriod[]>([])
  periods: BellPeriod[];
}

/** A room or lab where a class, a period or an exam sitting can take place. */
@Entity('rooms')
@Index('uq_room_name', ['schoolId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
export class Room extends TenantEntity {
  @VarcharColumn(40)
  name: string;

  @IntColumn({ default: 0 })
  capacity: number;

  @VarcharColumn(120, { nullable: true })
  note: string | null;
}

/** One cell of a section's weekly timetable. A teacher and a room are each in one place per day and period. */
@Entity('timetable_slots')
@Index('uq_timetable_slot', ['sessionId', 'classId', 'section', 'day', 'period'], { unique: true, where: 'deleted_at IS NULL' })
@Index('uq_timetable_teacher', ['sessionId', 'staffId', 'day', 'period'], { unique: true, where: 'deleted_at IS NULL AND staff_id IS NOT NULL' })
@Index('uq_timetable_room', ['sessionId', 'roomId', 'day', 'period'], { unique: true, where: 'deleted_at IS NULL AND room_id IS NOT NULL' })
export class TimetableSlot extends SessionEntity {
  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  /** 1 = Monday … 7 = Sunday. */
  @IntColumn()
  day: number;

  /** 1-based position in the bell schedule. */
  @IntColumn()
  period: number;

  @UuidColumn()
  subjectId: string;

  @UuidColumn({ nullable: true })
  staffId: string | null;

  @UuidColumn({ nullable: true })
  roomId: string | null;
}

/** Who takes a period on a date when its teacher is away. A null substitute means the period was left free. */
@Entity('substitutions')
@Index('uq_substitution', ['sessionId', 'date', 'classId', 'section', 'period'], { unique: true, where: 'deleted_at IS NULL' })
@Index('uq_substitution_teacher', ['sessionId', 'date', 'staffId', 'period'], { unique: true, where: 'deleted_at IS NULL AND staff_id IS NOT NULL' })
@Index(['schoolId', 'sessionId', 'date'])
export class Substitution extends SessionEntity {
  @DateColumn()
  date: string;

  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @IntColumn()
  period: number;

  @UuidColumn()
  absentStaffId: string;

  @UuidColumn({ nullable: true })
  staffId: string | null;

  @TextColumn({ nullable: true })
  note: string | null;
}

/** An invigilator in a room for one exam sitting (date and start time). */
@Entity('exam_duties')
@Index('uq_exam_duty_staff', ['sessionId', 'date', 'startTime', 'staffId'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'date'])
export class ExamDuty extends SessionEntity {
  @DateColumn()
  date: string;

  @VarcharColumn(5)
  startTime: string;

  @UuidColumn()
  roomId: string;

  @UuidColumn()
  staffId: string;
}
