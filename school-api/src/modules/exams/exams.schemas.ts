import { z } from 'zod';
import { isoDate, percent, uuid } from '../../common/http/schemas.js';
import { EXAM_KINDS, EXAM_STATUSES } from './entities/exams.entities.js';

const section = z.string().trim().toUpperCase().min(1).max(10);
const marks = z.coerce.number().min(0).max(9999).multipleOf(0.01);
const optionalDate = z.union([isoDate, z.literal(''), z.null()]).optional().transform((v) => v || null);

export const settingsSchema = z.strictObject({
  passPercent: percent,
  compartmentMax: z.coerce.number().int().min(0).max(5),
  showRank: z.boolean(),
  grades: z
    .array(z.strictObject({ min: percent, grade: z.string().trim().min(1).max(8), remark: z.string().trim().max(40).optional() }))
    .min(1)
    .max(15)
    .refine((g) => new Set(g.map((b) => b.min)).size === g.length, 'Two grades start at the same percentage')
    .refine((g) => g.some((b) => b.min === 0), 'One grade must start at 0%'),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

const optionalTime = z
  .union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'), z.literal('')])
  .nullable()
  .optional()
  .transform((v) => v || null);

const paper = z
  .strictObject({
    subjectId: uuid,
    maxTheory: marks,
    maxPractical: marks.default(0),
    passMarks: marks.nullable().optional().transform((v) => v ?? null),
    examDate: optionalDate,
    startTime: optionalTime,
    endTime: optionalTime,
  })
  .refine((p) => !p.startTime || !p.endTime || p.startTime < p.endTime, 'The paper must end after it starts')
  .refine((p) => p.maxTheory + p.maxPractical > 0, 'Maximum marks must be more than 0')
  .refine((p) => p.passMarks == null || p.passMarks <= p.maxTheory + p.maxPractical, 'Pass marks cannot be more than the maximum');

export const examSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(80),
    kind: z.enum(EXAM_KINDS),
    classId: uuid,
    sections: z.array(section).min(1).max(26),
    startDate: optionalDate,
    endDate: optionalDate,
    weight: percent.default(0),
    note: z.string().trim().max(500).nullable().optional().transform((v) => v || null),
    subjects: z.array(paper).min(1).max(30),
  })
  .refine((e) => !e.startDate || !e.endDate || e.endDate >= e.startDate, { message: 'The exam cannot end before it starts', path: ['endDate'] })
  .refine((e) => new Set(e.subjects.map((s) => s.subjectId)).size === e.subjects.length, { message: 'A subject is listed twice', path: ['subjects'] });
export type ExamInput = z.infer<typeof examSchema>;

export const examListSchema = z.strictObject({ classId: uuid.optional(), status: z.enum(EXAM_STATUSES).optional() });
export const statusSchema = z.strictObject({ status: z.enum(EXAM_STATUSES) });
export const copyExamSchema = z.strictObject({ toClassIds: z.array(uuid).min(1).max(30), name: z.string().trim().min(1).max(80).optional() });

export const sheetQuerySchema = z.strictObject({ section, subjectId: uuid });
export const marksSaveSchema = z.strictObject({
  section,
  subjectId: uuid,
  rows: z
    .array(
      z.strictObject({
        studentId: uuid,
        theory: marks.nullable(),
        practical: marks.nullable().default(null),
        absent: z.boolean().default(false),
      }),
    )
    .max(200),
});
export type MarksSaveInput = z.infer<typeof marksSaveSchema>;

export const resultQuerySchema = z.strictObject({ classId: uuid, section: section.optional(), examId: uuid.optional() });
export const remarksSchema = z.strictObject({ items: z.array(z.strictObject({ studentId: uuid, remark: z.string().trim().max(300) })).max(200) });
