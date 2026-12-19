import { z } from 'zod';
import { isoDate, optionalText, uuid } from '../../common/http/schemas.js';
import { COMPLAINT_CATEGORIES, COMPLAINT_SOURCES, COMPLAINT_STATUSES, SEVERITIES } from './entities/complaints.entities.js';

export const complaintSchema = z.strictObject({
  studentId: uuid,
  category: z.enum(COMPLAINT_CATEGORIES),
  source: z.enum(COMPLAINT_SOURCES),
  severity: z.enum(SEVERITIES),
  incidentDate: isoDate,
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(5000),
  confidential: z.boolean().default(false),
  assignedToStaffId: uuid.nullish().transform((v) => v ?? null),
  dueOn: isoDate.nullish().transform((v) => v ?? null),
});
export type ComplaintInput = z.infer<typeof complaintSchema>;

export const complaintListSchema = z.strictObject({
  status: z.enum(COMPLAINT_STATUSES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  category: z.enum(COMPLAINT_CATEGORIES).optional(),
  studentId: uuid.optional(),
  search: z.string().trim().max(60).optional(),
});
export type ComplaintListQuery = z.infer<typeof complaintListSchema>;

export const complaintActionSchema = z
  .strictObject({
    action: z.enum(['note', 'start', 'resolve', 'close', 'reopen', 'assign']),
    note: optionalText(2000),
    assignedToStaffId: uuid.nullish(),
    dueOn: isoDate.nullish(),
  })
  .refine((a) => !['note', 'resolve'].includes(a.action) || !!a.note, { message: 'Write what was done', path: ['note'] });
export type ComplaintActionInput = z.infer<typeof complaintActionSchema>;
