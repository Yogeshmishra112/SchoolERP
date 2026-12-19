import { z } from 'zod';
import { amount, isoDate, optionalText, uuid } from '../../common/http/schemas.js';
import { CHANNELS } from '../communication/entities/communication.entities.js';
import { RECEIPT_MODES, month } from '../fees/fees.schemas.js';
import { ENTRY_KINDS } from './entities/accounts.entities.js';

const stringbool = z.stringbool().optional();

export const concessionSchema = z
  .strictObject({
    studentId: uuid,
    /** A fee type id, or 'transport'. */
    feeTypeId: z.union([uuid, z.literal('transport')]),
    kind: z.enum(['Percent', 'Amount']),
    value: z.coerce.number().positive('Enter more than 0').max(99_99_999).multipleOf(0.01),
    fromMonth: month,
    untilMonth: month.nullish().transform((v) => v ?? null),
    reason: z.string().trim().min(2, 'Say why (scholarship, sibling, staff ward…)').max(160),
    approvedByName: z.string().trim().min(2, 'Who approved it?').max(120),
    note: optionalText(500),
  })
  .refine((c) => c.kind !== 'Percent' || c.value <= 100, { path: ['value'], message: 'A percent is at most 100' })
  .refine((c) => !c.untilMonth || c.untilMonth >= c.fromMonth, { path: ['untilMonth'], message: 'Until must be after From' });
export type ConcessionInput = z.infer<typeof concessionSchema>;

export const concessionListSchema = z.strictObject({ studentId: uuid.optional(), classId: uuid.optional() });

export const dueSlipSchema = z.strictObject({
  classId: uuid.optional(),
  section: z.string().trim().max(10).optional(),
  studentIds: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').filter(Boolean) : undefined))
    .pipe(z.array(uuid).max(500).optional()),
  /** Dues up to this month (default: this month). */
  upto: month.optional(),
  /** Only students owing at least this much. */
  minDue: z.coerce.number().min(0).max(99_99_999).default(1),
});
export type DueSlipQuery = z.infer<typeof dueSlipSchema>;

export const rangeSchema = z.strictObject({ from: isoDate, to: isoDate }).refine((r) => r.from <= r.to, { path: ['to'], message: 'To must be on or after From' });
export type Range = z.infer<typeof rangeSchema>;

export const reminderSchema = z.strictObject({
  channel: z.enum(CHANNELS),
  classIds: z.array(uuid).max(100).default([]),
  minDue: z.coerce.number().min(1).max(99_99_999).default(1),
  /** Only these students (from the due list); empty means everyone who owes. */
  studentIds: z.array(uuid).max(5000).default([]),
  body: z.string().trim().min(1).max(1000),
});
export type ReminderInput = z.infer<typeof reminderSchema>;

export const headSchema = z.strictObject({ kind: z.enum(ENTRY_KINDS), name: z.string().trim().min(2).max(60), active: z.boolean().default(true) });
export type HeadInput = z.infer<typeof headSchema>;
export const headUpdateSchema = z.strictObject({ name: z.string().trim().min(2).max(60).optional(), active: z.boolean().optional() });

export const entrySchema = z.strictObject({
  kind: z.enum(ENTRY_KINDS),
  date: isoDate,
  headId: uuid,
  amount: amount.refine((v) => v > 0, 'Enter more than 0'),
  mode: z.enum(RECEIPT_MODES),
  party: optionalText(120),
  reference: optionalText(60),
  note: optionalText(1000),
  attachmentIds: z.array(uuid).max(5).default([]),
});
export type EntryInput = z.infer<typeof entrySchema>;

export const entryListSchema = z.strictObject({
  kind: z.enum(ENTRY_KINDS).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  headId: uuid.optional(),
  cancelled: stringbool,
});
export type EntryListQuery = z.infer<typeof entryListSchema>;

export const cancelEntrySchema = z.strictObject({ reason: z.string().trim().min(3, 'Say why').max(200) });
export const openingSchema = z.strictObject({ cash: amount, bank: amount });
export const dayBookSchema = z.strictObject({ date: isoDate });
