import { z } from 'zod';

/** Shared field schemas so every module validates the same way. */
export const uuid = z.uuid();
export const isoDate = z.iso.date();
export const mobile = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number');
export const optionalMobile = z.union([mobile, z.literal('')]).optional().transform((v) => v || null);
export const email = z.email().trim().toLowerCase().max(160);
export const optionalEmail = z.union([email, z.literal('')]).optional().transform((v) => v || null);
export const name = z.string().trim().min(1).max(120);
export const optionalText = (max = 500) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const amount = z.coerce.number().min(0).max(99_99_99_999).multipleOf(0.01);
export const percent = z.coerce.number().min(0).max(100);
export const aadhaar = z.string().trim().regex(/^\d{12}$/, 'Aadhaar is 12 digits');
export const optionalAadhaar = z.union([aadhaar, z.literal('')]).optional().transform((v) => v || null);
/** The 12-digit APAAR ID; spaces and dashes are dropped ("1234 5678 9012"). Empty or null clears it. */
export const optionalApaar = z
  .string()
  .nullish()
  .transform((v) => (v ?? '').replace(/[\s-]/g, ''))
  .refine((v) => v === '' || /^\d{12}$/.test(v), 'APAAR ID is 12 digits')
  .transform((v) => v || null);
export const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(128)
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/\d/, 'Add a number');
export const idParam = { schema: uuid };

/**
 * The PATCH version of a create schema: every field optional and no default filled in.
 * Zod's own `.partial()` keeps `.default()`, so a partial edit would silently reset every
 * defaulted field it did not mention.
 */
export function patchOf<T extends z.ZodObject>(schema: T) {
  const undefaulted = Object.fromEntries(
    Object.entries(schema.shape)
      .filter(([, s]) => s instanceof z.ZodDefault)
      .map(([k, s]) => [k, z.optional((s as z.ZodDefault).removeDefault() as z.ZodType)]),
  );
  return schema.partial().extend(undefaulted) as unknown as ReturnType<T['partial']>;
}
