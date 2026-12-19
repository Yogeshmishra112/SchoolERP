import { describe, expect, it } from 'vitest';
import { advanceDiscounts, applyReceipt, chargesFor, chargeKey, duesPicture, fineCollected, settleKey, type Applied } from './fee-calculator.js';

const months = ['2026-04', '2026-05', '2026-06', '2026-07'];
const tuition = {
  id: 's1',
  feeTypeId: 'tuition',
  name: 'Tuition Fee',
  classIds: ['c1'],
  optional: false,
  finalAmount: 1000,
  relaxations: [],
  months,
  fine: { dueDay: 10, type: 'Fixed' as const, amount: 50, maxAmount: 50 },
  active: true,
};
const annual = { ...tuition, id: 's2', feeTypeId: 'annual', name: 'Annual Charges', finalAmount: 3000, months: ['2026-04'], fine: { dueDay: 10, type: 'None' as const, amount: 0, maxAmount: 0 } };
const student = { classId: 'c1', relaxation: 'General' };
// Paying on 5 May: April is late (fine 50), May is this month (not late yet), June and July are advance months.
const year = chargesFor(student, [tuition, annual], new Map(), { uptoMonth: '2026-07', today: '2026-05-05', sessionMonths: months });
const key = (id: string, m: string | null) => settleKey(id, m);
const rule = { enabled: true, percent: 10, feeTypeIds: ['tuition'], lastDate: '2026-05-31' };

describe('fee collection rules', () => {
  it('shows dues till this month, and nothing paid yet', () => {
    expect(duesPicture(year, '2026-05')).toEqual({ dueTill: 1050 + 1000 + 3000, paidTill: null, nextDueMonth: '2026-04', nextDueAmount: 4050 });
  });

  it('money pays the late fine first, unless the fine is waived', () => {
    const april = year.find((l) => l.structureId === 's1' && l.month === '2026-04')!;
    expect(fineCollected(april, { paid: 1050, discount: 0, fineWaived: 0 })).toBe(50);
    expect(fineCollected(april, { paid: 1000, discount: 0, fineWaived: 50 })).toBe(0);
    const after = applyReceipt(year, new Map([[key('s1', '2026-04'), { paid: 1000, discount: 0, fineWaived: 50 }]]));
    expect(after.find((l) => l.structureId === 's1' && l.month === '2026-04')!.due).toBe(0);
  });

  it('after paying April and May, the parent is paid till May and June is next', () => {
    const applied = new Map<string, Applied>([
      [key('s1', '2026-04'), { paid: 1050, discount: 0, fineWaived: 0 }],
      [key('s2', '2026-04'), { paid: 3000, discount: 0, fineWaived: 0 }],
      [key('s1', '2026-05'), { paid: 1000, discount: 0, fineWaived: 0 }],
    ]);
    expect(duesPicture(applyReceipt(year, applied), '2026-05')).toEqual({ dueTill: 0, paidTill: '2026-05', nextDueMonth: '2026-06', nextDueAmount: 1000 });
  });

  it('a part payment leaves the rest of that month due', () => {
    const after = applyReceipt(year, new Map([[key('s1', '2026-05'), { paid: 400, discount: 0, fineWaived: 0 }]]));
    expect(after.find((l) => l.structureId === 's1' && l.month === '2026-05')).toMatchObject({ paid: 400, due: 600 });
  });

  it('gives the advance discount on future months when the whole fee for the session is cleared', () => {
    const wanted = new Map([
      [key('s1', '2026-04'), { paid: 1050, discount: 0 }],
      [key('s1', '2026-05'), { paid: 1000, discount: 0 }],
      [key('s1', '2026-06'), { paid: 900, discount: 0 }],
      [key('s1', '2026-07'), { paid: 900, discount: 0 }],
    ]);
    const off = advanceDiscounts(rule, year, wanted, '2026-05-05');
    expect([...off.entries()]).toEqual([
      [key('s1', '2026-06'), 100],
      [key('s1', '2026-07'), 100],
    ]);
  });

  it('gives no advance discount when a month is left unpaid, after the last date, or when it is off', () => {
    const partial = new Map([
      [key('s1', '2026-04'), { paid: 1050, discount: 0 }],
      [key('s1', '2026-05'), { paid: 1000, discount: 0 }],
      [key('s1', '2026-06'), { paid: 900, discount: 0 }],
    ]);
    expect(advanceDiscounts(rule, year, partial, '2026-05-05').size).toBe(0);
    const full = new Map([...partial, [key('s1', '2026-07'), { paid: 900, discount: 0 }]]);
    expect(advanceDiscounts({ ...rule, lastDate: '2026-05-01' }, year, full, '2026-05-05').size).toBe(0);
    expect(advanceDiscounts({ ...rule, enabled: false }, year, full, '2026-05-05').size).toBe(0);
    // A fee charged twice a session still counts as recurring when only one of its months is left.
    const term = new Map([[key('s1', '2026-07'), { paid: 900, discount: 0 }]]);
    const onlyJuly = year.filter((l) => !(l.structureId === 's1' && l.month !== '2026-07'));
    expect(advanceDiscounts(rule, onlyJuly, term, '2026-05-05', new Set(['s1'])).get(key('s1', '2026-07'))).toBe(100);
    // Annual charges are once a session: never "in advance".
    expect(advanceDiscounts({ ...rule, feeTypeIds: ['annual'] }, year, new Map([[key('s2', '2026-04'), { paid: 3000, discount: 0 }]]), '2026-04-01').size).toBe(0);
  });

  it('a one-off charge (cheque bounce) is due at once and blocks "paid till"', () => {
    const withCharge = chargesFor(student, [tuition], new Map(), { uptoMonth: '2026-05', today: '2026-05-05', sessionMonths: months, extraCharges: [{ id: 'x', label: 'Cheque bounce charge', amount: 300 }] });
    const charge = withCharge.find((l) => l.structureId === chargeKey('x'))!;
    expect(charge).toMatchObject({ month: null, due: 300, feeTypeId: 'charge' });
    const paidMonths = applyReceipt(
      withCharge,
      new Map([
        [key('s1', '2026-04'), { paid: 1050, discount: 0, fineWaived: 0 }],
        [key('s1', '2026-05'), { paid: 1000, discount: 0, fineWaived: 0 }],
      ]),
    );
    expect(duesPicture(paidMonths, '2026-05')).toMatchObject({ dueTill: 300, paidTill: null });
  });
});
