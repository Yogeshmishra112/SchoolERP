import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { SoftDeleteEntity } from '../../../common/database/base.entity.js';
import { DateColumn, IntColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';
import { Plan } from './plan.entity.js';

export type SchoolStatus = 'active' | 'suspended' | 'inactive';

/** The tenant. Subscription fields live here; an expired subscription never blocks work. */
@Entity('schools')
export class School extends SoftDeleteEntity {
  @Index('uq_schools_code', { unique: true })
  @VarcharColumn(20)
  code: string;

  @VarcharColumn(160)
  name: string;

  @VarcharColumn(40, { nullable: true })
  shortName: string | null;

  /** The name under the parent app icon; empty means the Short Name (or the initials). */
  @VarcharColumn(20, { nullable: true })
  parentAppName: string | null;

  @VarcharColumn(40)
  board: string;

  @TextColumn()
  address: string;

  @VarcharColumn(80)
  city: string;

  @VarcharColumn(80)
  state: string;

  @VarcharColumn(10, { nullable: true })
  pincode: string | null;

  @VarcharColumn(15, { nullable: true })
  phone: string | null;

  @VarcharColumn(160, { nullable: true })
  email: string | null;

  @VarcharColumn(40, { nullable: true })
  affiliationNo: string | null;

  @VarcharColumn(20, { nullable: true })
  udiseCode: string | null;

  @VarcharColumn(20, { default: 'active' })
  status: SchoolStatus;

  @TextColumn({ nullable: true })
  statusReason: string | null;

  @UuidColumn()
  planId: string;

  @ManyToOne(() => Plan)
  @JoinColumn({ name: 'plan_id' })
  plan: Relation<Plan>;

  @IntColumn({ default: 0 })
  studentLimit: number;

  @DateColumn()
  subscriptionStart: string;

  @DateColumn()
  subscriptionEnd: string;

  /** First admin, for the super admin's records. */
  @VarcharColumn(120)
  adminName: string;

  @VarcharColumn(160)
  adminLogin: string;

  @VarcharColumn(15)
  adminMobile: string;

  @Column({ type: 'varchar', length: 400, nullable: true })
  logoUrl: string | null;

  /**
   * Which months a mid-session admission pays for: 'session' (every month of the session),
   * 'admission' (from the admission month), or 'ask' (the admission form asks each time).
   */
  @VarcharColumn(10, { default: 'ask' })
  feeStartPolicy: FeeStartPolicy;

  /** Discount for paying the rest of the session in advance (Settings › Fee Rules). Off by default. */
  @JsonColumn<Partial<AdvanceDiscountRule>>({})
  advanceDiscount: Partial<AdvanceDiscountRule>;

  /** ID card design chosen under Student Management › Id Card › Frames. */
  @JsonColumn<Partial<IdCardSettings>>({})
  idCard: Partial<IdCardSettings>;

  /** Settings › Numbering: admission, registration and receipt number formats (see NumberingService). */
  @JsonColumn<Record<string, unknown>>({})
  numbering: Record<string, unknown>;
}

export const ID_CARD_DESIGNS = ['classic', 'vertical', 'minimal'] as const;
export const ID_CARD_FIELDS = ['class', 'roll', 'admissionNo', 'dob', 'father', 'mobile', 'address', 'bloodGroup', 'qr'] as const;
export interface IdCardSettings {
  design: (typeof ID_CARD_DESIGNS)[number];
  accent: string;
  fields: Array<(typeof ID_CARD_FIELDS)[number]>;
  signatory: string;
  validTill: string | null;
  note: string;
}
export const ID_CARD_DEFAULTS: IdCardSettings = {
  design: 'classic',
  accent: '#1d4ed8',
  fields: ['class', 'roll', 'admissionNo', 'dob', 'father', 'mobile', 'address', 'bloodGroup', 'qr'],
  signatory: 'Principal',
  validTill: null,
  note: '',
};

export const FEE_START_POLICIES = ['session', 'admission', 'ask'] as const;

/**
 * "Pay the rest of the session in advance and get a discount": `percent` off the advance months of
 * the listed fee types, when every remaining month of that fee is paid in one receipt by `lastDate`.
 */
export interface AdvanceDiscountRule {
  enabled: boolean;
  percent: number;
  feeTypeIds: string[];
  lastDate: string | null;
}
export const ADVANCE_DISCOUNT_OFF: AdvanceDiscountRule = { enabled: false, percent: 0, feeTypeIds: [], lastDate: null };
export type FeeStartPolicy = (typeof FEE_START_POLICIES)[number];
