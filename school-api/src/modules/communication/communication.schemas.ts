import { z } from 'zod';
import { isoDate, mobile, optionalText, uuid } from '../../common/http/schemas.js';
import { CHANNELS, NOTICE_AUDIENCES, NOTICE_CATEGORIES, PROVIDERS } from './entities/communication.entities.js';

export const attachmentUploadSchema = z.strictObject({
  name: z.string().trim().min(1).max(160),
  /** data:<mime>;base64,<bytes> — PDF, PNG or JPEG up to 2 MB. */
  dataUrl: z.string().startsWith('data:').max(3_000_000),
});
export type AttachmentUploadInput = z.infer<typeof attachmentUploadSchema>;

const attachmentIds = z.array(uuid).max(5).default([]);

export const noticeSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(5000),
    category: z.enum(NOTICE_CATEGORIES),
    audience: z.enum(NOTICE_AUDIENCES),
    classIds: z.array(uuid).max(100).default([]),
    publishOn: isoDate,
    expiresOn: isoDate.nullish().transform((v) => v ?? null),
    pinned: z.boolean().default(false),
    attachmentIds,
  })
  .refine((n) => !n.expiresOn || n.expiresOn >= n.publishOn, { message: 'The notice must expire on or after the day it is published', path: ['expiresOn'] })
  .refine((n) => n.audience === 'students' || !n.classIds.length, { message: 'Classes apply only to a notice for students', path: ['classIds'] });
export type NoticeInput = z.infer<typeof noticeSchema>;

export const noticeListSchema = z.strictObject({
  /** board: what is live for me now. all: every notice of the session (for people who post). */
  view: z.enum(['board', 'all']).default('board'),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export type NoticeListQuery = z.infer<typeof noticeListSchema>;

export const audienceSchema = z.discriminatedUnion('type', [
  /** Families of students: every class when `classes` is empty; a null section is the whole class. */
  z.strictObject({ type: z.literal('students'), classes: z.array(z.strictObject({ classId: uuid, section: z.string().trim().max(10).nullish().transform((v) => v || null) })).max(100).default([]) }),
  /** Families of students marked absent on a day. */
  z.strictObject({ type: z.literal('absent'), date: isoDate }),
  /** Chosen students' families. */
  z.strictObject({ type: z.literal('selected'), studentIds: z.array(uuid).min(1).max(500) }),
  /** Every active staff member. */
  z.strictObject({ type: z.literal('staff') }),
]);
export type Audience = z.infer<typeof audienceSchema>;

export const sendSchema = z.strictObject({
  channel: z.enum(CHANNELS),
  audience: audienceSchema,
  body: z.string().trim().min(1).max(1000),
  noticeId: uuid.optional(),
});
export type SendInput = z.infer<typeof sendSchema>;

export const batchListSchema = z.strictObject({ channel: z.enum(CHANNELS).optional() });
export type BatchListQuery = z.infer<typeof batchListSchema>;

export const settingsSchema = z
  .strictObject({
    provider: z.enum(PROVIDERS),
    webhookUrl: optionalText(300),
    /** Leave out to keep the saved secret; null clears it. */
    webhookSecret: z.string().min(16, 'Use at least 16 characters').max(200).nullable().optional(),
    smsSender: z
      .string()
      .trim()
      .regex(/^[A-Z]{6}$/, 'Sender ID is 6 capital letters')
      .nullish()
      .or(z.literal(''))
      .transform((v) => v || null),
    smsEnabled: z.boolean(),
    whatsappEnabled: z.boolean(),
  })
  .refine((s) => s.provider !== 'webhook' || !!s.webhookUrl, { message: 'Enter the gateway URL', path: ['webhookUrl'] });
export type SettingsInput = z.infer<typeof settingsSchema>;

export const testSendSchema = z.strictObject({ channel: z.enum(CHANNELS), mobile });
export type TestSendInput = z.infer<typeof testSendSchema>;
