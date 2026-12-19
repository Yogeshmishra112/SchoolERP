import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { DateColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** Homework set for one section in one subject. */
@Entity('homework')
@Index('idx_homework_section', ['schoolId', 'sessionId', 'classId', 'section', 'assignedOn'])
export class Homework extends SessionEntity {
  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @UuidColumn()
  subjectId: string;

  @VarcharColumn(160)
  title: string;

  @TextColumn({ nullable: true })
  details: string | null;

  @DateColumn()
  assignedOn: string;

  @DateColumn()
  dueOn: string;

  /** The teacher who set it (their staff record), when a staff login did. */
  @UuidColumn({ nullable: true })
  staffId: string | null;

  @VarcharColumn(120)
  createdByName: string;

  @JsonColumn<string[]>([])
  attachmentIds: string[];
}

export const HOMEWORK_CHECKS = ['Done', 'Partly', 'Not done', 'Absent'] as const;
export type HomeworkCheck = (typeof HOMEWORK_CHECKS)[number];

/** Whether one student did the homework, marked when it is checked. */
@Entity('homework_checks')
@Index('uq_homework_check', ['homeworkId', 'studentId'], { unique: true, where: 'deleted_at IS NULL' })
export class HomeworkCheckRow extends SessionEntity {
  @UuidColumn()
  homeworkId: string;

  @UuidColumn()
  studentId: string;

  @VarcharColumn(10)
  status: HomeworkCheck;

  @VarcharColumn(160, { nullable: true })
  remark: string | null;
}
