import { Column, Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, JsonColumn, VarcharColumn } from '../../../common/database/columns.js';

export type StudentStatus = 'Active' | 'Suspended' | 'InActive' | 'Left';

/** The student master, school-wide. Class, section and roll live on the per-session enrolment. */
@Entity('students')
@Index('uq_student_admission_no', ['schoolId', 'admissionNo'], { unique: true, where: 'deleted_at IS NULL' })
@Index('uq_student_sr_no', ['schoolId', 'srNo'], { unique: true, where: 'deleted_at IS NULL AND sr_no IS NOT NULL' })
@Index('uq_student_apaar_id', ['schoolId', 'apaarId'], { unique: true, where: 'deleted_at IS NULL AND apaar_id IS NOT NULL' })
@Index(['schoolId', 'mobile'])
export class Student extends TenantEntity {
  @VarcharColumn(30)
  admissionNo: string;

  @VarcharColumn(30, { nullable: true })
  regNo: string | null;

  @VarcharColumn(30, { nullable: true })
  srNo: string | null;

  @VarcharColumn(30, { nullable: true })
  penNo: string | null;

  /** 12 digits, one per child for life. */
  @VarcharColumn(12, { nullable: true })
  apaarId: string | null;

  @VarcharColumn(60)
  firstName: string;

  @VarcharColumn(60, { nullable: true })
  middleName: string | null;

  @VarcharColumn(60, { nullable: true })
  lastName: string | null;

  @VarcharColumn(10, { nullable: true })
  gender: string | null;

  @DateColumn()
  dob: string;

  /** Stored whole for verification; responses only ever carry the last 4 digits. */
  @Column({ type: 'varchar', length: 12, nullable: true, select: false })
  aadhaar: string | null;

  @VarcharColumn(4, { nullable: true })
  aadhaarLast4: string | null;

  @VarcharColumn(160, { nullable: true })
  email: string | null;

  @VarcharColumn(15)
  mobile: string;

  @VarcharColumn(20, { nullable: true })
  community: string | null;

  /** Social category (General, OBC, SC, ST, Other). */
  @VarcharColumn(20, { nullable: true })
  category: string | null;

  /** Fee relaxation category (General, OBC, SC, ST, Staff Ward, EWS) — not the same as category. */
  @VarcharColumn(20, { default: 'General' })
  relaxation: string;

  @VarcharColumn(60, { nullable: true })
  caste: string | null;

  @VarcharColumn(5, { nullable: true })
  bloodGroup: string | null;

  @VarcharColumn(120, { nullable: true })
  fatherName: string | null;

  @VarcharColumn(120, { nullable: true })
  motherName: string | null;

  @JsonColumn<Record<string, unknown>>({})
  parents: Record<string, unknown>;

  @JsonColumn<Record<string, unknown>>({})
  address: Record<string, unknown>;

  @VarcharColumn(60, { nullable: true })
  district: string | null;

  @DateColumn()
  admissionDate: string;

  @DateColumn()
  firstAdmissionDate: string;

  /** New Student / Old Student. */
  @VarcharColumn(20, { default: 'New Student' })
  studentType: string;

  /** Regular / Private. */
  @VarcharColumn(20, { default: 'Regular' })
  admissionType: string;

  @JsonColumn<Record<string, unknown>>({})
  house: Record<string, unknown>;

  @JsonColumn<Record<string, unknown> | null>(null, { nullable: true })
  transport: Record<string, unknown> | null;

  @JsonColumn<Record<string, unknown>>({})
  previousSchool: Record<string, unknown>;

  @JsonColumn<string[]>([])
  documents: string[];

  @JsonColumn<Record<string, unknown>>({})
  extra: Record<string, unknown>;

  @BoolColumn(false)
  verified: boolean;

  @VarcharColumn(20, { default: 'Active' })
  status: StudentStatus;
}
