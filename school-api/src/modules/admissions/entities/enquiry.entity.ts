import { Entity, Index } from 'typeorm';
import { SessionEntity } from '../../../common/database/base.entity.js';
import { DateColumn, IntColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export type EnquiryStatus = 'Open' | 'Follow Up' | 'Converted' | 'Closed';

@Entity('enquiries')
@Index(['schoolId', 'sessionId', 'enquiryDate'])
export class Enquiry extends SessionEntity {
  @VarcharColumn(20)
  enquiryNo: string;

  @DateColumn()
  enquiryDate: string;

  @UuidColumn({ nullable: true })
  classId: string | null;

  @VarcharColumn(40, { nullable: true })
  formNumber: string | null;

  @VarcharColumn(40, { nullable: true })
  source: string | null;

  @DateColumn({ nullable: true })
  nextFollowUp: string | null;

  @VarcharColumn(60)
  firstName: string;

  @VarcharColumn(60, { nullable: true })
  middleName: string | null;

  @VarcharColumn(60, { nullable: true })
  lastName: string | null;

  @VarcharColumn(10, { nullable: true })
  gender: string | null;

  @VarcharColumn(20, { nullable: true })
  community: string | null;

  @VarcharColumn(20, { nullable: true })
  category: string | null;

  @VarcharColumn(15, { nullable: true })
  mobile: string | null;

  @VarcharColumn(160, { nullable: true })
  email: string | null;

  @VarcharColumn(120, { nullable: true })
  fatherName: string | null;

  @VarcharColumn(120, { nullable: true })
  motherName: string | null;

  @JsonColumn<Record<string, unknown>>({})
  details: Record<string, unknown>;

  @IntColumn({ nullable: true })
  probability: number | null;

  @VarcharColumn(20, { default: 'Open' })
  status: EnquiryStatus;

  @TextColumn({ nullable: true })
  remarks: string | null;

  @UuidColumn({ nullable: true })
  studentId: string | null;

  @DateColumn({ nullable: true })
  convertedOn: string | null;

  @UuidColumn({ nullable: true })
  counselorId: string | null;

  @UuidColumn({ nullable: true })
  previousSchoolId: string | null;

  /** Class the child studied in at the previous school. */
  @UuidColumn({ nullable: true })
  previousClassId: string | null;
}
