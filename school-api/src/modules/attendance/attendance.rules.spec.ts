import { describe, expect, it } from 'vitest';
import { checkRegisterDate, checkRoster, localToday, percent, tally } from './attendance.rules.js';

const session = { startDate: '2026-04-01', endDate: '2027-03-31' };

describe('attendance rules', () => {
  it('tallies marks', () => {
    expect(tally(['P', 'P', 'A', 'L', 'H'])).toEqual({ total: 5, present: 2, absent: 1, leave: 1, halfDay: 1 });
  });

  it('counts half days as half and leave as not present', () => {
    expect(percent({ total: 4, present: 2, halfDay: 1 })).toBe(62.5);
    expect(percent({ total: 0, present: 0, halfDay: 0 })).toBeNull();
  });

  it('refuses future dates and dates outside the session', () => {
    expect(checkRegisterDate('2026-12-16', '2026-12-15', session, true).ok).toBe(false);
    expect(checkRegisterDate('2026-03-31', '2026-12-15', session, true).ok).toBe(false);
  });

  it('lets teachers write only today and managers backfill', () => {
    expect(checkRegisterDate('2026-12-15', '2026-12-15', session, false).ok).toBe(true);
    expect(checkRegisterDate('2026-12-14', '2026-12-15', session, false).ok).toBe(false);
    expect(checkRegisterDate('2026-12-14', '2026-12-15', session, true).ok).toBe(true);
  });

  it('requires the whole class exactly once', () => {
    const roster = new Set(['a', 'b', 'c']);
    expect(checkRoster(roster, ['a', 'b', 'c']).ok).toBe(true);
    expect(checkRoster(roster, ['a', 'b'])).toEqual({ ok: false, reason: 'Mark all students before submitting (1 left)' });
    expect(checkRoster(roster, ['a', 'a', 'b']).ok).toBe(false);
    expect(checkRoster(roster, ['a', 'b', 'x']).ok).toBe(false);
  });

  it('uses the school time zone for today', () => {
    expect(localToday('Asia/Kolkata', new Date('2026-12-15T20:00:00Z'))).toBe('2026-12-16');
  });
});
