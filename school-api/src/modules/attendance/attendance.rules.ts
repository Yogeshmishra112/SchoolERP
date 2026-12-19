import type { Mark } from './entities/attendance-mark.entity.js';

/** Pure attendance arithmetic, shared by the service, the seed and the tests. */

export interface Tally {
  total: number;
  present: number;
  absent: number;
  leave: number;
  halfDay: number;
}

export const emptyTally = (): Tally => ({ total: 0, present: 0, absent: 0, leave: 0, halfDay: 0 });

const FIELD: Record<Mark, keyof Omit<Tally, 'total'>> = { P: 'present', A: 'absent', L: 'leave', H: 'halfDay' };

export function tally(marks: Iterable<Mark>): Tally {
  const t = emptyTally();
  for (const m of marks) {
    t.total++;
    t[FIELD[m]]++;
  }
  return t;
}

export function addTally(a: Tally, b: Tally): Tally {
  return { total: a.total + b.total, present: a.present + b.present, absent: a.absent + b.absent, leave: a.leave + b.leave, halfDay: a.halfDay + b.halfDay };
}

/** Attendance % = (present + half of half-days) / days marked, one decimal. Leave counts as not present. */
export function percent(t: Pick<Tally, 'total' | 'present' | 'halfDay'>): number | null {
  if (!t.total) return null;
  return Math.round(((t.present + t.halfDay / 2) / t.total) * 1000) / 10;
}

/** Today's date in the school's time zone (the server may run in UTC). */
export function localToday(timeZone = 'Asia/Kolkata', now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export type DateCheck = { ok: true } | { ok: false; reason: string };

/**
 * Which dates a user may write a register for: never the future, always inside the session,
 * and only today unless they manage attendance (admin and principal backfill and correct).
 */
export function checkRegisterDate(date: string, today: string, session: { startDate: string; endDate: string }, canManage: boolean): DateCheck {
  if (date > today) return { ok: false, reason: 'Attendance cannot be marked for a future date' };
  if (date < session.startDate || date > session.endDate) return { ok: false, reason: 'The date is outside the academic session' };
  if (!canManage && date !== today) return { ok: false, reason: 'Teachers can mark or correct only today’s attendance' };
  return { ok: true };
}

/** Checks a submitted register against the class list: every enrolled student once, nobody else. */
export function checkRoster(enrolled: ReadonlySet<string>, submitted: readonly string[]): DateCheck {
  const seen = new Set<string>();
  for (const id of submitted) {
    if (seen.has(id)) return { ok: false, reason: 'A student appears twice in the register' };
    if (!enrolled.has(id)) return { ok: false, reason: 'The register has a student who is not in this class and section' };
    seen.add(id);
  }
  const missing = enrolled.size - seen.size;
  if (missing > 0) return { ok: false, reason: `Mark all students before submitting (${missing} left)` };
  return { ok: true };
}
