import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, JsonColumn, MoneyColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export interface BankDetails {
  accountNo?: string | null;
  bankName?: string | null;
  branch?: string | null;
  ifsc?: string | null;
  holder?: string | null;
}

@Entity('staff')
@Index('uq_staff_emp_code', ['schoolId', 'empCode'], { unique: true, where: 'deleted_at IS NULL' })
@Index(['schoolId', 'primaryRole'])
export class Staff extends TenantEntity {
  @VarcharColumn(20)
  empCode: string;

  @VarcharColumn(60)
  firstName: string;

  @VarcharColumn(60, { nullable: true })
  middleName: string | null;

  @VarcharColumn(60, { nullable: true })
  lastName: string | null;

  @VarcharColumn(10, { nullable: true })
  gender: string | null;

  @VarcharColumn(20, { nullable: true })
  maritalStatus: string | null;

  @DateColumn({ nullable: true })
  dob: string | null;

  @VarcharColumn(160)
  email: string;

  @VarcharColumn(15)
  mobile: string;

  @VarcharColumn(15, { nullable: true })
  altMobile: string | null;

  @VarcharColumn(10, { nullable: true })
  pan: string | null;

  @VarcharColumn(30, { nullable: true })
  primaryRole: string | null;

  @VarcharColumn(40, { nullable: true })
  designation: string | null;

  @UuidColumn({ nullable: true })
  departmentId: string | null;

  @DateColumn()
  joiningDate: string;

  @VarcharColumn(20, { default: 'Full Time' })
  employmentType: string;

  @VarcharColumn(20, { default: 'Bank Transfer' })
  paymentMode: string;

  @MoneyColumn()
  salary: number;

  @VarcharColumn(20, { nullable: true })
  biometricId: string | null;

  @JsonColumn<Record<string, unknown>>({})
  parents: Record<string, unknown>;

  @JsonColumn<Record<string, unknown>>({})
  address: Record<string, unknown>;

  @JsonColumn<BankDetails>({})
  bank: BankDetails;

  @JsonColumn<{ pl: number; sl: number; cl: number }>({ pl: 0, sl: 0, cl: 0 })
  leaveBalance: { pl: number; sl: number; cl: number };

  @BoolColumn(true)
  active: boolean;

  /** Login account, when the staff member can sign in. */
  @UuidColumn({ nullable: true })
  userId: string | null;
}
