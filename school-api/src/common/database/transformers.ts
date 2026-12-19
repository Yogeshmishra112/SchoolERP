import type { ValueTransformer } from 'typeorm';
import { money } from '../utils/money.js';

/** numeric → number rounded to 2 places (pg returns numeric as string). */
export const moneyTransformer: ValueTransformer = {
  to: (v: number | null | undefined) => (v == null ? v : money(v)),
  from: (v: string | null) => (v == null ? null : money(v)),
};

/** numeric percentage → number. */
export const decimalTransformer: ValueTransformer = {
  to: (v: number | null | undefined) => v,
  from: (v: string | null) => (v == null ? null : Number(v)),
};
