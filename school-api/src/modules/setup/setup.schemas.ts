import { z } from 'zod';
import { listQueryWith } from '../../common/http/pagination.js';
import { name, uuid, patchOf } from '../../common/http/schemas.js';

export const departmentSchema = z.strictObject({ name: name.max(80), hodId: uuid.nullable().optional() });
export const departmentUpdateSchema = patchOf(departmentSchema);
export type DepartmentInput = z.infer<typeof departmentSchema>;

const section = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,5}$/, 'Section is 1–5 letters or digits');
export const classSchema = z.strictObject({
  name: z.string().trim().min(1).max(30),
  stream: z.string().trim().min(1).max(30).default('ALL'),
  sections: z.array(section).min(1).max(26).refine((s) => new Set(s).size === s.length, 'Sections must be unique'),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});
export const classUpdateSchema = patchOf(classSchema);
export type ClassInput = z.infer<typeof classSchema>;

export const subjectSchema = z.strictObject({
  name: name.max(80),
  code: z.string().trim().max(20).optional().transform((v) => v || null),
  type: z.enum(['Theory', 'Practical', 'Both']).default('Theory'),
  classIds: z.array(uuid).max(100).default([]),
});
export const subjectUpdateSchema = patchOf(subjectSchema);
export type SubjectInput = z.infer<typeof subjectSchema>;

export const subjectListSchema = listQueryWith({ classId: uuid.optional() });
