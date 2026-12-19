import { z } from 'zod';
import { listQueryWith } from '../../common/http/pagination.js';
import { amount, isoDate, name, percent, uuid } from '../../common/http/schemas.js';

export const RECEIPT_MODES = ['Cash', 'UPI', 'NEFT', 'Cheque', 'Card'] as const;
export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');

export const feeTypeSchema = z.strictObject({
  name: name.max(80),
  frequency: z.enum(['Monthly', 'One Time', 'Quarterly', 'Yearly']),
  active: z.boolean().default(true),
});
export type FeeTypeInput = z.infer<typeof feeTypeSchema>;

const relaxation = z.strictObject({ category: z.string().trim().min(1).max(20), general: amount, discount: percent, final: amount });

export const feeStructureSchema = z.strictObject({
  name: name.max(120),
  feeTypeId: uuid,
  classIds: z.array(uuid).min(1, 'Pick at least one class').max(100),
  optional: z.boolean().default(false),
  generalAmount: amount,
  taxPercent: percent.default(0),
  relaxations: z.array(relaxation).max(10).default([]),
  months: z.array(month).max(24).optional(),
  fine: z
    .strictObject({ dueDay: z.coerce.number().int().min(1).max(28), type: z.enum(['None', 'Fixed', 'Per Day']), amount, maxAmount: amount })
    .default({ dueDay: 10, type: 'None', amount: 0, maxAmount: 0 }),
  active: z.boolean().default(true),
});
export type FeeStructureInput = z.infer<typeof feeStructureSchema>;

export const collectSchema = z.strictObject({
  studentId: uuid,
  paidOn: isoDate,
  mode: z.enum(RECEIPT_MODES),
  reference: z.string().trim().max(60).optional().transform((v) => v || null),
  remarks: z.string().trim().max(500).optional().transform((v) => v || null),
  lines: z
    .array(
      z.strictObject({
        structureId: z.union([uuid, z.literal('transport'), z.string().regex(/^charge:[0-9a-f-]{36}$/)]),
        month: month.nullable(),
        paid: amount,
        discount: amount.default(0),
        /** Waive this line's late fine (needs fees.discount and a reason). */
        waiveFine: z.boolean().default(false),
      }),
    )
    .max(60)
    .default([]),
  /** What the parent handed over. Left out = exactly what the lines settle. More than the lines = advance credit. */
  received: amount.optional(),
  /** Spend the student's advance credit on these lines before asking for cash. */
  useCredit: z.boolean().default(false),
  waiverReason: z.string().trim().max(200).optional().transform((v) => v || null),
});
export type CollectInput = z.infer<typeof collectSchema>;

export const receiptListSchema = listQueryWith({
  from: isoDate.optional(),
  to: isoDate.optional(),
  studentId: uuid.optional(),
  mode: z.enum(RECEIPT_MODES).optional(),
});
export type ReceiptListQuery = z.infer<typeof receiptListSchema>;

export const cancelSchema = z.strictObject({ reason: z.string().trim().min(3).max(300) });
/** A cheque that bounced: dues come back, and the school may add a bounce charge. */
export const bounceSchema = z.strictObject({ reason: z.string().trim().min(3).max(300), charge: amount.default(0) });
export type BounceInput = z.infer<typeof bounceSchema>;
/** Paying back a student's advance credit (they left, or paid twice). */
export const refundSchema = z.strictObject({
  amount: amount.refine((v) => v > 0, 'More than zero'),
  mode: z.enum(RECEIPT_MODES),
  onDate: isoDate,
  reason: z.string().trim().min(3).max(300),
});
export type RefundInput = z.infer<typeof refundSchema>;
export const duesQuerySchema = z.strictObject({ upto: month.optional() });
export const reportQuerySchema = z.strictObject({ from: isoDate, to: isoDate });
