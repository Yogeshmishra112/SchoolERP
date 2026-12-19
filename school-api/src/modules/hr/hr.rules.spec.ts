import { describe, expect, it } from 'vitest';
import { balances, leaveDays, overlaps, schoolDates, unpaidDays } from './hr.rules.js';

const MON_SAT = [1, 2, 3, 4, 5, 6];

describe('hr rules', () => {
  it('counts only school days in a leave', () => {
    // Fri 18 Dec – Tue 22 Dec 2026: Fri, Sat, Mon, Tue (Sunday skipped)
    expect(schoolDates('2026-12-18', '2026-12-22', MON_SAT)).toEqual(['2026-12-18', '2026-12-19', '2026-12-21', '2026-12-22']);
    expect(leaveDays('2026-12-18', '2026-12-22', false, MON_SAT)).toBe(4);
    expect(leaveDays('2026-12-21', '2026-12-21', true, MON_SAT)).toBe(0.5);
    expect(leaveDays('2026-12-20', '2026-12-20', false, MON_SAT)).toBe(0);
  });

  it('works out balances from approved leave, pending apart', () => {
    const b = balances({ cl: 10, sl: 8, pl: 12 }, [
      { type: 'CL', days: 2, status: 'Approved' },
      { type: 'CL', days: 0.5, status: 'Approved' },
      { type: 'CL', days: 1, status: 'Pending' },
      { type: 'SL', days: 3, status: 'Rejected' },
      { type: 'LWP', days: 5, status: 'Approved' },
    ]);
    expect(b.find((x) => x.type === 'CL')).toEqual({ type: 'CL', allowed: 10, used: 2.5, pending: 1, left: 7.5 });
    expect(b.find((x) => x.type === 'SL')?.left).toBe(8);
  });

  it('finds overlapping ranges', () => {
    expect(overlaps({ fromDate: '2026-12-01', toDate: '2026-12-03' }, { fromDate: '2026-12-03', toDate: '2026-12-05' })).toBe(true);
    expect(overlaps({ fromDate: '2026-12-01', toDate: '2026-12-02' }, { fromDate: '2026-12-03', toDate: '2026-12-05' })).toBe(false);
  });

  it('counts unpaid days: absent, half days and LWP, never a leave day twice', () => {
    const marks = [
      { date: '2026-12-01', status: 'A' as const },
      { date: '2026-12-02', status: 'H' as const },
      { date: '2026-12-03', status: 'P' as const },
      { date: '2026-12-08', status: 'A' as const }, // on CL that day: not unpaid
      { date: '2026-11-30', status: 'A' as const }, // another month
    ];
    const leaves = [
      { type: 'CL' as const, fromDate: '2026-12-08', toDate: '2026-12-08', halfDay: null },
      { type: 'LWP' as const, fromDate: '2026-12-12', toDate: '2026-12-14', halfDay: null }, // Sat, Sun, Mon → 2 school days
      { type: 'LWP' as const, fromDate: '2026-12-31', toDate: '2027-01-02', halfDay: null }, // only 31 Dec in this month
    ];
    expect(unpaidDays('2026-12', marks, leaves, MON_SAT)).toBe(1 + 0.5 + 2 + 1);
  });
});
