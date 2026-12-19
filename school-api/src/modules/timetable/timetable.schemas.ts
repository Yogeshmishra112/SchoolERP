import { z } from 'zod';
import { isoDate, optionalText, uuid } from '../../common/http/schemas.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const section = z.string().trim().min(1).max(10);
const day = z.coerce.number().int().min(1).max(7);
const period = z.coerce.number().int().min(1).max(20);

export const bellSchema = z.strictObject({
  days: z.array(day).min(1).max(7).transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  periods: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(30),
        isBreak: z.boolean().default(false),
        // Empty is allowed for a timing the period is not held in; bellProblems checks the rest.
        summerStart: time.or(z.literal('')),
        summerEnd: time.or(z.literal('')),
        winterStart: time.or(z.literal('')),
        winterEnd: time.or(z.literal('')),
        inSummer: z.boolean().default(true),
        inWinter: z.boolean().default(true),
      }),
    )
    .min(1)
    .max(20),
});
export type BellInput = z.infer<typeof bellSchema>;

export const roomSchema = z.strictObject({
  name: z.string().trim().min(1).max(40),
  capacity: z.coerce.number().int().min(0).max(2000).default(0),
  note: optionalText(120),
});
export type RoomInput = z.infer<typeof roomSchema>;

const timing = z.enum(['Summer', 'Winter']);
export const sectionQuerySchema = z.strictObject({ classId: uuid, section, timing: timing.optional() });

export const gridSaveSchema = z.strictObject({
  classId: uuid,
  section,
  slots: z
    .array(z.strictObject({ day, period, subjectId: uuid, staffId: uuid.nullable().default(null), roomId: uuid.nullable().default(null) }))
    .max(140),
  /** The timing the screen was showing: cells in periods it does not hold are kept. Default: the timing in use. */
  timing: timing.optional(),
});
export type GridSaveInput = z.infer<typeof gridSaveSchema>;

export const teacherQuerySchema = z.strictObject({ staffId: uuid.optional(), date: isoDate.optional() });

export const dateQuerySchema = z.strictObject({ date: isoDate });
export const planQuerySchema = z.strictObject({ date: isoDate, absentStaffId: uuid });

export const substitutesSaveSchema = z.strictObject({
  date: isoDate,
  absentStaffId: uuid,
  items: z.array(z.strictObject({ classId: uuid, section, period, staffId: uuid.nullable(), note: optionalText(200) })).max(20),
});
export type SubstitutesInput = z.infer<typeof substitutesSaveSchema>;
