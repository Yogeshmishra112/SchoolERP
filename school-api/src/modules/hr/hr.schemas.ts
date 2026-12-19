import { z } from 'zod';
import { amount, isoDate, mobile, optionalEmail, optionalText, uuid } from '../../common/http/schemas.js';
import { PRIMARY_ROLES } from '../staff/staff.schemas.js';
import { JOINING_STATUSES, LEAVE_STATUSES, LEAVE_TYPES } from './entities/hr.entities.js';

const time = z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'), z.literal('')]).nullish().transform((v) => v || null);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');

export const dateQuerySchema = z.strictObject({ date: isoDate.optional() });
export type DateQuery = z.infer<typeof dateQuerySchema>;

export const monthQuerySchema = z.strictObject({ month, staffId: uuid.optional() });
export type MonthQuery = z.infer<typeof monthQuerySchema>;

export const attendanceSaveSchema = z.strictObject({
  date: isoDate,
  rows: z
    .array(
      z
        .strictObject({ staffId: uuid, status: z.enum(['P', 'A', 'H']).nullable(), inTime: time, outTime: time, note: optionalText(120) })
        .refine((r) => !r.inTime || !r.outTime || r.inTime < r.outTime, { message: 'Out time must be after in time', path: ['outTime'] }),
    )
    .max(1000),
});
export type AttendanceSaveInput = z.infer<typeof attendanceSaveSchema>;

export const leaveApplySchema = z
  .strictObject({
    /** Only HR may apply for someone else; staff apply for themselves. */
    staffId: uuid.optional(),
    type: z.enum(LEAVE_TYPES),
    fromDate: isoDate,
    toDate: isoDate,
    halfDay: z.enum(['First', 'Second']).nullish().transform((v) => v ?? null),
    reason: z.string().trim().min(3, 'Write a reason').max(500),
  })
  .refine((l) => l.fromDate <= l.toDate, { message: 'The leave ends before it starts', path: ['toDate'] })
  .refine((l) => !l.halfDay || l.fromDate === l.toDate, { message: 'A half day is a one-day leave', path: ['halfDay'] });
export type LeaveApplyInput = z.infer<typeof leaveApplySchema>;

export const leaveListSchema = z.strictObject({
  status: z.enum(LEAVE_STATUSES).optional(),
  staffId: uuid.optional(),
  mine: z.stringbool().optional(),
});
export type LeaveListQuery = z.infer<typeof leaveListSchema>;

export const decisionSchema = z.strictObject({ note: optionalText(500) });
export type DecisionInput = z.infer<typeof decisionSchema>;

export const joiningSchema = z.strictObject({
  firstName: z.string().trim().min(1).max(60),
  lastName: optionalText(60),
  gender: z.enum(['Male', 'Female', 'Other']).nullish().transform((v) => v ?? null),
  email: optionalEmail.nullable().transform((v) => v || null),
  mobile,
  primaryRole: z.enum(PRIMARY_ROLES),
  designation: optionalText(40),
  departmentId: uuid.nullish().transform((v) => v ?? null),
  qualification: optionalText(160),
  experience: optionalText(160),
  expectedJoining: isoDate.nullish().transform((v) => v ?? null),
  salaryOffered: amount.nullish().transform((v) => v ?? null),
  note: optionalText(1000),
});
export type JoiningInput = z.infer<typeof joiningSchema>;

export const joiningListSchema = z.strictObject({ status: z.enum(JOINING_STATUSES).optional() });
export type JoiningListQuery = z.infer<typeof joiningListSchema>;

export const joiningApproveSchema = z.strictObject({ staffId: uuid, note: optionalText(500) });
export type JoiningApproveInput = z.infer<typeof joiningApproveSchema>;
