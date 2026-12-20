import { z } from 'zod';

/** The school code in a parent app address (/p/<code>). */
export const codeParam = { schema: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9_-]+$/) };

export const parentLoginSchema = z.strictObject({
  mobile: z.string().trim().min(10).max(16),
  password: z.string().min(1).max(128),
});
export type ParentLoginInput = z.infer<typeof parentLoginSchema>;

/** Easier than the staff rule (typed on a phone), still not trivial: 8+ characters with a letter and a number. */
export const parentPassword = z
  .string()
  .min(8, 'At least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Add a letter')
  .regex(/\d/, 'Add a number');

export const parentChangePasswordSchema = z
  .strictObject({ currentPassword: z.string().min(1).max(128), newPassword: parentPassword })
  .refine((v) => v.currentPassword !== v.newPassword, { message: 'Choose a new password', path: ['newPassword'] });
export type ParentChangePasswordInput = z.infer<typeof parentChangePasswordSchema>;

export const parentListQuerySchema = z.strictObject({
  search: z.string().trim().max(60).optional(),
  status: z.enum(['all', 'waiting', 'signed-in', 'blocked']).default('all'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type ParentListQuery = z.infer<typeof parentListQuerySchema>;

export const parentUpdateSchema = z.strictObject({ active: z.boolean() });
export type ParentUpdateInput = z.infer<typeof parentUpdateSchema>;

/** Letters, digits, spaces and . & ' - only: it is shown under an icon and in the phone's app list. */
export const parentAppNameSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .max(20, 'Keep it to 20 characters; phones show about 12 under the icon')
    .regex(/^[\p{L}\p{N} .&'-]*$/u, 'Use letters, numbers and spaces only')
    .nullable(),
});
export type ParentAppNameInput = z.infer<typeof parentAppNameSchema>;
