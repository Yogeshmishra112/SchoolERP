import { describe, expect, it } from 'vitest';
import { DEFAULT_GRADES, examOutcome, finalOutcome, gradeFor, paperResult, ranks, type MarkIn, type Paper, type Rules } from './exams.results.js';

const rules: Rules = { passPercent: 33, compartmentMax: 2, grades: DEFAULT_GRADES };
const p = (subjectId: string, maxTheory = 80, maxPractical = 20, passMarks: number | null = null): Paper => ({ subjectId, maxTheory, maxPractical, passMarks });
const m = (theory: number | null, practical: number | null = null, absent = false): MarkIn => ({ theory, practical, absent });

describe('grades', () => {
  it('picks the band whose minimum is reached', () => {
    expect(gradeFor(91, DEFAULT_GRADES)).toBe('A1');
    expect(gradeFor(90.99, DEFAULT_GRADES)).toBe('A2');
    expect(gradeFor(33, DEFAULT_GRADES)).toBe('D');
    expect(gradeFor(12, DEFAULT_GRADES)).toBe('E');
    expect(gradeFor(null, DEFAULT_GRADES)).toBeNull();
  });
});

describe('paper', () => {
  it('passes at 33% of theory + practical', () => {
    expect(paperResult(p('x'), m(20, 13), rules)).toMatchObject({ obtained: 33, passed: true, percent: 33 });
    expect(paperResult(p('x'), m(20, 12.5), rules)).toMatchObject({ obtained: 32.5, passed: false });
  });
  it('uses the paper’s own pass marks when set', () => {
    expect(paperResult(p('x', 100, 0, 40), m(39), rules).passed).toBe(false);
  });
  it('absent is 0 and failed; missing marks are pending', () => {
    expect(paperResult(p('x'), m(null, null, true), rules)).toMatchObject({ obtained: 0, absent: true, passed: false, pending: false });
    expect(paperResult(p('x'), m(50), rules)).toMatchObject({ pending: true, passed: null });
    expect(paperResult(p('x'), undefined, rules).pending).toBe(true);
  });
});

describe('exam', () => {
  const papers = [p('a', 100, 0), p('b', 100, 0), p('c', 100, 0), p('d', 100, 0)];
  const marks = (...v: number[]) => new Map(v.map((x, i) => [String.fromCharCode(97 + i), m(x)]));
  it('passes, compartments and fails by failed papers', () => {
    expect(examOutcome(papers, marks(90, 80, 70, 60), rules)).toMatchObject({ obtained: 300, max: 400, percent: 75, grade: 'B1', result: 'Pass' });
    expect(examOutcome(papers, marks(90, 20, 20, 60), rules).result).toBe('Compartment');
    expect(examOutcome(papers, marks(10, 20, 20, 60), rules)).toMatchObject({ result: 'Fail', failedSubjects: ['a', 'b', 'c'] });
  });
  it('is pending while any mark is missing', () => {
    expect(examOutcome(papers, marks(90, 80, 70), rules)).toMatchObject({ result: 'Pending', percent: null });
  });
  it('ranks ties together and skips pending', () => {
    const r = ranks([
      { key: 'x', percent: 80 },
      { key: 'y', percent: 90 },
      { key: 'z', percent: 80 },
      { key: 'w', percent: 70 },
      { key: 'v', percent: null },
    ]);
    expect([r.get('y'), r.get('x'), r.get('z'), r.get('w'), r.get('v')]).toEqual([1, 2, 2, 4, undefined]);
  });
});

describe('final result', () => {
  const papers = [p('a', 100, 0), p('b', 100, 0)];
  const exam = (a: number, b: number) => examOutcome(papers, new Map([['a', m(a)], ['b', m(b)]]), rules);
  it('weighs exams overall and per subject', () => {
    // half yearly 30%, annual 70%: subject b = 0.3*20 + 0.7*40 = 34 → passes overall
    const f = finalOutcome([{ weight: 30, pending: false, outcome: exam(60, 20) }, { weight: 70, pending: false, outcome: exam(80, 40) }], rules);
    expect(f.percent).toBe(0.3 * 40 + 0.7 * 60);
    expect(f.subjects.find((s) => s.subjectId === 'b')).toMatchObject({ percent: 34, passed: true });
    expect(f.result).toBe('Pass');
  });
  it('ignores exams with no weight and reports NotSet without any', () => {
    expect(finalOutcome([{ weight: 0, pending: false, outcome: exam(10, 10) }], rules).result).toBe('NotSet');
  });
  it('is pending until the weights add up to 100%', () => {
    expect(finalOutcome([{ weight: 30, pending: false, outcome: exam(90, 90) }], rules).result).toBe('Pending');
  });
  it('is pending while a counted exam is not final', () => {
    expect(finalOutcome([{ weight: 100, pending: true, outcome: exam(90, 90) }], rules).result).toBe('Pending');
  });
});
