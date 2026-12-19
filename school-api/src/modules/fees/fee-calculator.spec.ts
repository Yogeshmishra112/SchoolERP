import { LEGACY_FROM } from './transport-periods.js';
import { describe, expect, it } from 'vitest';
import { amountFor, chargesFor, fineFor, settleKey, type Settled } from './fee-calculator.js';

const tuition = {
  id: 's1',
  feeTypeId: 't1',
  name: 'Tuition Fee',
  classIds: ['c1'],
  optional: false,
  finalAmount: 1000,
  relaxations: [{ category: 'Staff Ward', general: 1000, discount: 50, final: 500 }],
  months: ['2026-04', '2026-05', '2026-06'],
  fine: { dueDay: 10, type: 'Fixed' as const, amount: 50, maxAmount: 50 },
  active: true,
};
const opts = { uptoMonth: '2026-05', today: '2026-05-05', sessionMonths: ['2026-04', '2026-05', '2026-06'] };

describe('fee calculator', () => {
  it('uses the relaxation row when one matches', () => {
    expect(amountFor(tuition, 'Staff Ward')).toBe(500);
    expect(amountFor(tuition, 'General')).toBe(1000);
  });

  it('charges only months up to the given month', () => {
    const lines = chargesFor({ classId: 'c1', relaxation: 'General' }, [tuition], new Map(), opts);
    expect(lines.map((l) => l.month)).toEqual(['2026-04', '2026-05']);
  });

  it('skips structures for other classes and optional fees not opted in', () => {
    expect(chargesFor({ classId: 'c2', relaxation: 'General' }, [tuition], new Map(), opts)).toHaveLength(0);
    expect(chargesFor({ classId: 'c1', relaxation: 'General' }, [{ ...tuition, optional: true }], new Map(), opts)).toHaveLength(0);
  });

  it('applies a fixed fine after the due day on the unpaid part only', () => {
    const lines = chargesFor({ classId: 'c1', relaxation: 'General' }, [tuition], new Map(), opts);
    expect(lines[0]).toMatchObject({ month: '2026-04', fine: 50, due: 1050 });
    expect(lines[1]).toMatchObject({ month: '2026-05', fine: 0, due: 1000 });
  });

  it('bills recurring fees only from the fee start month, but keeps once-a-session fees', () => {
    const annual = { ...tuition, id: 's2', name: 'Annual Charges', months: ['2026-04'], fine: { ...tuition.fine, type: 'None' as const } };
    const lines = chargesFor({ classId: 'c1', relaxation: 'General', feeStartMonth: '2026-05', transportPeriods: [{ from: LEGACY_FROM, until: null, fee: 300 }] }, [tuition, annual], new Map(), opts);
    expect(lines.map((l) => `${l.label} ${l.month}`)).toEqual(['Annual Charges 2026-04', 'Transport Fee 2026-05', 'Tuition Fee 2026-05']);
  });

  it('still shows a month before the fee start that was already paid', () => {
    const settled: Settled = new Map([[settleKey('s1', '2026-04'), { paid: 1000, discount: 0, fine: 0 }]]);
    const lines = chargesFor({ classId: 'c1', relaxation: 'General', feeStartMonth: '2026-05' }, [tuition], settled, opts);
    expect(lines.map((l) => l.month)).toEqual(['2026-04', '2026-05']);
    expect(lines[0]).toMatchObject({ due: 0 });
  });

  it('nets payments and discounts', () => {
    const settled: Settled = new Map([[settleKey('s1', '2026-04'), { paid: 900, discount: 100, fine: 0 }]]);
    const [april] = chargesFor({ classId: 'c1', relaxation: 'General' }, [tuition], settled, opts);
    expect(april).toMatchObject({ paid: 900, discount: 100, fine: 0, due: 0 });
  });

  it('caps a per-day fine', () => {
    expect(fineFor({ dueDay: 10, type: 'Per Day', amount: 10, maxAmount: 100 }, '2026-04', 500, '2026-06-01')).toBe(100);
    expect(fineFor({ dueDay: 10, type: 'Per Day', amount: 10, maxAmount: 0 }, '2026-04', 500, '2026-04-13')).toBe(30);
    expect(fineFor({ dueDay: 10, type: 'Per Day', amount: 10, maxAmount: 100 }, '2026-04', 0, '2026-06-01')).toBe(0);
  });

  it('adds transport for each session month', () => {
    const lines = chargesFor({ classId: 'c9', relaxation: 'General', transportPeriods: [{ from: LEGACY_FROM, until: null, fee: 700 }] }, [], new Map(), opts);
    expect(lines.map((l) => [l.label, l.amount])).toEqual([['Transport Fee', 700], ['Transport Fee', 700]]);
  });
});
