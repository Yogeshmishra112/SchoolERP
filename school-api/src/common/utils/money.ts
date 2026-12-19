/** Money is stored as numeric(12,2). In code it is a number rounded to paise at every step. */
export function money(value: number | string | null | undefined): number {
  const n = typeof value === 'string' ? Number(value) : (value ?? 0);
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function sumMoney(values: Array<number | string | null | undefined>): number {
  return money(values.reduce<number>((acc, v) => acc + money(v), 0));
}

export function percentOf(amount: number, percent: number): number {
  return money((amount * percent) / 100);
}
