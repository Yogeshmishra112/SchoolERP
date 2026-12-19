/**
 * Demo exams for showing report cards: `npm run seed:exams` (refuses in production).
 *
 * For every class of every demo school's active session it adds the usual Indian school pattern, each exam with one paper
 * per subject the class studies (Masters › Subjects):
 *   Unit Test 1   (July,       10% of the final result)  Published
 *   Half Yearly   (Sept–Oct,   30%)                      Published, with class-teacher remarks
 *   Unit Test 2   (November,   10%)                      Locked: marks final, report cards print
 *   Annual        (March,      50%)                      Draft: papers planned, not held yet, so the final result shows Pending
 * Every enrolled student gets marks: an ability of their own, a strength per subject and a little exam-to-exam noise, so a
 * student's report card reads consistently; about 1 paper in 60 is absent and a few weak students fail a subject.
 *
 * A session that has already ended (2025-2026 in the demo) gets the same four exams, all Published with marks, so a
 * finished year's report card with its final result can be shown too.
 *
 * Safe to run again: an exam that already exists for a class (same name) is left exactly as it is.
 */
import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { In, IsNull, LessThan } from 'typeorm';
import { isProd } from '../../../config/env.js';
import { newId } from '../../../common/utils/id.js';
import { User } from '../../../modules/auth/entities/user.entity.js';
import { Exam, ExamMark, ExamRemark, ExamSettings, ExamSubject, type ExamKind, type ExamStatus } from '../../../modules/exams/entities/exams.entities.js';
import { DEFAULT_GRADES } from '../../../modules/exams/exams.results.js';
import { AcademicSession } from '../../../modules/sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../../../modules/setup/entities/school-class.entity.js';
import { Subject } from '../../../modules/setup/entities/subject.entity.js';
import dataSource from '../data-source.js';

// A demo server opts in with SEED_DEMO=true (deploy/setup.sh --demo); a real school's server never gets demo exams.
if (isProd && process.env.SEED_DEMO !== 'true') throw new Error('Refusing to add demo exams in production');

/** Deterministic 0..1 from text, so a rerun or another machine gives the same marks. */
const rand = (...parts: string[]) => createHash('sha256').update(parts.join('|')).digest().readUInt32BE(0) / 0xffffffff;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const ORDER = ['English', 'Hindi', 'Mathematics', 'Science', 'Physics', 'Chemistry', 'Biology', 'Social Science', 'EVS', 'Sanskrit', 'Computer', 'Physical Education', 'Drawing', 'Rhymes'];
const PRE_PRIMARY = ['Nursery', 'LKG', 'UKG'];
const PRACTICAL_SENIOR = ['Physics', 'Chemistry', 'Biology', 'Computer', 'Physical Education'];

interface Plan {
  name: string;
  kind: ExamKind;
  start: (year: number) => string;
  end: (year: number) => string;
  weight: number;
  status: ExamStatus;
  marked: boolean;
}
const PLANS: Plan[] = [
  { name: 'Unit Test 1', kind: 'Unit Test', start: (y) => `${y}-07-13`, end: (y) => `${y}-07-21`, weight: 10, status: 'Published', marked: true },
  { name: 'Half Yearly', kind: 'Half Yearly', start: (y) => `${y}-09-21`, end: (y) => `${y}-10-06`, weight: 30, status: 'Published', marked: true },
  { name: 'Unit Test 2', kind: 'Unit Test', start: (y) => `${y}-11-16`, end: (y) => `${y}-11-24`, weight: 10, status: 'Locked', marked: true },
  { name: 'Annual', kind: 'Annual', start: (y) => `${y + 1}-03-01`, end: (y) => `${y + 1}-03-18`, weight: 50, status: 'Draft', marked: false },
];

/** Maximum marks of one paper: unit tests 25 (pre-primary 20); half yearly and annual 100 (pre-primary 50), with practicals in senior science. */
function scheme(plan: Plan, className: string, subject: string): { theory: number; practical: number } {
  const pre = PRE_PRIMARY.includes(className);
  if (plan.kind === 'Unit Test') return { theory: pre ? 20 : 25, practical: 0 };
  if (pre) return { theory: 50, practical: 0 };
  const grade = Number.parseInt(className, 10);
  if (grade >= 11 && PRACTICAL_SENIOR.includes(subject)) return { theory: 70, practical: 30 };
  if (grade >= 9 && (subject === 'Science' || subject === 'Computer')) return { theory: 80, practical: 20 };
  if (subject === 'Drawing' || subject === 'Computer' || subject === 'Physical Education') return { theory: 50, practical: 0 };
  return { theory: 100, practical: 0 };
}

