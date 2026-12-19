import { describe, expect, it } from 'vitest';
import { chargesFor, settleKey, type Settled } from './fee-calculator.js';
import { LEGACY_FROM, periodsOf, startTransport, stopTransport, transportFeeIn } from './transport-periods.js';

const months = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03'];
const opts = { uptoMonth: '2027-03', today: '2026-12-16', sessionMonths: months };
const transport = (periods: ReturnType<typeof periodsOf>, settled: Settled = new Map()) =>
  chargesFor({ classId: 'c', relaxation: 'General', transportPeriods: periods }, [], settled, opts).map((l) => [l.month, l.amount, l.due]);

describe('transport periods', () => {
  it('reads an old row with a fee as charged every month', () => {
    expect(periodsOf({ fee: 800 }, {})).toEqual([{ from: LEGACY_FROM, until: null, fee: 800 }]);
    expect(periodsOf(null, {})).toEqual([]);
    expect(periodsOf({ fee: 800 }, { transportPeriods: [] })).toEqual([]);
  });

  it('bills only from the start month', () => {
    const p = startTransport([], 500, '2026-10');
    expect(transport(p).map((x) => x[0])).toEqual(['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03']);
  });

  it('a new fee applies from its month; earlier months keep the old fee', () => {
    const p = startTransport(startTransport([], 500, '2026-10'), 600, '2027-01');
    expect(p).toEqual([
      { from: '2026-10', until: '2026-12', fee: 500 },
      { from: '2027-01', until: null, fee: 600 },
    ]);
    expect(transportFeeIn(p, '2026-12')).toBe(500);
    expect(transportFeeIn(p, '2027-02')).toBe(600);
  });

  it('the same fee from another month corrects the start', () => {
    expect(startTransport([{ from: '2026-10', until: null, fee: 500 }], 500, '2026-08')).toEqual([{ from: '2026-08', until: null, fee: 500 }]);
  });

  it('stopping keeps the months up to the last one charged', () => {
    const p = stopTransport(startTransport([], 500, '2026-10'), '2026-12');
    expect(p).toEqual([{ from: '2026-10', until: '2026-12', fee: 500 }]);
    expect(transport(p).map((x) => x[0])).toEqual(['2026-10', '2026-11', '2026-12']);
  });

  it('stopping before the start removes the period; restarting adds a new one', () => {
    expect(stopTransport([{ from: '2026-10', until: null, fee: 500 }], '2026-09')).toEqual([]);
    const again = startTransport([{ from: '2026-04', until: '2026-06', fee: 400 }], 450, '2026-11');
    expect(again).toEqual([
      { from: '2026-04', until: '2026-06', fee: 400 },
      { from: '2026-11', until: null, fee: 450 },
    ]);
  });

  it('a paid month stays on the ledger, paid, after the dates change', () => {
    const settled: Settled = new Map([[settleKey('transport', '2026-10'), { paid: 500, discount: 0, fine: 0 }]]);
    const p = stopTransport([{ from: '2026-10', until: null, fee: 500 }], '2026-09');
    expect(transport(p, settled)).toEqual([['2026-10', 500, 0]]);
  });
});
