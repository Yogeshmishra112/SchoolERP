import { z } from 'zod';
import { isoDate, uuid } from '../../common/http/schemas.js';

const section = z.string().trim().toUpperCase().min(1).max(10);
const monthOf = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');

export const sectionQuerySchema = z.strictObject({ classId: uuid, section });

const periodsPerWeek = z.coerce.number().int().min(1, 'At least 1 period a week').max(30, 'At most 30 periods a week').nullable();

export const subjectTeachersSchema = z.strictObject({
  classId: uuid,
  section,
  /** periodsPerWeek left out = keep what is saved. */
  items: z.array(z.strictObject({ subjectId: uuid, staffId: uuid.nullable(), periodsPerWeek: periodsPerWeek.optional() })).max(40),
});
export type SubjectTeachersInput = z.infer<typeof subjectTeachersSchema>;

const allocationKey = z.strictObject({ classId: uuid, section, subjectId: uuid });

/** One teacher's allocation: give them subjects in sections (replacing whoever had them), or take some away. */
export const allocationSaveSchema = z.strictObject({
  staffId: uuid,
  assign: z.array(allocationKey.extend({ periodsPerWeek })).max(200).default([]),
  unassign: z.array(allocationKey).max(200).default([]),
});
export type AllocationSaveInput = z.infer<typeof allocationSaveSchema>;

export const syllabusQuerySchema = z.strictObject({ classId: uuid, subjectId: uuid });

const chapter = z.strictObject({
  id: uuid.optional(),
  unitNo: z.coerce.number().int().min(1).max(50),
  unitName: z.string().trim().min(1, 'Name the unit').max(120),
  name: z.string().trim().min(1, 'Name the chapter').max(160),
  topics: z.array(z.string().trim().min(1).max(160)).max(60).default([]),
  periods: z.coerce.number().int().min(0).max(500).nullable().default(null),
  targetMonth: monthOf.nullable().default(null),
});

/** The whole chapter list for one class and subject, in teaching order. */
export const syllabusSaveSchema = z.strictObject({
  classId: uuid,
  subjectId: uuid,
  chapters: z.array(chapter).max(200),
});
export type SyllabusSaveInput = z.infer<typeof syllabusSaveSchema>;

export const syllabusCopySchema = z.strictObject({
  fromSessionId: uuid,
  classId: uuid.optional(),
  /** Shift target months by whole years so Apr 2026 becomes Apr 2027. */
  shiftMonths: z.boolean().default(true),
});
export type SyllabusCopyInput = z.infer<typeof syllabusCopySchema>;

export const progressQuerySchema = z.strictObject({ classId: uuid, section, subjectId: uuid });

export const progressSaveSchema = z.strictObject({
  chapterId: uuid,
  section,
  status: z.enum(['NotStarted', 'InProgress', 'Completed']),
  startedOn: isoDate.nullable().optional(),
  completedOn: isoDate.nullable().optional(),
  periodsTaken: z.coerce.number().int().min(0).max(500).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});
export type ProgressSaveInput = z.infer<typeof progressSaveSchema>;

export const trackerQuerySchema = z.strictObject({ classId: uuid.optional(), mine: z.stringbool().optional() });
export type TrackerQuery = z.infer<typeof trackerQuerySchema>;
