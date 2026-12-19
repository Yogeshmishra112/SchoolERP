import { Entity, Index } from 'typeorm';
import { TenantEntity } from '../../../common/database/base.entity.js';
import { DateColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export const CERTIFICATE_TYPES = ['TC', 'Bonafide', 'Character', 'Fee'] as const;
export type CertificateType = (typeof CERTIFICATE_TYPES)[number];
export const CERTIFICATE_SOURCES = ['Issued', 'Offline'] as const;
export const CERTIFICATE_STATUSES = ['Issued', 'Cancelled'] as const;

/** What was printed, frozen at issue time so a reprint matches the paper copy. */
export type CertificateDetails = Record<string, string | number | boolean | null>;

/**
 * Register of certificates the school issued: Transfer Certificates (from the system or entered
 * from old paper records) and misc certificates (Bonafide, Character, Fee). Numbers never repeat.
 */
@Entity('certificates')
@Index('uq_certificate_no', ['schoolId', 'type', 'certNo'], { unique: true, where: 'deleted_at IS NULL' })
@Index('uq_certificate_active_tc', ['schoolId', 'studentId'], { unique: true, where: `deleted_at IS NULL AND type = 'TC' AND status = 'Issued' AND student_id IS NOT NULL` })
export class Certificate extends TenantEntity {
  @UuidColumn({ name: 'session_id' })
  sessionId: string;

  @UuidColumn({ name: 'student_id', nullable: true })
  studentId: string | null;

  @VarcharColumn(12)
  type: CertificateType;

  @VarcharColumn(10)
  source: (typeof CERTIFICATE_SOURCES)[number];

  @VarcharColumn(30, { name: 'cert_no' })
  certNo: string;

  @DateColumn({ name: 'issue_date' })
  issueDate: string;

  @VarcharColumn(10, { default: 'Issued' })
  status: (typeof CERTIFICATE_STATUSES)[number];

  @VarcharColumn(160, { name: 'student_name' })
  studentName: string;

  @VarcharColumn(30, { name: 'admission_no', nullable: true })
  admissionNo: string | null;

  @VarcharColumn(60, { name: 'class_label', nullable: true })
  classLabel: string | null;

  @JsonColumn<CertificateDetails>({})
  details: CertificateDetails;

  @TextColumn({ name: 'cancel_reason', nullable: true })
  cancelReason: string | null;
}
