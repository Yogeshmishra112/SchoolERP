import { addDays } from '../../common/utils/dates.js';
import type { LeaveType } from './entities/hr.entities.js';

/** ISO weekday, Monday 1 … Sunday 7. */
export const isoDay = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

/** The dates from..to (inclusive) that are school days. */
export function schoolDates(from: string, to: string, schoolDays: readonly number[]): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (schoolDays.includes(isoDay(d))) out.push(d);
  return out;
}

/** Days a leave takes: school days in the range, or half a day. */
export function leaveDays(from: string, to: string, halfDay: boolean, schoolDays: readonly number[]): number {
  const n = schoolDates(from, to, schoolDays).length;
  return halfDay ? Math.min(n, 0.5) : n;
}

export const PAID_TYPES = ['CL', 'SL', 'PL'] as const;
export type Balance = { cl: number; sl: number; pl: number };

/** What is left of each yearly allowance after approved leave; pending leave shown apart. */
export function balances(allowed: Balance, leaves: ReadonlyArray<{ type: LeaveType; days: number; status: string }>) {
  const sum = (type: LeaveType, status: string) => leaves.filter((l) => l.type === type && l.status === status).reduce((a, l) => a + Number(l.days), 0);
  return PAID_TYPES.map((t) => {
    const key = t.toLowerCase() as keyof Balance;
    const used = sum(t, 'Approved');
    return { type: t, allowed: allowed[key] ?? 0, used, pending: sum(t, 'Pending'), left: (allowed[key] ?? 0) - used };
  });
}

/** True when two date ranges share a day. */
export const overlaps = (a: { fromDate: string; toDate: string }, b: { fromDate: string; toDate: string }) => a.fromDate <= b.toDate && b.fromDate <= a.toDate;

/**
 * Unpaid days in a month for payroll: absent days, half of each half day, and LWP leave on school days.
 * A day on approved leave is not also counted as absent.
 */
export function unpaidDays(
  month: string,
  marks: ReadonlyArray<{ date: string; status: 'P' | 'A' | 'H' }>,
  leaves: ReadonlyArray<{ type: LeaveType; fromDate: string; toDate: string; halfDay: string | null }>,
  schoolDays: readonly number[],
): number {
  const inMonth = (d: string) => d.startsWith(month);
  const onLeave = new Map<string, number>(); // date → share of the day on leave
  let lwp = 0;
  for (const l of leaves) {
    for (const d of schoolDates(l.fromDate, l.toDate, schoolDays).filter(inMonth)) {
      const share = l.halfDay ? 0.5 : 1;
      onLeave.set(d, Math.min(1, (onLeave.get(d) ?? 0) + share));
      if (l.type === 'LWP') lwp += share;
    }
  }
  let marked = 0;
  for (const m of marks) {
    if (!inMonth(m.date)) continue;
    const away = m.status === 'A' ? 1 : m.status === 'H' ? 0.5 : 0;
    marked += Math.max(0, away - (onLeave.get(m.date) ?? 0));
  }
  return lwp + marked;
}
