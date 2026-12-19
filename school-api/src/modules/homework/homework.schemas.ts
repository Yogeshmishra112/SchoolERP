import { z } from 'zod';
import { isoDate, optionalText, uuid } from '../../common/http/schemas.js';
import { CHANNELS } from '../communication/entities/communication.entities.js';
import { HOMEWORK_CHECKS } from './entities/homework.entities.js';

export const homeworkSchema = z
  .strictObject({
    classId: uuid,
    section: z.string().trim().min(1).max(10),
    subjectId: uuid,
    title: z.string().trim().min(1).max(160),
    details: optionalText(3000),
    assignedOn: isoDate,
    dueOn: isoDate,
    attachmentIds: z.array(uuid).max(5).default([]),
  })
  .refine((h) => h.dueOn >= h.assignedOn, { message: 'The due date cannot be before the day it is set', path: ['dueOn'] });
export type HomeworkInput = z.infer<typeof homeworkSchema>;

export const homeworkListSchema = z.strictObject({
  from: isoDate.optional(),
  to: isoDate.optional(),
  classId: uuid.optional(),
  section: z.string().trim().max(10).optional(),
  subjectId: uuid.optional(),
  /** Only homework I set (or for my sections). */
  mine: z.stringbool().optional(),
});
export type HomeworkListQuery = z.infer<typeof homeworkListSchema>;

export const summarySchema = z.strictObject({ date: isoDate.optional() });
export type SummaryQuery = z.infer<typeof summarySchema>;

export const checksSaveSchema = z.strictObject({
  rows: z.array(z.strictObject({ studentId: uuid, status: z.enum(HOMEWORK_CHECKS).nullable(), remark: optionalText(160) })).max(300),
});
export type ChecksSaveInput = z.infer<typeof checksSaveSchema>;

export const notifySchema = z.strictObject({ channel: z.enum(CHANNELS) });
export type NotifyInput = z.infer<typeof notifySchema>;
