import { z } from 'zod';
import { password, uuid } from '../../common/http/schemas.js';

export const loginSchema = z.strictObject({
  login: z.string().trim().min(3).max(160),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const selectSchoolSchema = z.strictObject({ schoolId: uuid });
export type SelectSchoolInput = z.infer<typeof selectSchoolSchema>;

export const changePasswordSchema = z
  .strictObject({ currentPassword: z.string().min(1).max(128), newPassword: password })
  .refine((v) => v.currentPassword !== v.newPassword, { message: 'Choose a new password', path: ['newPassword'] });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
