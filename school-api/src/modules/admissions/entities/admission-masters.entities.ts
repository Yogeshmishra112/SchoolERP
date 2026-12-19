import { Entity, Index } from 'typeorm';
import { SessionEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, JsonColumn, MoneyColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

/** Schools enquiries come from. School-wide; enquiry count and class list are derived. */
@Entity('previous_schools')
export class PreviousSchool extends TenantEntity {
  @VarcharColumn(160)
  name: string;

  @VarcharColumn(240)
  address: string;

  @VarcharColumn(60)
  state: string;

  @VarcharColumn(60)
  district: string;

  @VarcharColumn(6, { nullable: true })
  pin: string | null;
}

/** A staff member who handles admission enquiries for some classes. */
@Entity('counselors')
export class Counselor extends TenantEntity {
  @UuidColumn()
  staffId: string;

  /** The classes (area) this counselor handles. Empty = any class. */
  @JsonColumn<string[]>([])
  classIds: string[];

  @MoneyColumn()
  expense: number;

  @BoolColumn(true)
  active: boolean;
}

/** What the school charges for the admission form, per class, per session. */
@Entity('admission_form_fees')
export class AdmissionFormFee extends SessionEntity {
  @UuidColumn()
  classId: string;

  @MoneyColumn()
  amount: number;

  @MoneyColumn()
  commission: number;
}

export const FOLLOW_UP_OUTCOMES = ['Follow Up', 'Closed'] as const;
export type FollowUpOutcome = (typeof FOLLOW_UP_OUTCOMES)[number];

/** One call or visit logged against an enquiry. */
@Entity('enquiry_followups')
@Index(['schoolId', 'enquiryId'])
export class EnquiryFollowUp extends SessionEntity {
  @UuidColumn()
  enquiryId: string;

  @DateColumn()
  followUpDate: string;

  @TextColumn()
  note: string;

  @VarcharColumn(20)
  outcome: FollowUpOutcome;

  @DateColumn({ nullable: true })
  nextFollowUp: string | null;

  @UuidColumn()
  createdBy: string;
}
