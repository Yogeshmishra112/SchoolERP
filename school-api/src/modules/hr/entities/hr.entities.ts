import { Column, Entity, Index } from 'typeorm';
import { SessionEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { DateColumn, MoneyColumn, PercentColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/**
 * One staff member on one day, marked by hand: P present, A absent, H half day.
 * Approved leave is not stored here; the register shows it from the leave applications.
 */
@Entity('staff_attendance')
@Index('uq_staff_attendance', ['sessionId', 'staffId', 'date'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_staff_attendance_date', ['schoolId', 'sessionId', 'date'])
export class StaffAttendance extends SessionEntity {
  @UuidColumn()
  staffId: string;

  @DateColumn()
  date: string;

  @VarcharColumn(1)
  status: 'P' | 'A' | 'H';

  @VarcharColumn(5, { nullable: true })
  inTime: string | null;

  @VarcharColumn(5, { nullable: true })
  outTime: string | null;

  @VarcharColumn(120, { nullable: true })
  note: string | null;

  @VarcharColumn(120)
  markedByName: string;
}

export const LEAVE_TYPES = ['CL', 'SL', 'PL', 'LWP'] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];
export const LEAVE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

/** A leave request. CL, SL and PL come out of the staff member's yearly balance; LWP is unpaid. */
@Entity('leave_applications')
@Index('idx_leave_staff', ['schoolId', 'sessionId', 'staffId'])
@Index('idx_leave_dates', ['schoolId', 'sessionId', 'fromDate', 'toDate'])
export class LeaveApplication extends SessionEntity {
  @UuidColumn()
  staffId: string;

  @VarcharColumn(3)
  type: LeaveType;

  @DateColumn()
  fromDate: string;

  @DateColumn()
  toDate: string;

  /** Only for a one-day leave. */
  @VarcharColumn(6, { nullable: true })
  halfDay: 'First' | 'Second' | null;

  /** School days in the range (off days skipped), 0.5 for a half day. */
  @PercentColumn()
  days: number;

  @TextColumn()
  reason: string;

  @VarcharColumn(10, { default: 'Pending' })
  status: LeaveStatus;

  @VarcharColumn(120)
  appliedByName: string;

  @VarcharColumn(120, { nullable: true })
  decidedByName: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @TextColumn({ nullable: true })
  decisionNote: string | null;
}

export const JOINING_STATUSES = ['Pending', 'Approved', 'Rejected'] as const;
export type JoiningStatus = (typeof JOINING_STATUSES)[number];

/** Someone who wants to join the staff. Approving opens the Add Staff form; saving it links the new staff record. */
@Entity('joining_requests')
@Index('uq_joining_request_no', ['schoolId', 'requestNo'], { unique: true, where: 'deleted_at IS NULL' })
@Index('idx_joining_status', ['schoolId', 'status'])
export class JoiningRequest extends TenantEntity {
  @VarcharColumn(20)
  requestNo: string;

  @VarcharColumn(60)
  firstName: string;

  @VarcharColumn(60, { nullable: true })
  lastName: string | null;

  @VarcharColumn(10, { nullable: true })
  gender: string | null;

  @VarcharColumn(160, { nullable: true })
  email: string | null;

  @VarcharColumn(15)
  mobile: string;

  @VarcharColumn(30)
  primaryRole: string;

  @VarcharColumn(40, { nullable: true })
  designation: string | null;

  @UuidColumn({ nullable: true })
  departmentId: string | null;

  @VarcharColumn(160, { nullable: true })
  qualification: string | null;

  @VarcharColumn(160, { nullable: true })
  experience: string | null;

  @DateColumn({ nullable: true })
  expectedJoining: string | null;

  @MoneyColumn({ nullable: true, default: null })
  salaryOffered: number | null;

  @TextColumn({ nullable: true })
  note: string | null;

  @VarcharColumn(10, { default: 'Pending' })
  status: JoiningStatus;

  @VarcharColumn(120, { nullable: true })
  decidedByName: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @TextColumn({ nullable: true })
  decisionNote: string | null;

  /** The staff record made from this request. */
  @UuidColumn({ nullable: true })
  staffId: string | null;
}
