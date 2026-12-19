import { describe, expect, it } from 'vitest';
import { chargesFor, concessionOff, settleKey, type Concession } from './fee-calculator.js';

const tuition = {
  id: 's1',
  feeTypeId: 't1',
  name: 'Tuition Fee',
  classIds: ['c1'],
  optional: false,
  finalAmount: 1000,
  relaxations: [],
  months: ['2026-04', '2026-05', '2026-06'],
  fine: { dueDay: 10, type: 'None' as const, amount: 0, maxAmount: 0 },
  active: true,
};
const opts = { uptoMonth: '2026-06', today: '2026-06-01', sessionMonths: ['2026-04', '2026-05', '2026-06'] };
const half: Concession = { feeTypeId: 't1', kind: 'Percent', value: 50, fromMonth: '2026-05', untilMonth: null };

describe('concessions', () => {
  it('takes the largest covering concession, capped at the charge', () => {
    expect(concessionOff([half], 't1', '2026-04', 1000)).toBe(0);
    expect(concessionOff([half], 't1', '2026-05', 1000)).toBe(500);
    expect(concessionOff([half, { ...half, kind: 'Amount', value: 700 }], 't1', '2026-05', 1000)).toBe(700);
    expect(concessionOff([{ ...half, kind: 'Amount', value: 5000 }], 't1', '2026-05', 1000)).toBe(1000);
    expect(concessionOff([{ ...half, untilMonth: '2026-05' }], 't1', '2026-06', 1000)).toBe(0);
    expect(concessionOff([half], 'other', '2026-05', 1000)).toBe(0);
  });

  it('lowers unpaid months only, and a full concession drops the month', () => {
    const settled = new Map([[settleKey('s1', '2026-05'), { paid: 1000, discount: 0, fine: 0 }]]);
    const lines = chargesFor({ classId: 'c1', relaxation: 'General' }, [tuition], settled, { ...opts, concessions: [half] });
    expect(lines.map((l) => [l.month, l.amount, l.due, l.concession ?? 0])).toEqual([
      ['2026-04', 1000, 1000, 0],
      ['2026-05', 1000, 0, 0],
      ['2026-06', 500, 500, 500],
    ]);
    const free = chargesFor({ classId: 'c1', relaxation: 'General' }, [tuition], new Map(), { ...opts, concessions: [{ ...half, value: 100 }] });
    expect(free.map((l) => l.month)).toEqual(['2026-04']);
  });
});
