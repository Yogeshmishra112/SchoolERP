import { money } from '../../common/utils/money.js';
import type { FeeStructure, FineRule } from './entities/fee-structure.entity.js';
import { transportFeeIn, type TransportPeriod } from './transport-periods.js';

/** What a student owes for one fee in one month (or once, for non-monthly fees). */
export interface ChargeLine {
  structureId: string;
  feeTypeId: string;
  label: string;
  month: string | null;
  amount: number;
  fine: number;
  paid: number;
  discount: number;
  due: number;
  /** Taken off the month's charge by a standing scholarship/concession (already left out of `amount`). */
  concession?: number;
}

/** A standing concession on one fee type ('transport' for transport), for months from..until. */
export interface Concession {
  feeTypeId: string;
  kind: 'Percent' | 'Amount';
  value: number;
  fromMonth: string;
  untilMonth: string | null;
}

/** Rupees off one month's charge: the largest concession that covers it, never more than the charge. */
export function concessionOff(list: Concession[] | undefined, feeTypeId: string, month: string | null, amount: number): number {
  if (!list?.length || !month) return 0;
  let best = 0;
  for (const c of list) {
    if (c.feeTypeId !== feeTypeId || month < c.fromMonth || (c.untilMonth && month > c.untilMonth)) continue;
    const off = c.kind === 'Percent' ? money((amount * c.value) / 100) : money(c.value);
    best = Math.max(best, off);
  }
  return money(Math.min(best, amount));
}

export interface StudentFeeProfile {
  classId: string;
  relaxation: string;
  optionalStructureIds?: string[];
  /** When the student used transport and at what monthly fee. */
  transportPeriods?: TransportPeriod[];
  /**
   * First month (YYYY-MM) this student is billed for in the session, when they joined mid-session
   * and the school bills from the admission month. Null bills the whole session.
   */
  feeStartMonth?: string | null;
}

export const TRANSPORT_STRUCTURE = 'transport';

/** Amount after relaxation: the row for the student's category, else the general final. */
export function amountFor(structure: Pick<FeeStructure, 'finalAmount' | 'relaxations'>, relaxation: string): number {
  const row = structure.relaxations.find((r) => r.category === relaxation);
  return money(row ? row.final : structure.finalAmount);
}

/** Late fine for a month's charge left unpaid after its due day. */
export function fineFor(rule: FineRule, month: string, unpaid: number, today: string): number {
  if (rule.type === 'None' || unpaid <= 0) return 0;
  const due = `${month}-${String(Math.min(Math.max(rule.dueDay, 1), 28)).padStart(2, '0')}`;
  if (today <= due) return 0;
  if (rule.type === 'Fixed') return money(Math.min(rule.amount, rule.maxAmount || rule.amount));
  const days = Math.floor((Date.parse(today) - Date.parse(due)) / 86_400_000);
  const raw = rule.amount * days;
  return money(rule.maxAmount > 0 ? Math.min(raw, rule.maxAmount) : raw);
}

/** Paid and discounted so far per `structureId|month`. */
export type Settled = Map<string, { paid: number; discount: number; fine: number }>;
export const settleKey = (structureId: string, month: string | null) => `${structureId}|${month ?? ''}`;

/**
 * Every charge for a student up to `uptoMonth` (YYYY-MM), with what is settled and what is due.
 * Pure: the caller loads structures and receipts; this decides the numbers.
 */
export function chargesFor(
  student: StudentFeeProfile,
  structures: Array<Pick<FeeStructure, 'id' | 'feeTypeId' | 'name' | 'classIds' | 'optional' | 'finalAmount' | 'relaxations' | 'months' | 'fine' | 'active'>>,
  settled: Settled,
  options: { uptoMonth: string; today: string; sessionMonths: string[]; extraCharges?: ExtraCharge[]; concessions?: Concession[] },
): ChargeLine[] {
  const lines: ChargeLine[] = [];
  const push = (structureId: string, feeTypeId: string, label: string, month: string | null, full: number, rule: FineRule | null) => {
    // A month with a payment keeps the amount it was charged at; a concession only lowers months not yet paid.
    const touched = settled.has(settleKey(structureId, month));
    const concession = touched ? 0 : concessionOff(options.concessions, feeTypeId, month, full);
    const amount = money(full - concession);
    if (amount <= 0) return;
    const s = settled.get(settleKey(structureId, month)) ?? { paid: 0, discount: 0, fine: 0 };
    // settled.paid is the base paid (fine excluded); settled.fine is fine already collected.
    const unpaid = Math.max(0, money(amount - s.paid - s.discount));
    const fine = rule && month ? Math.max(0, money(fineFor(rule, month, unpaid, options.today) - s.fine)) : 0;
    lines.push({ structureId, feeTypeId, label, month, amount, fine, paid: s.paid, discount: s.discount, due: money(unpaid + fine), ...(concession ? { concession } : {}) });
  };

  // Before the fee start, recurring charges are not billed. A fee charged once a session (annual
  // charges) still is, and a month that already has a payment stays visible.
  const billed = (structureId: string, month: string, once: boolean) =>
    once || !student.feeStartMonth || month >= student.feeStartMonth || settled.has(settleKey(structureId, month));

  for (const st of structures) {
    if (!st.active || !st.classIds.includes(student.classId)) continue;
    if (st.optional && !student.optionalStructureIds?.includes(st.id)) continue;
    const amount = amountFor(st, student.relaxation);
    const once = st.months.length === 1;
    for (const month of st.months.filter((m) => m <= options.uptoMonth && billed(st.id, m, once))) push(st.id, st.feeTypeId, st.name, month, amount, st.fine);
  }
  // Transport is billed only in the months it was used, at that month's fee. A month that was paid
  // stays on the ledger (as paid) even if the dates were changed afterwards.
  const periods = student.transportPeriods ?? [];
  for (const month of options.sessionMonths.filter((m) => m <= options.uptoMonth)) {
    const key = settleKey(TRANSPORT_STRUCTURE, month);
    const fee = transportFeeIn(periods, month);
    if (fee > 0 && billed(TRANSPORT_STRUCTURE, month, false)) push(TRANSPORT_STRUCTURE, TRANSPORT_STRUCTURE, 'Transport Fee', month, money(fee), null);
    else if (settled.has(key)) {
      const s = settled.get(key)!;
      push(TRANSPORT_STRUCTURE, TRANSPORT_STRUCTURE, 'Transport Fee', month, money(s.paid + s.discount), null);
    }
  }
  // One-off charges (cheque bounce…) are due at once, like a one-time fee.
  for (const c of options.extraCharges ?? []) push(chargeKey(c.id), CHARGE_FEE_TYPE, c.label, null, money(c.amount), null);
  return lines.sort((a, b) => (a.month ?? '').localeCompare(b.month ?? '') || a.label.localeCompare(b.label));
}

