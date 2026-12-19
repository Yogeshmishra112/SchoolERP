import { z } from 'zod';
import { isoDate, optionalText, uuid } from '../../common/http/schemas.js';
import { MARKS } from './entities/attendance-mark.entity.js';

const section = z.string().trim().toUpperCase().min(1).max(10);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');

export const dateQuery = z.strictObject({ date: isoDate.optional() });
export type DateQuery = z.infer<typeof dateQuery>;

export const registerQuery = z.strictObject({ classId: uuid, section, date: isoDate.optional() });
export type RegisterQuery = z.infer<typeof registerQuery>;

/** A whole register: one mark per enrolled student. 200 is well above any real section. */
export const saveRegisterSchema = z.strictObject({
  classId: uuid,
  section,
  date: isoDate,
  marks: z
    .array(z.strictObject({ studentId: uuid, status: z.enum(MARKS), remark: optionalText(120) }))
    .min(1)
    .max(200),
});
export type SaveRegisterInput = z.infer<typeof saveRegisterSchema>;

export const absenteesQuery = z.strictObject({
  date: isoDate.optional(),
  classId: uuid.optional(),
  section: section.optional(),
  include: z.enum(['absent', 'absent-leave']).default('absent'),
});
export type AbsenteesQuery = z.infer<typeof absenteesQuery>;

export const monthlyQuery = z.strictObject({ classId: uuid, section, month });
export type MonthlyQuery = z.infer<typeof monthlyQuery>;

export const assignTeacherSchema = z.strictObject({ classId: uuid, section, staffId: uuid.nullable() });
export type AssignTeacherInput = z.infer<typeof assignTeacherSchema>;
