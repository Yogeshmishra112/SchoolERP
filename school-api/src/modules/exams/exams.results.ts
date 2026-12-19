/**
 * Result rules, kept free of the database so they can be tested on their own.
 *
 * - A paper is passed when theory + practical reaches its pass marks (or the session's pass % of its maximum).
 * - Absent counts as 0 and fails the paper; a paper with no marks yet makes the result Pending.
 * - Failing in 1..compartmentMax papers gives Compartment, more gives Fail.
 * - The final result weighs each counted exam by its weight, overall and subject by subject; it stays Pending
 *   until the weights of the class's exams add up to 100%.
 */
import type { GradeBand } from './entities/exams.entities.js';

export type ResultStatus = 'Pass' | 'Compartment' | 'Fail' | 'Pending';

export interface Rules {
  passPercent: number;
  compartmentMax: number;
  grades: GradeBand[];
}

export interface Paper {
  subjectId: string;
  maxTheory: number;
  maxPractical: number;
  passMarks: number | null;
}

export interface MarkIn {
  theory: number | null;
  practical: number | null;
  absent: boolean;
}

export interface PaperResult {
  subjectId: string;
  max: number;
  passMarks: number;
  theory: number | null;
  practical: number | null;
  obtained: number | null;
  absent: boolean;
  pending: boolean;
  percent: number | null;
  grade: string | null;
  passed: boolean | null;
}

export interface ExamOutcome {
  papers: PaperResult[];
  obtained: number;
  max: number;
  percent: number | null;
  grade: string | null;
  failedSubjects: string[];
  result: ResultStatus;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const DEFAULT_GRADES: GradeBand[] = [
  { min: 91, grade: 'A1', remark: 'Outstanding' },
  { min: 81, grade: 'A2', remark: 'Excellent' },
  { min: 71, grade: 'B1', remark: 'Very good' },
  { min: 61, grade: 'B2', remark: 'Good' },
  { min: 51, grade: 'C1', remark: 'Above average' },
  { min: 41, grade: 'C2', remark: 'Average' },
  { min: 33, grade: 'D', remark: 'Pass' },
  { min: 0, grade: 'E', remark: 'Needs improvement' },
];

export function gradeFor(percent: number | null, bands: GradeBand[]): string | null {
  if (percent == null || !bands.length) return null;
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  return sorted.find((b) => percent >= b.min)?.grade ?? sorted.at(-1)!.grade;
}

export function passMarksOf(p: Paper, passPercent: number) {
  return p.passMarks ?? round2(((p.maxTheory + p.maxPractical) * passPercent) / 100);
}

export function paperResult(p: Paper, m: MarkIn | undefined, rules: Rules): PaperResult {
  const max = round2(p.maxTheory + p.maxPractical);
  const passMarks = passMarksOf(p, rules.passPercent);
  const base = { subjectId: p.subjectId, max, passMarks, theory: m?.theory ?? null, practical: m?.practical ?? null, absent: !!m?.absent };
  if (m?.absent) return { ...base, obtained: 0, pending: false, percent: 0, grade: gradeFor(0, rules.grades), passed: false };
  const needsTheory = p.maxTheory > 0;
  const needsPractical = p.maxPractical > 0;
  if (!m || (needsTheory && m.theory == null) || (needsPractical && m.practical == null)) {
    return { ...base, obtained: null, pending: true, percent: null, grade: null, passed: null };
  }
  const obtained = round2((m.theory ?? 0) + (m.practical ?? 0));
  const percent = max ? round2((obtained / max) * 100) : 0;
  return { ...base, obtained, pending: false, percent, grade: gradeFor(percent, rules.grades), passed: obtained >= passMarks };
}

export function statusFor(failed: number, pending: boolean, compartmentMax: number): ResultStatus {
  if (pending) return 'Pending';
  if (!failed) return 'Pass';
  return failed <= compartmentMax ? 'Compartment' : 'Fail';
}

export function examOutcome(papers: Paper[], marks: Map<string, MarkIn>, rules: Rules): ExamOutcome {
  const results = papers.map((p) => paperResult(p, marks.get(p.subjectId), rules));
  const obtained = round2(results.reduce((a, r) => a + (r.obtained ?? 0), 0));
  const max = round2(results.reduce((a, r) => a + r.max, 0));
  const pending = results.some((r) => r.pending);
  const percent = pending || !max ? null : round2((obtained / max) * 100);
  const failedSubjects = results.filter((r) => r.passed === false).map((r) => r.subjectId);
  return { papers: results, obtained, max, percent, grade: gradeFor(percent, rules.grades), failedSubjects, result: statusFor(failedSubjects.length, pending, rules.compartmentMax) };
}

/** Standard competition ranking (1, 2, 2, 4) on percentage; Pending rows get no rank. */
export function ranks<K>(rows: Array<{ key: K; percent: number | null }>): Map<K, number> {
  const scored = rows.filter((r) => r.percent != null).sort((a, b) => b.percent! - a.percent!);
  const out = new Map<K, number>();
  scored.forEach((r, i) => out.set(r.key, i > 0 && scored[i - 1]!.percent === r.percent ? out.get(scored[i - 1]!.key)! : i + 1));
  return out;
}

export interface WeightedExam {
  weight: number;
  /** The exam is not final yet (not locked) or this student has marks missing. */
  pending: boolean;
  outcome: ExamOutcome;
}

export interface FinalOutcome {
  percent: number | null;
  grade: string | null;
  subjects: Array<{ subjectId: string; percent: number | null; passed: boolean | null }>;
  failedSubjects: string[];
  result: ResultStatus | 'NotSet';
}

/** Weighted result over the exams that count (weight > 0). */
export function finalOutcome(exams: WeightedExam[], rules: Rules): FinalOutcome {
  const counted = exams.filter((e) => e.weight > 0);
  if (!counted.length) return { percent: null, grade: null, subjects: [], failedSubjects: [], result: 'NotSet' };
  // Until the weights reach 100% (say Half Yearly 30 is done but Annual 70 is not set up yet) the result is not final.
  const totalWeight = counted.reduce((a, e) => a + e.weight, 0);
  const pending = Math.abs(totalWeight - 100) > 0.01 || counted.some((e) => e.pending || e.outcome.result === 'Pending');
  const subjectIds = [...new Set(counted.flatMap((e) => e.outcome.papers.map((p) => p.subjectId)))];
  const subjects = subjectIds.map((subjectId) => {
    let w = 0;
    let sum = 0;
    for (const e of counted) {
      const p = e.outcome.papers.find((x) => x.subjectId === subjectId);
      if (!p || p.percent == null) continue;
      w += e.weight;
      sum += e.weight * p.percent;
    }
    const percent = pending || !w ? null : round2(sum / w);
    return { subjectId, percent, passed: percent == null ? null : percent >= rules.passPercent };
  });
  const percent = pending ? null : round2(counted.reduce((a, e) => a + e.weight * (e.outcome.percent ?? 0), 0) / totalWeight);
  const failedSubjects = subjects.filter((s) => s.passed === false).map((s) => s.subjectId);
  return { percent, grade: gradeFor(percent, rules.grades), subjects, failedSubjects, result: statusFor(failedSubjects.length, pending, rules.compartmentMax) };
}
