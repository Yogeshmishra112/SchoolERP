import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { DateColumn, IntColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** Who teaches a subject in one section this session (subject allocation). Drives syllabus progress, marks, homework and the timetable. */
@Entity('subject_teachers')
@Index('uq_subject_teacher', ['sessionId', 'classId', 'section', 'subjectId'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'staffId'])
export class SubjectTeacher extends SessionEntity {
  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @UuidColumn()
  subjectId: string;

  @UuidColumn()
  staffId: string;

  /** Periods a week this teacher takes the subject in this section; empty = not planned yet. */
  @IntColumn({ nullable: true })
  periodsPerWeek: number | null;
}

/** One chapter of a class's syllabus for a subject, grouped into numbered units. Same for every section. */
@Entity('syllabus_chapters')
@Index(['schoolId', 'sessionId', 'classId', 'subjectId'])
export class SyllabusChapter extends SessionEntity {
  @UuidColumn()
  classId: string;

  @UuidColumn()
  subjectId: string;

  @IntColumn()
  unitNo: number;

  @VarcharColumn(120)
  unitName: string;

  /** Order inside the subject (1, 2, 3… across units). */
  @IntColumn()
  position: number;

  @VarcharColumn(160)
  name: string;

  @JsonColumn<string[]>([])
  topics: string[];

  /** Periods planned to teach it. */
  @IntColumn({ nullable: true })
  periods: number | null;

  /** Month it should be finished by (YYYY-MM): how the tracker knows a section is behind. */
  @VarcharColumn(7, { nullable: true })
  targetMonth: string | null;
}

export const PROGRESS_STATUSES = ['InProgress', 'Completed'] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];

/** How far one section has got with one chapter. No row = not started. */
@Entity('syllabus_progress')
@Index('uq_syllabus_progress', ['sessionId', 'chapterId', 'section'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'classId', 'section'])
export class SyllabusProgress extends SessionEntity {
  @UuidColumn()
  chapterId: string;

  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @UuidColumn()
  subjectId: string;

  @VarcharColumn(12)
  status: ProgressStatus;

  @DateColumn({ nullable: true })
  startedOn: string | null;

  @DateColumn({ nullable: true })
  completedOn: string | null;

  @IntColumn({ nullable: true })
  periodsTaken: number | null;

  @TextColumn({ nullable: true })
  note: string | null;

  /** Staff member who last updated it (null when an admin without a staff record did). */
  @UuidColumn({ nullable: true })
  staffId: string | null;

  @UuidColumn()
  updatedBy: string;
}
