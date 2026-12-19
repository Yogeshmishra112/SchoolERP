import { Column, Entity, Index, type ColumnOptions } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, IntColumn, JsonColumn, PercentColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';
import { decimalTransformer } from '../../../common/database/transformers.js';

/** Marks: up to 9999.99, kept exact (numeric), read back as numbers. */
const MarksColumn = (options: ColumnOptions = {}) =>
  Column({ type: 'numeric', precision: 6, scale: 2, transformer: decimalTransformer, ...options });

export const EXAM_KINDS = ['Unit Test', 'Class Test', 'Half Yearly', 'Pre Board', 'Annual', 'Other'] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];

/** Draft: being set up. Open: marks entry. Locked: marks final, report cards print. Published: result counts for promotion. */
export const EXAM_STATUSES = ['Draft', 'Open', 'Locked', 'Published'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export interface GradeBand {
  /** Lowest percentage for this grade (inclusive). */
  min: number;
  grade: string;
  remark?: string;
}

/** Grading and passing rules of one session (one row per session). */
@Entity('exam_settings')
@Index('uq_exam_settings_session', ['sessionId'], { unique: true, where: 'deleted_at IS NULL' })
export class ExamSettings extends SessionEntity {
  /** A subject is passed at this percentage of its maximum unless the exam sets its own pass marks. */
  @PercentColumn({ default: 33 })
  passPercent: number;

  /** Failing in this many subjects or fewer gives Compartment instead of Fail (0 = no compartment). */
  @IntColumn({ default: 2 })
  compartmentMax: number;

  /** Highest band first. */
  @JsonColumn<GradeBand[]>([])
  grades: GradeBand[];

  @BoolColumn(true)
  showRank: boolean;
}

/** One exam of one class (its sections share subjects and marks scheme). */
@Entity('exams')
@Index('uq_exam_name', ['sessionId', 'classId', 'name'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'classId'])
export class Exam extends SessionEntity {
  @VarcharColumn(80)
  name: string;

  @VarcharColumn(20)
  kind: ExamKind;

  @UuidColumn()
  classId: string;

  @JsonColumn<string[]>([])
  sections: string[];

  @DateColumn({ nullable: true })
  startDate: string | null;

  @DateColumn({ nullable: true })
  endDate: string | null;

  @VarcharColumn(12, { default: 'Draft' })
  status: ExamStatus;

  /** Share in the final (session) result; 0 = not counted. */
  @PercentColumn({ default: 0 })
  weight: number;

  @TextColumn({ nullable: true })
  note: string | null;
}

/** A paper of an exam: subject, maximum marks, pass marks and date. */
@Entity('exam_subjects')
@Index('uq_exam_subject', ['examId', 'subjectId'], { unique: true, where: 'deleted_at IS NULL' })
export class ExamSubject extends SessionEntity {
  @UuidColumn()
  examId: string;

  @UuidColumn()
  subjectId: string;

  @MarksColumn()
  maxTheory: number;

  @MarksColumn({ default: 0 })
  maxPractical: number;

  /** Marks needed to pass (theory + practical); null = the session's pass percentage. */
  @MarksColumn({ nullable: true })
  passMarks: number | null;

  @DateColumn({ nullable: true })
  examDate: string | null;

  /** Sitting time (HH:MM), set with the date sheet. */
  @VarcharColumn(5, { nullable: true })
  startTime: string | null;

  @VarcharColumn(5, { nullable: true })
  endTime: string | null;

  @IntColumn()
  position: number;
}

/** A student's marks in one paper. Absent means no marks (counted as 0, shown AB). */
@Entity('exam_marks')
@Index('uq_exam_mark', ['examSubjectId', 'studentId'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'examId', 'section'])
@Index(['schoolId', 'sessionId', 'studentId'])
export class ExamMark extends SessionEntity {
  @UuidColumn()
  examId: string;

  @UuidColumn()
  examSubjectId: string;

  @UuidColumn()
  subjectId: string;

  @UuidColumn()
  studentId: string;

  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @MarksColumn({ nullable: true })
  theory: number | null;

  @MarksColumn({ nullable: true })
  practical: number | null;

  @BoolColumn(false)
  absent: boolean;

  @UuidColumn()
  enteredBy: string;
}

/** Class teacher's remark for a student on one exam's report card. */
@Entity('exam_remarks')
@Index('uq_exam_remark', ['examId', 'studentId'], { unique: true, where: 'deleted_at IS NULL' })
export class ExamRemark extends SessionEntity {
  @UuidColumn()
  examId: string;

  @UuidColumn()
  studentId: string;

  @VarcharColumn(300)
  remark: string;
}
