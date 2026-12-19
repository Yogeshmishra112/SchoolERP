import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** The class teacher of a section for one session: the person who takes its register. */
@Entity('class_teachers')
@Index('uq_class_teacher_section', ['sessionId', 'classId', 'section'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'sessionId', 'staffId'])
export class ClassTeacher extends SessionEntity {
  @UuidColumn()
  classId: string;

  @VarcharColumn(10)
  section: string;

  @UuidColumn()
  staffId: string;
}
