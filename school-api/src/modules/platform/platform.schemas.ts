import { z } from 'zod';
import { listQueryWith } from '../../common/http/pagination.js';
import { amount, email, isoDate, mobile, name, uuid } from '../../common/http/schemas.js';

export const PAYMENT_MODES = ['UPI', 'NEFT', 'Cheque', 'Cash', 'Complimentary'] as const;

const subscription = {
  planId: uuid,
  studentLimit: z.coerce.number().int().min(1).max(100_000),
  start: isoDate,
  months: z.coerce.number().int().refine((m) => [3, 6, 12, 24].includes(m), 'Duration is 3, 6, 12 or 24 months'),
  amount,
  mode: z.enum(PAYMENT_MODES),
  reference: z.string().trim().max(60).default(''),
};

export const registerSchoolSchema = z.strictObject({
  name: name.max(160),
  board: z.string().trim().min(1).max(40),
  address: z.string().trim().min(1).max(300),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().min(1).max(80),
  adminName: name,
  adminLogin: email,
  adminMobile: mobile,
  ...subscription,
});
export type RegisterSchoolInput = z.infer<typeof registerSchoolSchema>;

export const renewSchema = z.strictObject(subscription);
export type RenewInput = z.infer<typeof renewSchema>;

export const changePlanSchema = z.strictObject({ planId: uuid, studentLimit: z.coerce.number().int().min(1).max(100_000) });
export type ChangePlanInput = z.infer<typeof changePlanSchema>;

export const statusSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('active') }),
  z.strictObject({ status: z.enum(['suspended', 'inactive']), reason: z.string().trim().min(3).max(500) }),
]);
export type StatusInput = z.infer<typeof statusSchema>;

export const planSchema = z.strictObject({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,30}$/),
  name: name.max(80),
  pricePerStudent: amount.refine((v) => v > 0, 'Price must be more than zero'),
  defaultLimit: z.coerce.number().int().min(1).max(100_000),
  modules: z.array(z.string().trim().min(1).max(60)).min(1).max(40),
  description: z.string().trim().max(500).default(''),
  active: z.boolean().default(true),
});
export type PlanInput = z.infer<typeof planSchema>;

export const vendorSchema = z.strictObject({
  legalName: name.max(160),
  gstin: z.union([z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid GSTIN'), z.literal('')]),
  address: z.string().trim().max(300),
  supportEmail: email,
  supportPhone: mobile,
  invoicePrefix: z.string().trim().min(1).max(12).regex(/^[A-Z0-9/_-]+$/i),
});
export type VendorInput = z.infer<typeof vendorSchema>;

export const schoolListSchema = listQueryWith({
  status: z.enum(['active', 'suspended', 'inactive']).optional(),
  subscription: z.enum(['active', 'expiring', 'expired']).optional(),
  planId: uuid.optional(),
});
export type SchoolListQuery = z.infer<typeof schoolListSchema>;

export const ticketStatusSchema = z.strictObject({ status: z.enum(['Open', 'In Progress', 'Resolved']) });
export const ticketReplySchema = z.strictObject({ text: z.string().trim().min(1).max(4000) });
export const ticketListSchema = listQueryWith({ status: z.enum(['Open', 'In Progress', 'Resolved', 'Active']).optional(), schoolId: uuid.optional() });
export type TicketListQuery = z.infer<typeof ticketListSchema>;
