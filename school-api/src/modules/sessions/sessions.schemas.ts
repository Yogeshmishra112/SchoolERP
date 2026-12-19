import { z } from 'zod';
import { isoDate } from '../../common/http/schemas.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const sessionSchema = z
  .strictObject({
    name: z.string().trim().regex(/^\d{4}-\d{4}$/, 'Use YYYY-YYYY'),
    startDate: isoDate,
    endDate: isoDate,
    summerFrom: time,
    summerTo: time,
    winterFrom: time,
    winterTo: time,
    activeTiming: z.enum(['Summer', 'Winter']),
    studentLimit: z.coerce.number().int().min(0).max(100_000),
  })
  .refine((s) => s.startDate < s.endDate, { message: 'End date must be after start date', path: ['endDate'] });
export type SessionInput = z.infer<typeof sessionSchema>;
export const sessionUpdateSchema = z.strictObject({
  summerFrom: time.optional(),
  summerTo: time.optional(),
  winterFrom: time.optional(),
  winterTo: time.optional(),
  activeTiming: z.enum(['Summer', 'Winter']).optional(),
  studentLimit: z.coerce.number().int().min(0).max(100_000).optional(),
});
export type SessionUpdate = z.infer<typeof sessionUpdateSchema>;
