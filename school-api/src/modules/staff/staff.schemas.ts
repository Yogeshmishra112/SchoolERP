import { z } from 'zod';
import { listQueryWith } from '../../common/http/pagination.js';
import { amount, email, isoDate, mobile, name, optionalMobile, optionalText, password, uuid, patchOf } from '../../common/http/schemas.js';

const pin = z.string().trim().regex(/^\d{6}$/, 'PIN is 6 digits');
const text = (max = 120) => optionalText(max);
export const PRIMARY_ROLES = ['Principal', 'Other-Staff', 'Teacher', 'Receptionist', 'Accountant', 'HR'] as const;

/** Required (spec asterisks): first name, email, mobile, current PIN, permanent PIN, joining date. */
export const staffSchema = z.strictObject({
  firstName: name.max(60),
  middleName: text(60),
  lastName: text(60),
  gender: z.enum(['Male', 'Female', 'Other']).optional().nullable(),
  maritalStatus: text(20),
  dob: isoDate.optional().nullable(),
  email,
  mobile,
  altMobile: optionalMobile,
  pan: z
    .union([z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Invalid PAN'), z.literal('')])
    .optional()
    .transform((v) => v || null),
  address: z.strictObject({
    current: z.strictObject({ line: text(300), city: text(80), state: text(80), pin }),
    sameAddress: z.boolean().default(false),
    permanent: z.strictObject({ line: text(300), city: text(80), state: text(80), pin }),
  }),
  parents: z.record(z.string(), z.unknown()).default({}),
  primaryRole: z.enum(PRIMARY_ROLES).optional().nullable(),
  designation: text(40),
  departmentId: uuid.optional().nullable(),
  joiningDate: isoDate,
  employmentType: z.enum(['Full Time', 'Part Time']).default('Full Time'),
  paymentMode: z.enum(['Bank Transfer', 'Cash', 'Cheque']).default('Bank Transfer'),
  salary: amount.default(0),
  biometricId: text(20),
  bank: z
    .strictObject({ accountNo: text(20), bankName: text(80), branch: text(80), ifsc: text(11), holder: text(120) })
    .partial()
    .default({}),
  leaveBalance: z
    .strictObject({ pl: z.coerce.number().int().min(0).max(365), sl: z.coerce.number().int().min(0).max(365), cl: z.coerce.number().int().min(0).max(365) })
    .default({ pl: 0, sl: 0, cl: 0 }),
});
export type StaffInput = z.infer<typeof staffSchema>;

/** Staff import: rows are checked one by one against staffSchema, so errors carry their row number. */
export const staffBulkSchema = z.strictObject({
  rows: z.array(z.record(z.string(), z.unknown())).min(1, 'The file has no staff').max(300, 'At most 300 staff per file'),
  dryRun: z.boolean().default(true),
});
export type StaffBulkInput = z.infer<typeof staffBulkSchema>;

export const staffUpdateSchema = patchOf(staffSchema).extend({ active: z.boolean().optional() });
export type StaffUpdate = z.infer<typeof staffUpdateSchema>;

export const staffListSchema = listQueryWith({
  primaryRole: z.enum(PRIMARY_ROLES).optional(),
  departmentId: uuid.optional(),
  active: z.stringbool().optional(),
});
export type StaffListQuery = z.infer<typeof staffListSchema>;

export const accessSchema = z.strictObject({
  enabled: z.boolean(),
  permissions: z.array(z.string().max(60)).max(100),
  /** Only when creating a login for the first time. */
  password: password.optional(),
});
export type AccessInput = z.infer<typeof accessSchema>;
