import { describe, expect, it } from 'vitest';
import { bellProblems, clashes, heldIn, paperDates, pickInvigilators, rankSubstitutes, suggestWeek, weekday } from './timetable.rules.js';

const p = (name: string, s: string, e: string) => ({ name, isBreak: false, summerStart: s, summerEnd: e, winterStart: s, winterEnd: e });

describe('bell schedule', () => {
  it('accepts periods in order', () => {
    expect(bellProblems([p('1', '08:00', '08:40'), p('2', '08:40', '09:20')])).toEqual([]);
  });
  it('refuses overlaps and backwards times', () => {
    expect(bellProblems([p('1', '08:00', '08:40'), p('2', '08:30', '09:20')]).length).toBeGreaterThan(0);
    expect(bellProblems([p('1', '09:00', '08:40')]).length).toBeGreaterThan(0);
  });
  it('lets winter run fewer periods: a period off in winter needs no winter times', () => {
    const summerOnly = { ...p('7', '09:20', '10:00'), inWinter: false, winterStart: '', winterEnd: '' };
    expect(bellProblems([p('1', '08:00', '08:40'), p('2', '08:40', '09:20'), summerOnly])).toEqual([]);
    expect(heldIn(summerOnly, 'Summer')).toBe(true);
    expect(heldIn(summerOnly, 'Winter')).toBe(false);
  });
  it('treats old periods without flags as held in both timings', () => {
    expect(heldIn(p('1', '08:00', '08:40'), 'Winter')).toBe(true);
  });
  it('asks for the times of a period that is held', () => {
    expect(bellProblems([p('1', '08:00', '08:40'), { ...p('2', '08:40', '09:20'), winterStart: '' }])[0]).toMatch(/winter start and end/);
  });
  it('needs at least one teaching period in each timing', () => {
    expect(bellProblems([{ ...p('1', '08:00', '08:40'), inWinter: false }])[0]).toMatch(/Winter timing needs/);
  });
});

describe('clashes', () => {
  const elsewhere = [{ day: 1, period: 2, staffId: 't1', roomId: 'lab', where: '7th-ALL B' }];
  it('finds a double-booked teacher and a busy room', () => {
    const c = clashes([{ day: 1, period: 2, staffId: 't1', roomId: 'lab' }], elsewhere);
    expect(c.map((x) => x.kind).sort()).toEqual(['room', 'teacher']);
    expect(c[0]!.where).toBe('7th-ALL B');
  });
  it('is fine at another period or with another teacher', () => {
    expect(clashes([{ day: 1, period: 3, staffId: 't1', roomId: 'lab' }], elsewhere)).toEqual([]);
    expect(clashes([{ day: 1, period: 2, staffId: 't2', roomId: null }], elsewhere)).toEqual([]);
  });
});

describe('paperDates', () => {
  it('skips Sundays and holidays, one paper a day', () => {
    // 2027-03-01 is a Monday
    expect(weekday('2027-03-01')).toBe(1);
    const d = paperDates(4, { from: '2027-03-05', gapDays: 0, offDays: [7], holidays: ['2027-03-08'] });
    expect(d).toEqual(['2027-03-05', '2027-03-06', '2027-03-09', '2027-03-10']);
  });
  it('leaves gap days between papers, not counting Sundays', () => {
    const d = paperDates(3, { from: '2027-03-05', gapDays: 1, offDays: [7], holidays: [] });
    // Fri paper, Sat gap, Sun off, Mon paper, Tue gap, Wed paper
    expect(d).toEqual(['2027-03-05', '2027-03-08', '2027-03-10']);
  });
});

describe('substitutes and invigilators', () => {
  it('ranks a teacher who knows the class first, then the lightest day', () => {
    const r = rankSubstitutes([
      { staffId: 'a', name: 'A', load: 2, knowsClass: false },
      { staffId: 'b', name: 'B', load: 5, knowsClass: true },
      { staffId: 'c', name: 'C', load: 1, knowsClass: false },
    ]);
    expect(r.map((x) => x.staffId)).toEqual(['b', 'c', 'a']);
  });
  it('spreads duties and skips teachers of the day’s papers', () => {
    const pool = ['a', 'b', 'c'].map((id) => ({ staffId: id, name: id }));
    const so = new Map([['a', 3]]);
    const r = pickInvigilators(['r1', 'r2'], 1, pool, so, new Set(['b']));
    expect(r.picks).toEqual([
      { roomId: 'r1', staffId: 'c' },
      { roomId: 'r2', staffId: 'a' },
    ]);
    // only c is free: r1 gets one of its two, r2 none
    expect(pickInvigilators(['r1', 'r2'], 2, pool, new Map(), new Set(['a', 'b'])).short).toEqual(['r1', 'r2']);
  });
});

describe('suggestWeek', () => {
  const days = [1, 2, 3, 4, 5, 6];
  const periods = [1, 2, 3, 4, 5, 6];

  it('places every allocated period and spreads a subject over the days', () => {
    const r = suggestWeek({ days, periods, filled: [], busy: new Set(), needs: [{ subjectId: 'math', staffId: 't1', count: 6 }, { subjectId: 'eng', staffId: 't2', count: 5 }] });
    expect(r.short).toEqual([]);
    expect(r.placed).toHaveLength(11);
    for (const d of days) expect(r.placed.filter((c) => c.subjectId === 'math' && c.day === d)).toHaveLength(1);
  });

  it('varies the period of a subject from day to day', () => {
    const r = suggestWeek({ days: [1, 2, 3], periods: [1, 2, 3], filled: [], busy: new Set(), needs: [{ subjectId: 'math', staffId: 't1', count: 3 }] });
    expect(new Set(r.placed.map((c) => c.period)).size).toBe(3);
  });

  it('never puts a subject in two periods in a row', () => {
    const r = suggestWeek({ days: [1], periods, filled: [], busy: new Set(), needs: [{ subjectId: 'math', staffId: 't1', count: 3 }] });
    const ps = r.placed.map((c) => c.period).sort();
    expect(ps).toHaveLength(3);
    for (let k = 1; k < ps.length; k++) expect(ps[k]! - ps[k - 1]!).toBeGreaterThan(1);
  });

  it('keeps filled cells and skips periods where the teacher is elsewhere', () => {
    const busy = new Set(periods.flatMap((p) => (p === 1 ? [] : [`t1|1|${p}`])));
    const r = suggestWeek({ days: [1], periods, filled: [{ day: 1, period: 1, subjectId: 'eng' }], busy, needs: [{ subjectId: 'math', staffId: 't1', count: 2 }] });
    expect(r.placed).toEqual([]);
    expect(r.short).toEqual([{ subjectId: 'math', staffId: 't1', count: 2 }]);
  });

  it('reports what does not fit', () => {
    const r = suggestWeek({ days: [1], periods: [1, 2], filled: [], busy: new Set(), needs: [{ subjectId: 'math', staffId: 't1', count: 1 }, { subjectId: 'eng', staffId: 't2', count: 3 }] });
    expect(r.placed).toHaveLength(2);
    expect(r.short).toEqual([{ subjectId: 'eng', staffId: 't2', count: 2 }]);
  });
});
