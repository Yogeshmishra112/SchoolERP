import { describe, expect, it } from 'vitest';
import { computeSlip, daysInMonth, payDaysFor, PayrollRuleError, type HeadDef } from './payroll-calculator.js';

const head = (id: string, over: Partial<HeadDef>): HeadDef => ({
  id,
  name: id,
  type: 'Earning',
  calc: 'Fixed',
  rate: 0,
  prorate: true,
  system: null,
  sortOrder: 0,
  active: true,
  ...over,
});
const heads: HeadDef[] = [
  head('basic', { name: 'Basic', system: 'basic', sortOrder: 0 }),
  head('hra', { name: 'HRA', sortOrder: 1 }),
  head('conv', { name: 'Conveyance', sortOrder: 2, prorate: false }),
  head('pf', { name: 'PF', type: 'Deduction', calc: 'PercentOfBasic', rate: 12, sortOrder: 10 }),
  head('pt', { name: 'Professional Tax', type: 'Deduction', sortOrder: 11 }),
  head('adv', { name: 'Advance recovery', type: 'Deduction', system: 'advance', sortOrder: 20 }),
  head('sec', { name: 'Security money', type: 'Deduction', system: 'security', sortOrder: 21 }),
];
const structure = [
  { headId: 'basic', amount: 18000 },
  { headId: 'hra', amount: 9000 },
  { headId: 'conv', amount: 1600 },
  { headId: 'pf', amount: 0 },
  { headId: 'pt', amount: 200 },
];
const base = { heads, structure, month: '2026-11', joiningDate: '2024-06-01', unpaidDays: 0 };

describe('payroll calculator', () => {
  it('pays a full month from the structure', () => {
    const slip = computeSlip(base);
    expect(slip.earnings).toBe(28600);
    expect(slip.lines.find((l) => l.headId === 'pf')?.amount).toBe(2160);
    expect(slip.deductions).toBe(2360);
    expect(slip.net).toBe(26240);
    expect(slip.payDays).toBe(30);
  });

  it('prorates earnings for unpaid days but not fixed deductions or non-prorated heads', () => {
    const slip = computeSlip({ ...base, unpaidDays: 3 }); // 27 of 30 days
    const by = (id: string) => slip.lines.find((l) => l.headId === id)?.amount;
    expect(by('basic')).toBe(16200);
    expect(by('hra')).toBe(8100);
    expect(by('conv')).toBe(1600);
    expect(by('pf')).toBe(1944); // 12% of Basic earned
    expect(by('pt')).toBe(200);
  });

  it('pays from the joining date in the month of joining', () => {
    expect(payDaysFor('2026-11', '2026-11-11', 0)).toEqual({ daysInMonth: 30, payDays: 20 });
    expect(() => payDaysFor('2026-11', '2026-12-01', 0)).toThrow(PayrollRuleError);
  });

  it('rejects unpaid days that are not half days or exceed the payable days', () => {
    expect(() => payDaysFor('2026-11', '2024-01-01', 1.3)).toThrow('half days');
    expect(() => payDaysFor('2026-11', '2026-11-21', 11)).toThrow('10 days');
    expect(payDaysFor('2026-11', '2024-01-01', 1.5).payDays).toBe(28.5);
  });

  it('recovers an advance and security money from what is left, never below zero', () => {
    const slip = computeSlip({ ...base, advance: { monthly: 5000, remaining: 3000 }, security: { monthly: 1000, remaining: 5000 } });
    expect(slip.lines.find((l) => l.headId === 'adv')?.amount).toBe(3000);
    expect(slip.lines.find((l) => l.headId === 'sec')?.amount).toBe(1000);
    expect(slip.net).toBe(22240);

    const thin = computeSlip({ ...base, unpaidDays: 29, advance: { monthly: 5000, remaining: 50000 } });
    expect(thin.net).toBe(0);
  });

  it('needs a Basic salary', () => {
    expect(() => computeSlip({ ...base, structure: [{ headId: 'hra', amount: 100 }] })).toThrow('Basic');
  });

  it('knows month lengths', () => {
    expect(daysInMonth('2028-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
  });
});
