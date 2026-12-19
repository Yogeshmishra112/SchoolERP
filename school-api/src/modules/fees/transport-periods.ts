import { money } from '../../common/utils/money.js';

/**
 * When a student used school transport and at what monthly fee. Months are `YYYY-MM`; `until` is the
 * last month charged (null while the student still uses it). Periods never overlap and are in order.
 */
export interface TransportPeriod {
  from: string;
  until: string | null;
  fee: number;
}

/** Rows saved before periods existed: their fee applied to every month, as the ledger billed them. */
export const LEGACY_FROM = '0000-01';

const prevMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number) as [number, number];
  return mo === 1 ? `${String(y - 1).padStart(4, '0')}-12` : `${String(y).padStart(4, '0')}-${String(mo - 1).padStart(2, '0')}`;
};

/** The student's periods: the stored list, else one open period for an old row with a fee. */
export function periodsOf(transport: Record<string, unknown> | null | undefined, extra: Record<string, unknown> | null | undefined): TransportPeriod[] {
  const stored = extra?.transportPeriods as TransportPeriod[] | undefined;
  if (Array.isArray(stored)) return stored;
  const fee = Number(transport?.fee ?? 0);
  return transport && fee > 0 ? [{ from: LEGACY_FROM, until: null, fee: money(fee) }] : [];
}

/** Monthly transport fee for a month, or 0 when the student did not use transport then. */
export function transportFeeIn(periods: TransportPeriod[], month: string): number {
  const p = periods.find((x) => x.from <= month && (x.until === null || month <= x.until));
  return p ? p.fee : 0;
}

/** Ends every period before `month`: later ones go, one that runs into it stops the month before. */
function endBefore(periods: TransportPeriod[], month: string): TransportPeriod[] {
  const last = prevMonth(month);
  return periods
    .filter((p) => p.from < month)
    .map((p) => (p.until === null || p.until >= month ? { ...p, until: last } : p));
}

/**
 * Starts transport, or changes its fee, from `from`. Months before `from` keep what they were.
 * The same fee from an earlier or later month while transport is on corrects the start month.
 */
export function startTransport(periods: TransportPeriod[], fee: number, from: string): TransportPeriod[] {
  const open = periods.find((p) => p.until === null);
  if (open && money(open.fee) === money(fee)) {
    if (open.from === from) return periods;
    const others = endBefore(periods.filter((p) => p !== open), from);
    return [...others, { ...open, from }].sort((a, b) => a.from.localeCompare(b.from));
  }
  return [...endBefore(periods, from), { from, until: null, fee: money(fee) }];
}

/** Stops transport after `until` (the last month charged). Nothing changes when it is already off. */
export function stopTransport(periods: TransportPeriod[], until: string): TransportPeriod[] {
  if (!periods.some((p) => p.until === null || p.until > until)) return periods;
  const next = until.slice(0, 7);
  const [y, m] = next.split('-').map(Number) as [number, number];
  const after = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return endBefore(periods, after);
}
