import { Column, Entity, Index } from 'typeorm';
import { SessionEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export const COMPLAINT_CATEGORIES = ['Discipline', 'Bullying', 'Fighting', 'Academics', 'Attendance', 'Uniform', 'Property damage', 'Mobile phone', 'Health', 'Other'] as const;
export const COMPLAINT_SOURCES = ['Teacher', 'Parent', 'Staff', 'Student', 'Other'] as const;
export const SEVERITIES = ['Low', 'Medium', 'High'] as const;
export const COMPLAINT_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

/** A complaint about a student, or a behaviour record. Confidential ones are seen only by the people handling them. */
@Entity('complaints')
@Index('uq_complaint_no', ['schoolId', 'complaintNo'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_complaints_student', ['schoolId', 'studentId'])
@Index('idx_complaints_status', ['schoolId', 'sessionId', 'status'])
export class Complaint extends SessionEntity {
  @VarcharColumn(20)
  complaintNo: string;

  @UuidColumn()
  studentId: string;

  @VarcharColumn(20)
  category: string;

  @VarcharColumn(10)
  source: string;

  @VarcharColumn(6)
  severity: 'Low' | 'Medium' | 'High';

  @DateColumn()
  incidentDate: string;

  @VarcharColumn(160)
  title: string;

  @TextColumn()
  description: string;

  @BoolColumn(false)
  confidential: boolean;

  @VarcharColumn(12, { default: 'Open' })
  status: ComplaintStatus;

  @UuidColumn({ nullable: true })
  assignedToStaffId: string | null;

  @DateColumn({ nullable: true })
  dueOn: string | null;

  @UuidColumn()
  raisedByUserId: string;

  @UuidColumn({ nullable: true })
  raisedByStaffId: string | null;

  @VarcharColumn(120)
  raisedByName: string;

  @TextColumn({ nullable: true })
  resolution: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}

/** The history of a complaint: notes, status changes and assignments. */
@Entity('complaint_notes')
@Index('idx_complaint_notes', ['schoolId', 'complaintId'])
export class ComplaintNote extends TenantEntity {
  @UuidColumn()
  complaintId: string;

  @TextColumn()
  note: string;

  @VarcharColumn(12, { nullable: true })
  statusFrom: string | null;

  @VarcharColumn(12, { nullable: true })
  statusTo: string | null;

  @VarcharColumn(120)
  byName: string;
}
