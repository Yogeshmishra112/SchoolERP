import { Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { IntColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';
import { Student } from './student.entity.js';
import { SchoolClass } from '../../setup/entities/school-class.entity.js';

/** A student in one session: class, section, roll. Promotion adds a row in the next session. */
@Entity('enrolments')
@Index('uq_enrolment_student_session', ['sessionId', 'studentId'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'classId', 'section'])
export class Enrolment extends SessionEntity {
  @UuidColumn()
  studentId: string;

  @ManyToOne(() => Student)
  @JoinColumn({ name: 'student_id' })
  student: Relation<Student>;

  @UuidColumn()
  classId: string;

  @ManyToOne(() => SchoolClass)
  @JoinColumn({ name: 'class_id' })
  schoolClass: Relation<SchoolClass>;

  @VarcharColumn(10)
  section: string;

  @IntColumn({ nullable: true })
  rollNo: number | null;

  /** First month (YYYY-MM) billed this session, for a mid-session admission billed from its month. Null bills the whole session. */
  @VarcharColumn(7, { nullable: true })
  feeStartMonth: string | null;
}
