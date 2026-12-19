import type { BellPeriod } from './entities/timetable.entities.js';

export const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

/** 1 = Monday … 7 = Sunday, for an ISO date. */
export function weekday(iso: string): number {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Problems with a bell schedule: each timing's periods must run in order without overlapping. */
/** Whether a period is held in a timing (old schedules have no flags: held in both). */
export function heldIn(p: BellPeriod, timing: 'Summer' | 'Winter'): boolean {
  return (timing === 'Summer' ? p.inSummer : p.inWinter) !== false;
}

export function bellProblems(periods: BellPeriod[]): string[] {
  const out: string[] = [];
  for (const timing of ['summer', 'winter'] as const) {
    const label = timing === 'summer' ? 'Summer' : 'Winter';
    const held = periods.filter((p) => heldIn(p, label));
    if (!held.some((p) => !p.isBreak)) out.push(`${label} timing needs at least one teaching period`);
    let prevEnd = '';
    let prevName = '';
    for (const p of held) {
      const start = p[`${timing}Start`];
      const end = p[`${timing}End`];
      if (!start || !end) {
        out.push(`${p.name}: set its ${timing} start and end, or untick ${label} for it`);
        continue;
      }
      if (start >= end) out.push(`${p.name}: ${timing} end ${end} must be after start ${start}`);
      if (prevEnd && start < prevEnd) out.push(`${p.name} starts at ${start} in ${timing}, before ${prevName} ends (${prevEnd})`);
      prevEnd = end;
      prevName = p.name;
    }
  }
  return out;
}

export interface Busy {
  day: number;
  period: number;
  staffId: string | null;
  roomId: string | null;
  /** Where it is: "7th-ALL B". */
  where: string;
}

export interface Clash {
  day: number;
  period: number;
  kind: 'teacher' | 'room';
  id: string;
  where: string;
}

/** Cells of the grid being saved whose teacher or room is already used elsewhere at that day and period. */
export function clashes(cells: Array<Omit<Busy, 'where'>>, elsewhere: Busy[]): Clash[] {
  const key = (d: number, p: number, id: string) => `${d}|${p}|${id}`;
  const teachers = new Map<string, string>();
  const rooms = new Map<string, string>();
  for (const b of elsewhere) {
    if (b.staffId) teachers.set(key(b.day, b.period, b.staffId), b.where);
    if (b.roomId) rooms.set(key(b.day, b.period, b.roomId), b.where);
  }
  const out: Clash[] = [];
  for (const c of cells) {
    const t = c.staffId && teachers.get(key(c.day, c.period, c.staffId));
    if (t) out.push({ day: c.day, period: c.period, kind: 'teacher', id: c.staffId!, where: t });
    const r = c.roomId && rooms.get(key(c.day, c.period, c.roomId));
    if (r) out.push({ day: c.day, period: c.period, kind: 'room', id: c.roomId!, where: r });
  }
  return out;
}

export interface DateSheetOptions {
  from: string;
  /** Last allowed date (inclusive), when the papers must fit. */
  to?: string | null;
  /** Free days between two papers (study leave), counted in exam days. */
  gapDays: number;
  /** Weekdays with no paper: 7 = Sunday. */
  offDays: number[];
  holidays: string[];
}

/** Dates for `count` papers, one a day, skipping off days and holidays, with `gapDays` exam days left free between papers. */
export function paperDates(count: number, o: DateSheetOptions): string[] {
  const holidays = new Set(o.holidays);
  const open = (d: string) => !o.offDays.includes(weekday(d)) && !holidays.has(d);
  const out: string[] = [];
  let d = o.from;
  let guard = 0;
  while (out.length < count && guard++ < 1000) {
    while (!open(d)) d = addDays(d, 1);
    out.push(d);
    // skip this paper's day, then `gapDays` open days
    d = addDays(d, 1);
    for (let g = 0; g < o.gapDays; g++) {
      while (!open(d)) d = addDays(d, 1);
      d = addDays(d, 1);
    }
  }
  return out;
}

export interface Candidate {
  staffId: string;
  name: string;
  /** Periods already taken that day (own timetable plus substitutions). */
  load: number;
  /** Teaches this section anyway (a known face for the class). */
  knowsClass: boolean;
}

/** Free teachers best first: one who already teaches the class, then the lightest day, then by name. */
export function rankSubstitutes(c: Candidate[]): Candidate[] {
  return [...c].sort((a, b) => Number(b.knowsClass) - Number(a.knowsClass) || a.load - b.load || a.name.localeCompare(b.name));
}

/**
 * Invigilators for one sitting: `perRoom` per room from `pool`, fewest duties so far first, never one
 * who teaches a paper written that day. Returns the picks per room and the rooms left short.
 */
export function pickInvigilators(
  roomIds: string[],
  perRoom: number,
  pool: Array<{ staffId: string; name: string }>,
  dutiesSoFar: Map<string, number>,
  excluded: Set<string>,
): { picks: Array<{ roomId: string; staffId: string }>; short: string[] } {
  const ranked = pool
    .filter((p) => !excluded.has(p.staffId))
    .sort((a, b) => (dutiesSoFar.get(a.staffId) ?? 0) - (dutiesSoFar.get(b.staffId) ?? 0) || a.name.localeCompare(b.name));
  const picks: Array<{ roomId: string; staffId: string }> = [];
  const short: string[] = [];
  let i = 0;
  for (const roomId of roomIds) {
    for (let k = 0; k < perRoom; k++) {
      const p = ranked[i++];
      if (!p) {
        short.push(roomId);
        break;
      }
      picks.push({ roomId, staffId: p.staffId });
      dutiesSoFar.set(p.staffId, (dutiesSoFar.get(p.staffId) ?? 0) + 1);
    }
  }
  return { picks, short };
}

// ---- timetable suggestion -------------------------------------------------------------------------

/** Compares score lists left to right (the first difference decides). */
function lessThan(a: number[], b: number[]): boolean {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k]! < b[k]!;
  return false;
}