export interface ExtraCharge {
  id: string;
  label: string;
  amount: number;
}
export const CHARGE_FEE_TYPE = 'charge';
export const chargeKey = (id: string) => `charge:${id}`;

/** What one receipt line applies to a charge: money paid (fine first), discount, fine waived. */
export interface Applied {
  paid: number;
  discount: number;
  fineWaived: number;
}

/** Fine collected out of `paid` on a line: money goes to the fine first, unless the fine is waived. */
export const fineCollected = (line: Pick<ChargeLine, 'fine'>, a: Applied) => (a.fineWaived > 0 ? 0 : money(Math.min(line.fine, a.paid)));

/** The lines as they stand after a receipt is applied. */
export function applyReceipt(lines: ChargeLine[], applied: Map<string, Applied>): ChargeLine[] {
  return lines.map((l) => {
    const a = applied.get(settleKey(l.structureId, l.month));
    if (!a) return l;
    const fine = fineCollected(l, a);
    const paid = money(l.paid + a.paid - fine);
    const discount = money(l.discount + a.discount);
    const fineLeft = Math.max(0, money(l.fine - fine - a.fineWaived));
    return { ...l, paid, discount, fine: fineLeft, due: money(Math.max(0, money(l.amount - paid - discount)) + fineLeft) };
  });
}

/**
 * The school's advance-payment discount for one receipt. `percent` off every advance month (after
 * the month of payment) of a listed fee type, but only when the receipt leaves nothing unpaid for
 * that fee for the whole session, and is paid by `lastDate`. Returns discount per line key.
 */
export function advanceDiscounts(
  rule: { enabled: boolean; percent: number; feeTypeIds: string[]; lastDate: string | null },
  lines: ChargeLine[],
  wanted: Map<string, { paid: number; discount: number; fineWaived?: number }>,
  paidOn: string,
  /** Structures charged more than once a session (and transport). Once-a-session fees are never "in advance". */
  recurring?: Set<string>,
): Map<string, number> {
  const out = new Map<string, number>();
  if (!rule.enabled || rule.percent <= 0 || (rule.lastDate && paidOn > rule.lastDate)) return out;
  const paidMonth = paidOn.slice(0, 7);
  const byStructure = new Map<string, ChargeLine[]>();
  for (const l of lines) {
    if (!l.month || !rule.feeTypeIds.includes(l.feeTypeId)) continue;
    byStructure.set(l.structureId, [...(byStructure.get(l.structureId) ?? []), l]);
  }
  for (const [structureId, group] of byStructure) {
    if (recurring ? !recurring.has(structureId) : group.length < 2) continue; // once-a-session fees are not "paid in advance"
    const advance = group.filter((l) => l.month! > paidMonth && l.due > 0);
    if (!advance.length) continue;
    const off = new Map(advance.map((l) => [settleKey(l.structureId, l.month), money(((l.due - l.fine) * rule.percent) / 100)]));
    const clears = group.every((l) => {
      const key = settleKey(l.structureId, l.month);
      const w = wanted.get(key) ?? { paid: 0, discount: 0, fineWaived: 0 };
      return money(w.paid + w.discount + (w.fineWaived ?? 0) + (off.get(key) ?? 0)) >= l.due;
    });
    if (clears) for (const [k, v] of off) if (v > 0) out.set(k, v);
  }
  return out;
}

/** Dues up to `uptoMonth` (and one-time charges), the last month fully paid, and the next month with dues. */
export function duesPicture(lines: ChargeLine[], uptoMonth: string) {
  const dueTill = money(lines.filter((l) => !l.month || l.month <= uptoMonth).reduce((a, l) => a + l.due, 0));
  const months = [...new Set(lines.filter((l) => l.month).map((l) => l.month!))].sort();
  const openOnce = lines.some((l) => !l.month && l.due > 0);
  let paidTill: string | null = null;
  if (!openOnce) {
    for (const m of months) {
      if (lines.some((l) => l.month === m && l.due > 0)) break;
      paidTill = m;
    }
  }
  const next = months.find((m) => lines.some((l) => l.month === m && l.due > 0)) ?? null;
  const nextDueAmount = next ? money(lines.filter((l) => l.month === next).reduce((a, l) => a + l.due, 0)) : 0;
  return { dueTill, paidTill, nextDueMonth: next, nextDueAmount };
}

/** Whole-session total, ignoring payments (the "annual fee" on a student card). */
export function annualTotal(lines: ChargeLine[]): number {
  return money(lines.reduce((a, l) => a + l.amount, 0));
}
