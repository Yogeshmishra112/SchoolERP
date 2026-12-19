import { z } from 'zod';
import { listQueryWith } from '../../common/http/pagination.js';
import { amount, isoDate, optionalText, percent, uuid } from '../../common/http/schemas.js';
import { HEAD_CALCS, HEAD_TYPES } from './payroll-calculator.js';
import { SALARY_TXN_KINDS } from './entities/payroll.entities.js';

export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month is YYYY-MM');
export const PAY_MODES = ['Bank Transfer', 'Cash', 'UPI', 'NEFT', 'Cheque'] as const;
const positive = amount.refine((n) => n > 0, 'Must be more than zero');

/** A payout needs a reference unless it is cash. */
const payout = {
  paidOn: isoDate,
  mode: z.enum(PAY_MODES),
  reference: optionalText(60),
};
const needsReference = <T extends { mode: string; reference: string | null }>(v: T, ctx: z.RefinementCtx) => {
  if (v.mode !== 'Cash' && !v.reference) ctx.addIssue({ code: 'custom', path: ['reference'], message: 'Enter the transaction ID or cheque number' });
};

export const headSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(60),
    type: z.enum(HEAD_TYPES),
    calc: z.enum(HEAD_CALCS).default('Fixed'),
    rate: percent.default(0),
    prorate: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(999).optional(),
    active: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.calc === 'PercentOfBasic' && !(v.rate > 0)) ctx.addIssue({ code: 'custom', path: ['rate'], message: 'Enter the percent of Basic' });
  });
export type HeadInput = z.infer<typeof headSchema>;
export const headUpdateSchema = z.strictObject({
  name: z.string().trim().min(1).max(60).optional(),
  calc: z.enum(HEAD_CALCS).optional(),
  rate: percent.optional(),
  prorate: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  active: z.boolean().optional(),
});
export type HeadUpdateInput = z.infer<typeof headUpdateSchema>;

export const structureSchema = z.strictObject({
  lines: z
    .array(z.strictObject({ headId: uuid, amount: amount.default(0) }))
    .min(1)
    .max(40)
    .refine((l) => new Set(l.map((x) => x.headId)).size === l.length, 'A head appears twice'),
  effectiveFrom: isoDate.optional(),
});
export type StructureInput = z.infer<typeof structureSchema>;

export const payrollQuerySchema = z.object({ month });

export const createSlipSchema = z.strictObject({
  staffId: uuid,
  month,
  /** Left out: taken from the staff register and leave without pay. */
  unpaidDays: z.coerce.number().min(0).max(31).multipleOf(0.5).optional(),
  remarks: optionalText(300),
});
export type CreateSlipInput = z.infer<typeof createSlipSchema>;

export const bulkCreateSchema = z.strictObject({ month, staffIds: z.array(uuid).max(500).optional() });
export const idsSchema = z.strictObject({ ids: z.array(uuid).min(1).max(500) });
export const rejectSchema = z.strictObject({ reason: z.string().trim().min(3).max(300) });

export const paySchema = z.strictObject({ ...payout, amount: positive.optional(), remarks: optionalText(300) }).superRefine(needsReference);
export type PayInput = z.infer<typeof paySchema>;

export const advanceSchema = z
  .strictObject({ staffId: uuid, amount: positive, monthlyRecovery: positive, givenOn: isoDate, mode: z.enum(PAY_MODES), reference: optionalText(60), remarks: optionalText(300) })
  .superRefine((v, ctx) => {
    needsReference({ ...v }, ctx);
    if (v.monthlyRecovery > v.amount) ctx.addIssue({ code: 'custom', path: ['monthlyRecovery'], message: 'Monthly recovery cannot be more than the advance' });
  });
export type AdvanceInput = z.infer<typeof advanceSchema>;

export const securitySchema = z
  .strictObject({ staffId: uuid, target: positive, monthlyDeduction: positive, since: isoDate })
  .refine((v) => v.monthlyDeduction <= v.target, { path: ['monthlyDeduction'], message: 'Monthly deduction cannot be more than the total' });
export type SecurityInput = z.infer<typeof securitySchema>;

export const refundSchema = z.strictObject(payout).superRefine(needsReference);
export type RefundInput = z.infer<typeof refundSchema>;

export const txnQuerySchema = listQueryWith({ month: month.optional(), staffId: uuid.optional(), kind: z.enum(SALARY_TXN_KINDS).optional() });
export type TxnQuery = z.infer<typeof txnQuerySchema>;
