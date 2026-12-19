import { z } from 'zod';
import { isoDate } from '../../common/http/schemas.js';

const id = z.uuid();

export const nextSessionSchema = z
  .strictObject({
    /** Create this session, or use `toSessionId` (an existing later one). */
    create: z
      .strictObject({ name: z.string().trim().regex(/^\d{4}-\d{4}$/, 'Use YYYY-YYYY'), startDate: isoDate, endDate: isoDate })
      .refine((s) => s.startDate < s.endDate, { message: 'End date must be after start date', path: ['endDate'] })
      .nullable()
      .optional(),
    toSessionId: id.nullable().optional(),
    copy: z.strictObject({
      feeStructures: z.boolean().default(true),
      admissionFormFees: z.boolean().default(true),
      syllabus: z.boolean().default(true),
      subjectTeachers: z.boolean().default(true),
      classTeachers: z.boolean().default(true),
      examSettings: z.boolean().default(true),
    }),
    dryRun: z.boolean().default(true),
  })
  .refine((s) => !!s.create !== !!s.toSessionId, { message: 'Give either a new session or an existing one', path: ['toSessionId'] });
export type NextSessionInput = z.infer<typeof nextSessionSchema>;

export const promoteAllSchema = z.strictObject({
  toSessionId: id,
  /** Failed students: put them in the same class again, or leave them to decide one by one. */
  failed: z.enum(['repeat', 'wait']).default('repeat'),
  compartment: z.enum(['promote', 'wait']).default('wait'),
  pending: z.enum(['promote', 'wait']).default('wait'),
  dryRun: z.boolean().default(true),
});
export type PromoteAllInput = z.infer<typeof promoteAllSchema>;

export const rollsSchema = z.strictObject({
  toSessionId: id,
  order: z.enum(['name', 'admissionNo']).default('name'),
  dryRun: z.boolean().default(true),
});
export type RollsInput = z.infer<typeof rollsSchema>;

export const oldDuesQuerySchema = z.object({ fromSessionId: id.optional() });
