/**
 * Payroll arithmetic, kept free of the database so the rules can be tested on their own.
 *
 * A payslip is built from the staff member's salary structure for one month:
 * - Earnings marked "prorate" are paid for the days worked: (days in month − unpaid days − days
 *   before joining) / days in month. Basic is always prorated.
 * - A "% of Basic" head is worked out on the Basic actually earned that month.
 * - Fixed deductions are not prorated.
 * - Advance recovery and security money come last, and never take the net pay below zero.
 * Every amount is rounded to whole rupees, as salary is paid in rupees.
 */

export const HEAD_TYPES = ['Earning', 'Deduction'] as const;
export type HeadType = (typeof HEAD_TYPES)[number];
export const HEAD_CALCS = ['Fixed', 'PercentOfBasic'] as const;
export type HeadCalc = (typeof HEAD_CALCS)[number];
/** Heads the system relies on: they cannot be deleted or change type. */
export type SystemHead = 'basic' | 'advance' | 'security';

export interface HeadDef {
  id: string;
  name: string;
  type: HeadType;
  calc: HeadCalc;
  /** Percent for "% of Basic" heads. */
  rate: number;
  prorate: boolean;
  system: SystemHead | null;
  sortOrder: number;
  active: boolean;
}

/** One head in a staff member's structure. For a "% of Basic" head the amount is ignored: being listed means it applies. */
export interface StructureLine {
  headId: string;
  amount: number;
}

export interface SlipLine {
  headId: string;
  name: string;
  type: HeadType;
  /** Amount for a full month, before proration. */
  full: number;
  amount: number;
}

export interface SlipResult {
  daysInMonth: number;
  payDays: number;
  lines: SlipLine[];
  earnings: number;
  deductions: number;
  net: number;
}

export interface Recovery {
  /** What to take this month at most. */
  monthly: number;
  /** What is still owed (advance) or still to collect (security). */
  remaining: number;
}

export class PayrollRuleError extends Error {}

const rupees = (n: number) => Math.round(n);

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Days payable in a month for someone who joined on `joiningDate`, after unpaid leave. */
export function payDaysFor(month: string, joiningDate: string, unpaidDays: number) {
  const days = daysInMonth(month);
  const monthEnd = `${month}-${String(days).padStart(2, '0')}`;
  if (joiningDate > monthEnd) throw new PayrollRuleError(`Joined after ${month}: no salary for this month`);
  const before = joiningDate.slice(0, 7) === month ? Number(joiningDate.slice(8, 10)) - 1 : 0;
  const workable = days - before;
  if (unpaidDays < 0 || unpaidDays * 2 !== Math.round(unpaidDays * 2)) throw new PayrollRuleError('Unpaid days are counted in half days');
  if (unpaidDays > workable) throw new PayrollRuleError(`Unpaid days cannot be more than the ${workable} days to be paid`);
  return { daysInMonth: days, payDays: workable - unpaidDays };
}

export function computeSlip(input: {
  heads: HeadDef[];
  structure: StructureLine[];
  month: string;
  joiningDate: string;
  unpaidDays: number;
  advance?: Recovery | null;
  security?: Recovery | null;
}): SlipResult {
  const { daysInMonth: days, payDays } = payDaysFor(input.month, input.joiningDate, input.unpaidDays);
  const byId = new Map(input.heads.map((h) => [h.id, h]));
  const amountOf = new Map(input.structure.map((l) => [l.headId, l.amount]));
  const basicHead = input.heads.find((h) => h.system === 'basic');
  const fullBasic = basicHead ? (amountOf.get(basicHead.id) ?? 0) : 0;
  if (!basicHead || fullBasic <= 0) throw new PayrollRuleError('Set a Basic salary first');
  const factor = payDays / days;
  const earnedBasic = rupees(fullBasic * factor);

  const applied = input.structure
    .map((l) => byId.get(l.headId))
    .filter((h): h is HeadDef => !!h && h.active && h.system !== 'advance' && h.system !== 'security')
    .sort((a, b) => (a.type === b.type ? a.sortOrder - b.sortOrder || a.name.localeCompare(b.name) : a.type === 'Earning' ? -1 : 1));

  const lines: SlipLine[] = [];
  for (const h of applied) {
    if (h.calc === 'PercentOfBasic') {
      const full = rupees((fullBasic * h.rate) / 100);
      // Earning: prorated like Basic when marked so. Deduction (e.g. PF): on the Basic earned.
      const amount = h.type === 'Earning' ? (h.prorate ? rupees((full * payDays) / days) : full) : rupees((earnedBasic * h.rate) / 100);
      lines.push({ headId: h.id, name: h.name, type: h.type, full, amount });
      continue;
    }
    const full = rupees(amountOf.get(h.id) ?? 0);
    if (full <= 0) continue;
    const prorate = h.type === 'Earning' && (h.prorate || h.system === 'basic');
    lines.push({ headId: h.id, name: h.name, type: h.type, full, amount: prorate ? rupees(full * factor) : full });
  }

  const earnings = lines.filter((l) => l.type === 'Earning').reduce((n, l) => n + l.amount, 0);
  let deductions = lines.filter((l) => l.type === 'Deduction').reduce((n, l) => n + l.amount, 0);
  if (deductions > earnings) throw new PayrollRuleError('Deductions are more than the earnings for this month');

  // Recoveries last, and only from what is left.
  for (const [system, rec] of [
    ['advance', input.advance],
    ['security', input.security],
  ] as const) {
    if (!rec) continue;
    const head = input.heads.find((h) => h.system === system);
    const take = rupees(Math.max(0, Math.min(rec.monthly, rec.remaining, earnings - deductions)));
    if (!head || take <= 0) continue;
    lines.push({ headId: head.id, name: head.name, type: 'Deduction', full: rupees(rec.monthly), amount: take });
    deductions += take;
  }

  return { daysInMonth: days, payDays, lines, earnings, deductions, net: earnings - deductions };
}

/** A full month's figures for a structure, to preview it on the Salary tab. */
export function monthlyPreview(heads: HeadDef[], structure: StructureLine[]) {
  return computeSlip({ heads, structure, month: '2026-01', joiningDate: '2000-01-01', unpaidDays: 0 });
}