/** Paper dates: one subject a day from the exam's start, skipping Sundays. */
function paperDates(start: string, count: number): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  while (out.length < count) {
    if (d.getUTCDay() !== 0) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function remarkFor(percent: number, first: string) {
  if (percent >= 90) return `Outstanding work, ${first}. Keep it up!`;
  if (percent >= 75) return `${first} is a sincere and capable student. Very good progress.`;
  if (percent >= 60) return `Good effort. ${first} can do even better with regular revision.`;
  if (percent >= 45) return `${first} needs to practise more at home, especially in weaker subjects.`;
  return `${first} needs serious attention and daily practice. Please meet the class teacher.`;
}

await dataSource.initialize();
try {
  const m = dataSource.manager;
  const today = new Date().toISOString().slice(0, 10);
  const sessions = await m.find(AcademicSession, { where: [{ active: true, deletedAt: IsNull() }, { endDate: LessThan(today), deletedAt: IsNull() }] });
  let examsAdded = 0;
  let marksAdded = 0;
  for (const session of sessions) {
    const schoolId = session.schoolId;
    const sessionId = session.id;
    const year = Number(session.startDate.slice(0, 4));
    const ended = session.endDate < today && !session.active;
    const plans = ended ? PLANS.map((p) => ({ ...p, status: 'Published' as ExamStatus, marked: true })) : PLANS;
    const [admin]: Array<{ user_id: string }> = await m.query(
      `SELECT mb.user_id FROM school_memberships mb WHERE mb.school_id = $1 AND mb.active ORDER BY (mb.role = 'admin') DESC, mb.created_at LIMIT 1`,
      [schoolId],
    );
    const enteredBy = admin?.user_id ?? (await m.findOne(User, { where: { isSuperAdmin: true } }))?.id;
    if (!enteredBy) continue;

    if (!(await m.exists(ExamSettings, { where: { schoolId, sessionId, deletedAt: IsNull() } }))) {
      await m.insert(ExamSettings, { id: newId(), schoolId, sessionId, passPercent: 33, compartmentMax: 2, grades: DEFAULT_GRADES, showRank: true });
    }

    const classes = await m.find(SchoolClass, { where: { schoolId, deletedAt: IsNull() }, order: { sortOrder: 'ASC' } });
    const subjects = await m.find(Subject, { where: { schoolId, deletedAt: IsNull() } });
    for (const cls of classes) {
      if (!cls.sections.length) continue;
      const mine = subjects
        .filter((s) => s.classIds.includes(cls.id))
        .sort((a, b) => (ORDER.indexOf(a.name) + 1 || 99) - (ORDER.indexOf(b.name) + 1 || 99) || a.name.localeCompare(b.name));
      if (!mine.length) continue;
      const roster: Array<{ student_id: string; section: string; first_name: string }> = await m.query(
        `SELECT e.student_id, e.section, s.first_name FROM enrolments e JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
         WHERE e.school_id = $1 AND e.session_id = $2 AND e.class_id = $3 AND e.deleted_at IS NULL`,
        [schoolId, sessionId, cls.id],
      );
      const existing = await m.find(Exam, { where: { schoolId, sessionId, classId: cls.id, deletedAt: IsNull() } });

      await dataSource.transaction(async (tx) => {
        for (const plan of plans) {
          if (existing.some((e) => e.name === plan.name)) continue;
          const exam = tx.create(Exam, {
            id: newId(), schoolId, sessionId, name: plan.name, kind: plan.kind, classId: cls.id, sections: cls.sections,
            startDate: plan.start(year), endDate: plan.end(year), status: plan.status, weight: plan.weight, note: null,
          });
          await tx.insert(Exam, exam);
          examsAdded++;
          const dates = paperDates(exam.startDate!, mine.length);
          const papers = mine.map((s, i) => {
            const max = scheme(plan, cls.name, s.name);
            return tx.create(ExamSubject, {
              id: newId(), schoolId, sessionId, examId: exam.id, subjectId: s.id, maxTheory: max.theory, maxPractical: max.practical, passMarks: null,
              examDate: dates[i]!, startTime: plan.kind === 'Unit Test' ? '09:00' : '09:30', endTime: plan.kind === 'Unit Test' ? '10:00' : '12:30', position: i + 1,
            });
          });
          await tx.insert(ExamSubject, papers);
          if (!plan.marked) continue;

          const marks: ExamMark[] = [];
          const remarks: ExamRemark[] = [];
          for (const r of roster) {
            // ability 42–96%; a few (about 1 in 12) are weak students around 30–45%
            const weak = rand(r.student_id, 'weak') < 0.08;
            const ability = weak ? 30 + rand(r.student_id, 'a') * 15 : 42 + rand(r.student_id, 'a') * 54;
            let got = 0;
            let max = 0;
            for (const p of papers) {
              const subject = mine.find((s) => s.id === p.subjectId)!.name;
              const absent = rand(r.student_id, exam.id, p.id, 'ab') < 1 / 60;
              const strength = (rand(r.student_id, subject) - 0.5) * 24;
              const noise = (rand(r.student_id, exam.id, subject) - 0.5) * 14;
              const pct = clamp(ability + strength + noise, 8, 99) / 100;
              const theory = absent ? null : Math.round(p.maxTheory * clamp(pct + (rand(r.student_id, p.id, 't') - 0.5) * 0.06, 0.05, 1));
              const practical = absent || !p.maxPractical ? null : Math.round(p.maxPractical * clamp(pct + 0.12, 0.4, 1));
              if (!absent) {
                got += (theory ?? 0) + (practical ?? 0);
                max += p.maxTheory + p.maxPractical;
              }
              marks.push(tx.create(ExamMark, {
                id: newId(), schoolId, sessionId, examId: exam.id, examSubjectId: p.id, subjectId: p.subjectId, studentId: r.student_id,
                classId: cls.id, section: r.section, theory, practical, absent, enteredBy,
              }));
            }
            if (plan.kind === 'Half Yearly' && max) {
              remarks.push(tx.create(ExamRemark, { id: newId(), schoolId, sessionId, examId: exam.id, studentId: r.student_id, remark: remarkFor((got / max) * 100, r.first_name) }));
            }
          }
          for (let i = 0; i < marks.length; i += 500) await tx.insert(ExamMark, marks.slice(i, i + 500));
          if (remarks.length) await tx.insert(ExamRemark, remarks);
          marksAdded += marks.length;
        }
      });
    }
  }
  const touched = await m.count(Exam, { where: { deletedAt: IsNull(), sessionId: In(sessions.map((s) => s.id)) } });
  console.log(`Demo exams: ${examsAdded} exams and ${marksAdded} marks added (${touched} exams in these sessions now).`);
} finally {
  await dataSource.destroy();
}