export interface SuggestNeed {
  subjectId: string;
  staffId: string;
  /** Periods still to place this week. */
  count: number;
}

export interface SuggestInput {
  days: number[];
  /** Teaching periods held in the timing shown, in day order. */
  periods: number[];
  /** Cells the section already has (kept as they are). */
  filled: Array<{ day: number; period: number; subjectId: string }>;
  needs: SuggestNeed[];
  /** `${staffId}|${day}|${period}` for teachers already teaching another section then. */
  busy: Set<string>;
}

/**
 * Fills a section's empty cells from its subject allocation. One period at a time, the subject with the
 * most left goes into the free cell where it is least on that day, never next to itself, never when its
 * teacher is elsewhere; ties go to the emptiest day, then a period it is not already in on other days, then the
 * earliest period. Deterministic.
 */
export function suggestWeek(i: SuggestInput): { placed: Array<{ day: number; period: number; subjectId: string; staffId: string }>; short: Array<{ subjectId: string; staffId: string; count: number }> } {
  const at = new Map(i.filled.map((c) => [`${c.day}|${c.period}`, c.subjectId]));
  const left = new Map(i.needs.map((n) => [n.subjectId, n.count]));
  const placed: Array<{ day: number; period: number; subjectId: string; staffId: string }> = [];
  const stuck = new Set<string>();
  const order = i.periods;
  const onDay = (subjectId: string, day: number) => order.filter((p) => at.get(`${day}|${p}`) === subjectId).length;
  const dayLoad = (day: number) => order.filter((p) => at.has(`${day}|${p}`)).length;
  const inPeriod = (subjectId: string, period: number) => i.days.filter((d) => at.get(`${d}|${period}`) === subjectId).length;
  const nextTo = (subjectId: string, day: number, idx: number) => at.get(`${day}|${order[idx - 1]}`) === subjectId || at.get(`${day}|${order[idx + 1]}`) === subjectId;

  for (;;) {
    const need = i.needs.filter((n) => !stuck.has(n.subjectId) && (left.get(n.subjectId) ?? 0) > 0).sort((a, b) => left.get(b.subjectId)! - left.get(a.subjectId)!)[0];
    if (!need) break;
    let best: { day: number; period: number; score: number[] } | null = null;
    for (const day of i.days)
      order.forEach((period, idx) => {
        if (at.has(`${day}|${period}`) || i.busy.has(`${need.staffId}|${day}|${period}`) || nextTo(need.subjectId, day, idx)) return;
        const score = [onDay(need.subjectId, day), dayLoad(day), inPeriod(need.subjectId, period), idx];
        if (!best || lessThan(score, best.score)) best = { day, period, score };
      });
    if (!best) {
      stuck.add(need.subjectId);
      continue;
    }
    const b: { day: number; period: number } = best;
    at.set(`${b.day}|${b.period}`, need.subjectId);
    placed.push({ day: b.day, period: b.period, subjectId: need.subjectId, staffId: need.staffId });
    left.set(need.subjectId, left.get(need.subjectId)! - 1);
  }
  return { placed, short: i.needs.filter((n) => (left.get(n.subjectId) ?? 0) > 0).map((n) => ({ ...n, count: left.get(n.subjectId)! })) };
}
