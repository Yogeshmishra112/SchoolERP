import { z } from 'zod';
import { listQueryWith } from '../../common/http/pagination.js';
import { isoDate, uuid } from '../../common/http/schemas.js';
import { CERTIFICATE_SOURCES, CERTIFICATE_STATUSES, CERTIFICATE_TYPES } from './entities/certificate.entity.js';

/** Printed lines the office may fill or correct (leaving date, reason, conduct…). Short text only. */
const details = z
  .record(z.string().regex(/^[a-zA-Z]{1,30}$/), z.union([z.string().trim().max(300), z.number(), z.boolean(), z.null()]))
  .refine((d) => Object.keys(d).length <= 30, 'Too many details')
  .default({});

export const issueCertificateSchema = z.strictObject({
  type: z.enum(CERTIFICATE_TYPES),
  studentId: uuid,
  issueDate: isoDate.optional(),
  details,
  /** TC only: issue even though fees are due (the amount is printed on the register). */
  allowDues: z.boolean().default(false),
});
export type IssueCertificateInput = z.infer<typeof issueCertificateSchema>;

/** A TC issued on paper before the school used this system. */
export const offlineCertificateSchema = z.strictObject({
  type: z.literal('TC').default('TC'),
  certNo: z.string().trim().min(1).max(30),
  issueDate: isoDate,
  studentName: z.string().trim().min(1).max(160),
  admissionNo: z.string().trim().max(30).optional().transform((v) => v || null),
  classLabel: z.string().trim().max(60).optional().transform((v) => v || null),
  details,
});
export type OfflineCertificateInput = z.infer<typeof offlineCertificateSchema>;

export const cancelCertificateSchema = z.strictObject({ reason: z.string().trim().min(3, 'Say why it is cancelled').max(300) });

export const certificateListSchema = listQueryWith({
  type: z.enum(CERTIFICATE_TYPES).optional(),
  source: z.enum(CERTIFICATE_SOURCES).optional(),
  status: z.enum(CERTIFICATE_STATUSES).optional(),
  studentId: uuid.optional(),
});
export type CertificateListQuery = z.infer<typeof certificateListSchema>;
