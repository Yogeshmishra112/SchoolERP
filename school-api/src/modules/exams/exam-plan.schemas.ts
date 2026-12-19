import { z } from 'zod';
import { isoDate, uuid } from '../../common/http/schemas.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const nameQuerySchema = z.strictObject({ name: z.string().trim().max(80).optional() });

export const generateSchema = z
  .strictObject({
    examIds: z.array(uuid).min(1).max(60),
    from: isoDate,
    to: isoDate.nullable().optional(),
    gapDays: z.coerce.number().int().min(0).max(5).default(0),
    /** Weekdays with no paper: 7 = Sunday. */
    offDays: z.array(z.coerce.number().int().min(1).max(7)).max(6).default([7]),
    holidays: z.array(isoDate).max(60).default([]),
    startTime: time,
    endTime: time,
    dryRun: z.boolean().default(true),
  })
  .refine((g) => g.startTime < g.endTime, { message: 'The paper must end after it starts', path: ['endTime'] })
  .refine((g) => !g.to || g.to >= g.from, { message: 'The last date cannot be before the first', path: ['to'] });
export type GenerateInput = z.infer<typeof generateSchema>;

export const dutiesSaveSchema = z.strictObject({
  date: isoDate,
  startTime: time,
  items: z.array(z.strictObject({ roomId: uuid, staffId: uuid })).max(200),
});
export type DutiesInput = z.infer<typeof dutiesSaveSchema>;

export const autoDutiesSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  roomIds: z.array(uuid).min(1).max(100),
  perRoom: z.coerce.number().int().min(1).max(4).default(1),
  dryRun: z.boolean().default(true),
});
export type AutoDutiesInput = z.infer<typeof autoDutiesSchema>;

export const admitQuerySchema = z.strictObject({ section: z.string().trim().min(1).max(10).optional() });
