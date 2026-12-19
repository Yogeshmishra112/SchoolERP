import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { newId } from '../../common/utils/id.js';
import { Conflict, NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { ExamsService } from '../exams/exams.service.js';
import { FeeLedgerService } from '../fees/fee-ledger.service.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { toSession } from '../sessions/sessions.service.js';
import type { NextSessionInput, PromoteAllInput, RollsInput } from './rollover.schemas.js';

/** Thrown to roll a preview back after every step ran for real. */
class Preview<T> extends Error {
  constructor(readonly report: T) {
    super('preview');
  }
}

type Step = { done: boolean; copied: number; note: string };

/** Moves `YYYY-MM` forward by whole years. */
export const shiftMonth = (m: string, years: number) => `${Number(m.slice(0, 4)) + years}${m.slice(4)}`;

/** Months of a session as `YYYY-MM`, start to end. */
export function monthsOf(startDate: string, endDate: string) {
  const out: string[] = [];
  let [y, m] = startDate.slice(0, 7).split('-').map(Number) as [number, number];
  const end = endDate.slice(0, 7);
  for (let i = 0; i < 36; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    out.push(key);
    if (key >= end) break;
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export type Placement = 'promote' | 'repeat' | 'passOut' | 'waitFailed' | 'waitCompartment' | 'waitPending';

/**
 * Where one student goes at year end, from the final result: Pass, or no weighted exams (NotSet),
 * goes up; Fail repeats or waits; Compartment and Pending wait unless told to promote.
 * Going up from the last class is passing out.
 */
export function placementFor(result: string, opts: Pick<PromoteAllInput, 'failed' | 'compartment' | 'pending'>, hasNext: boolean): Placement {
  if (result === 'Fail') return opts.failed === 'repeat' ? 'repeat' : 'waitFailed';
  if (result === 'Compartment' && opts.compartment !== 'promote') return 'waitCompartment';
  if (result === 'Pending' && opts.pending !== 'promote') return 'waitPending';
  return hasNext ? 'promote' : 'passOut';
}

export interface ClassStep {
  id: string;
  name: string;
  stream: string;
}

/**
 * The class a student of `classes[i]` moves up to: the next grade (the first later class with
 * another name), in the same stream when it has one, or its only class. `choose` when the next
 * grade has several streams and none matches (10th-ALL to 11th Science or Commerce); null after the last grade.
 */
export function nextClassOf<T extends ClassStep>(classes: T[], i: number): T | 'choose' | null {
  const cur = classes[i]!;
  const nextName = classes.slice(i + 1).find((c) => c.name !== cur.name)?.name;
  if (!nextName) return null;
  const grade = classes.filter((c) => c.name === nextName);
  return grade.find((c) => c.stream === cur.stream) ?? (grade.length === 1 ? grade[0]! : 'choose');
}

@Injectable()
export class RolloverService {
  constructor(
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
    private readonly exams: ExamsService,
    private readonly ledger: FeeLedgerService,
  ) {}

  /** Runs `fn` as if the request had picked another session (joins any open transaction). */
  private inSession<T>(sessionId: string, fn: () => Promise<T>): Promise<T> {
    return RequestContext.run({ ...RequestContext.require(), sessionId }, fn);
  }

  private q<T = Record<string, unknown>>(sql: string, params: unknown[]): Promise<T[]> {
    return this.tx.manager().query(sql, params);
  }

  private async current() {
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!s) throw RuleViolation('Pick a session first');
    return s;
  }

  private async later(toSessionId: string, from: AcademicSession) {
    const to = await this.sessions.findOneBy({ id: toSessionId, schoolId: RequestContext.schoolId() });
    if (!to) throw NotFound('Session');
    if (to.startDate <= from.startDate) throw RuleViolation(`${to.name} does not come after ${from.name}`);
    return to;
  }

  /** Runs a unit of work; a preview runs it the same way, then undoes it. */
  private async runOrPreview<T>(dryRun: boolean, work: () => Promise<T>): Promise<T & { preview: boolean }> {
    try {
      const report = await this.tx.run(async () => {
        const r = await work();
        if (dryRun) throw new Preview(r);
        return r;
      });
      return { ...report, preview: false };
    } catch (err) {
      if (err instanceof Preview) return { ...(err.report as T), preview: true };
      throw err;
    }
  }

  // ---- overview --------------------------------------------------------------------------------

  /** Every session with what it holds, for the Session Setting screen. */
  async overview() {
    const schoolId = RequestContext.schoolId();
    const rows = await this.sessions.find({ where: { schoolId }, order: { startDate: 'DESC' } });
    const counts = await this.q<{ session_id: string; students: number; structures: number; exams: number; chapters: number; teachers: number; receipts: number }>(
      `SELECT s.id AS session_id,
        (SELECT COUNT(*) FROM enrolments e JOIN students st ON st.id = e.student_id AND st.deleted_at IS NULL WHERE e.session_id = s.id AND e.deleted_at IS NULL)::int AS students,
        (SELECT COUNT(*) FROM fee_structures f WHERE f.session_id = s.id AND f.deleted_at IS NULL)::int AS structures,
        (SELECT COUNT(*) FROM exams x WHERE x.session_id = s.id AND x.deleted_at IS NULL)::int AS exams,
        (SELECT COUNT(*) FROM syllabus_chapters c WHERE c.session_id = s.id AND c.deleted_at IS NULL)::int AS chapters,
        (SELECT COUNT(*) FROM subject_teachers t WHERE t.session_id = s.id AND t.deleted_at IS NULL)::int AS teachers,
        (SELECT COUNT(*) FROM fee_receipts r WHERE r.session_id = s.id AND r.deleted_at IS NULL)::int AS receipts
       FROM academic_sessions s WHERE s.school_id = $1 AND s.deleted_at IS NULL`,
      [schoolId],
    );
    const viewing = RequestContext.sessionId();
    return rows.map((s) => ({ ...toSession(s), viewing: s.id === viewing, counts: counts.find((c) => c.session_id === s.id) }));
  }

  // ---- new session -----------------------------------------------------------------------------

  /**
   * Prepares the next session from the one being viewed: creates it (or uses a later one) and copies
   * fee structures, admission form fees, syllabus, subject and class teachers and exam rules.
   * Each part is copied only into an empty target, so running it twice changes nothing.
   */
  async next(input: NextSessionInput) {
    const from = await this.current();
    return this.runOrPreview(input.dryRun, async () => {
      const m = this.tx.manager();
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`rollover:${RequestContext.schoolId()}`]);
      const schoolId = RequestContext.schoolId();
      let to: AcademicSession;
      let created = false;
      if (input.create) {
        const c = input.create;
        if (c.startDate <= from.startDate) throw RuleViolation(`The new session must start after ${from.name} (${from.startDate})`);
        if (await m.getRepository(AcademicSession).exists({ where: { schoolId, name: c.name } })) throw Conflict(`Session ${c.name} already exists`);
        const overlap: Array<{ name: string }> = await m.query(
          `SELECT name FROM academic_sessions WHERE school_id = $1 AND deleted_at IS NULL AND start_date <= $3 AND end_date >= $2 LIMIT 1`,
          [schoolId, c.startDate, c.endDate],
        );
        if (overlap.length) throw RuleViolation(`The dates overlap session ${overlap[0]!.name}`);
        to = await m.getRepository(AcademicSession).save(
          m.getRepository(AcademicSession).create({
            id: newId(),
            schoolId,
            name: c.name,
            startDate: c.startDate,
            endDate: c.endDate,
            summerFrom: from.summerFrom,
            summerTo: from.summerTo,
            winterFrom: from.winterFrom,
            winterTo: from.winterTo,
            activeTiming: from.activeTiming,
            studentLimit: from.studentLimit,
            active: false,
          }),
        );
        created = true;
      } else {
        to = await this.later(input.toSessionId!, from);
      }
      const years = Number(to.startDate.slice(0, 4)) - Number(from.startDate.slice(0, 4));
      const months = new Set(monthsOf(to.startDate, to.endDate));
      const has = async (table: string) => (await m.query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL`, [schoolId, to.id]))[0].n as number;
      const skip = (n: number, what: string): Step => ({ done: false, copied: 0, note: `${to.name} already has ${n} ${what}, so nothing was copied` });
      const report: Record<string, Step> = {};
      const base = `id, created_at, updated_at, school_id, session_id`;

      if (input.copy.feeStructures) {
        const n = await has('fee_structures');
        if (n) report.feeStructures = skip(n, 'fee structures');
        else {
          const rows: Array<{ id: string; months: string[]; name: string }> = await m.query(
            `SELECT id, months, name FROM fee_structures WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL AND active`,
            [schoolId, from.id],
          );
          let copied = 0;
          const dropped: string[] = [];
          for (const r of rows) {
            const shifted = r.months.map((x) => shiftMonth(x, years)).filter((x) => months.has(x));
            if (!shifted.length) {
              dropped.push(r.name);
              continue;
            }
            await m.query(
              `INSERT INTO fee_structures (${base}, name, fee_type_id, class_ids, optional, general_amount, tax_percent, final_amount, relaxations, months, fine, active)
               SELECT $1, now(), now(), school_id, $2, name, fee_type_id, class_ids, optional, general_amount, tax_percent, final_amount, relaxations, $3::jsonb, fine, active
               FROM fee_structures WHERE id = $4`,
              [newId(), to.id, JSON.stringify(shifted), r.id],
            );
            copied++;
          }
          report.feeStructures = { done: true, copied, note: `Same amounts; months moved ${years} year${years === 1 ? '' : 's'} forward${dropped.length ? `. Not copied (no month falls in ${to.name}): ${dropped.join(', ')}` : ''}` };
        }
      }

      if (input.copy.admissionFormFees) {
        const n = await has('admission_form_fees');
        if (n) report.admissionFormFees = skip(n, 'admission form fees');
        else {
          const r = await m.query(
            `INSERT INTO admission_form_fees (${base}, class_id, amount, commission)
             SELECT gen_random_uuid(), now(), now(), school_id, $3, class_id, amount, commission FROM admission_form_fees WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL RETURNING id`,
            [schoolId, from.id, to.id],
          );
          report.admissionFormFees = { done: true, copied: r.length, note: 'Same amount per class' };
        }
      }

      if (input.copy.syllabus) {
        const n = await has('syllabus_chapters');
        if (n) report.syllabus = skip(n, 'syllabus chapters');
        else {
          const r: Array<{ class_id: string; subject_id: string }> = await m.query(
            `INSERT INTO syllabus_chapters (${base}, class_id, subject_id, unit_no, unit_name, position, name, topics, periods, target_month)
             SELECT gen_random_uuid(), now(), now(), school_id, $3, class_id, subject_id, unit_no, unit_name, position, name, topics, periods,
                    CASE WHEN target_month IS NULL THEN NULL ELSE (left(target_month, 4)::int + $4)::text || substr(target_month, 5) END
             FROM syllabus_chapters WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL RETURNING class_id, subject_id`,
            [schoolId, from.id, to.id, years],
          );
          const subjects = new Set(r.map((x) => `${x.class_id}|${x.subject_id}`)).size;
          report.syllabus = { done: true, copied: r.length, note: `${subjects} class-subjects; finish-by months moved forward; teaching progress starts fresh` };
        }
      }

      const copyTeachers = async (table: 'subject_teachers' | 'class_teachers', extra: string, label: string) => {
        const n = await has(table);
        if (n) return skip(n, label);
        const r = await m.query(
          `INSERT INTO ${table} (${base}, class_id, section, ${extra ? `${extra}, ` : ''}staff_id)
           SELECT gen_random_uuid(), now(), now(), t.school_id, $3, t.class_id, t.section, ${extra ? `t.${extra}, ` : ''}t.staff_id
           FROM ${table} t JOIN staff s ON s.id = t.staff_id AND s.deleted_at IS NULL AND s.active
           JOIN classes c ON c.id = t.class_id AND c.deleted_at IS NULL AND c.sections ? t.section
           WHERE t.school_id = $1 AND t.session_id = $2 AND t.deleted_at IS NULL RETURNING id`,
          [schoolId, from.id, to.id],
        );
        const total = (await m.query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL`, [schoolId, from.id]))[0].n as number;
        return { done: true, copied: r.length, note: total > r.length ? `${total - r.length} left out (teacher no longer active, or the section was removed)` : 'Same teachers; change them for the new year in their screens' };
      };
      if (input.copy.subjectTeachers) report.subjectTeachers = await copyTeachers('subject_teachers', 'subject_id', 'subject teachers');
      if (input.copy.classTeachers) report.classTeachers = await copyTeachers('class_teachers', '', 'class teachers');

      if (input.copy.examSettings) {
        const n = await has('exam_settings');
        if (n) report.examSettings = skip(n, 'exam rules');
        else {
          const r = await m.query(
            `INSERT INTO exam_settings (${base}, pass_percent, compartment_max, grades, show_rank)
             SELECT gen_random_uuid(), now(), now(), school_id, $3, pass_percent, compartment_max, grades, show_rank FROM exam_settings WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL RETURNING id`,
            [schoolId, from.id, to.id],
          );
          report.examSettings = { done: true, copied: r.length, note: r.length ? 'Pass %, compartment limit and grades' : `${from.name} used the default rules` };
        }
      }

      await this.audit.record('session.prepared', 'AcademicSession', to.id, { from: from.name, created, ...Object.fromEntries(Object.entries(report).map(([k, v]) => [k, v.copied])) });
      return { from: { id: from.id, name: from.name }, to: { ...toSession(to) }, created, steps: report };
    });
  }

  // ---- promote the whole school ----------------------------------------------------------------

  /**
   * Places every active student of the viewed session in the next class of the target session.
   * By final result: Pass (or no exams) goes up; Fail repeats the class or waits; Compartment and
   * Pending wait unless told otherwise. Students already placed are left alone; the last class passes out.
   */
  async promoteAll(input: PromoteAllInput) {
    const from = await this.current();
    const to = await this.later(input.toSessionId, from);
    return this.runOrPreview(input.dryRun, async () => {
      const m = this.tx.manager();
      const schoolId = RequestContext.schoolId();
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`promote-all:${schoolId}:${to.id}`]);
      const classes: Array<{ id: string; name: string; stream: string; sections: string[]; sort_order: number }> = await m.query(
        `SELECT id, name, stream, sections, sort_order FROM classes WHERE school_id = $1 AND deleted_at IS NULL ORDER BY sort_order, name`,
        [schoolId],
      );
      const rows: Array<{ student_id: string; class_id: string; section: string; placed: boolean }> = await m.query(
        `SELECT e.student_id, e.class_id, e.section,
                EXISTS (SELECT 1 FROM enrolments t WHERE t.session_id = $3 AND t.student_id = e.student_id AND t.deleted_at IS NULL) AS placed
         FROM enrolments e JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL AND s.status = 'Active'
         WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL`,
        [schoolId, from.id, to.id],
      );
      const nexts = classes.map((_, i) => nextClassOf(classes, i));
      const report = classes.map((c, i) => ({
        classId: c.id,
        classLabel: `${c.name}-${c.stream}`,
        nextClass: nexts[i] === 'choose' ? 'Stream to choose' : nexts[i] ? `${(nexts[i] as ClassStep).name}-${(nexts[i] as ClassStep).stream}` : null,
        students: 0,
        promoted: 0,
        repeating: 0,
        alreadyPlaced: 0,
        passedOut: 0,
        waiting: { failed: 0, compartment: 0, pending: 0, stream: 0 },
      }));
      const inserts: Array<[string, string, string]> = [];
      for (const [i, c] of classes.entries()) {
        const mine = rows.filter((r) => r.class_id === c.id);
        if (!mine.length) continue;
        const r = report[i]!;
        r.students = mine.length;
        const results = await this.exams.finalResults(c.id, mine.map((x) => x.student_id));
        const next = nexts[i];
        for (const s of mine) {
          if (s.placed) {
            r.alreadyPlaced++;
            continue;
          }
          const place = placementFor(results.get(s.student_id)?.result ?? 'NotSet', input, !!next);
          if (place === 'promote' && next === 'choose') {
            r.waiting.stream++;
            continue;
          }
          if (place === 'waitFailed') r.waiting.failed++;
          else if (place === 'waitCompartment') r.waiting.compartment++;
          else if (place === 'waitPending') r.waiting.pending++;
          else if (place === 'passOut') r.passedOut++;
          if (place !== 'promote' && place !== 'repeat') continue;
          const target = place === 'repeat' ? c : (next as (typeof classes)[number]);
          if (place === 'repeat') r.repeating++;
          else r.promoted++;
          inserts.push([s.student_id, target.id, target.sections.includes(s.section) ? s.section : target.sections[0]!]);
        }
      }
      for (const [studentId, classId, section] of inserts) {
        await m.query(
          `INSERT INTO enrolments (id, created_at, updated_at, school_id, session_id, student_id, class_id, section, roll_no, fee_start_month) VALUES ($1, now(), now(), $2, $3, $4, $5, $6, NULL, NULL)`,
          [newId(), schoolId, to.id, studentId, classId, section],
        );
      }
      const totals = report.reduce(
        (a, r) => ({
          promoted: a.promoted + r.promoted,
          repeating: a.repeating + r.repeating,
          alreadyPlaced: a.alreadyPlaced + r.alreadyPlaced,
          passedOut: a.passedOut + r.passedOut,
          waiting: a.waiting + r.waiting.failed + r.waiting.compartment + r.waiting.pending + r.waiting.stream,
        }),
        { promoted: 0, repeating: 0, alreadyPlaced: 0, passedOut: 0, waiting: 0 },
      );
      await this.audit.record('students.promoted-all', 'AcademicSession', to.id, { from: from.name, ...totals });
      return { from: from.name, to: to.name, totals, classes: report.filter((r) => r.students) };
    });
  }

  // ---- roll numbers ----------------------------------------------------------------------------

  /** Gives roll numbers in the target session to students who have none, section by section, after the highest one in use. */
  async assignRolls(input: RollsInput) {
    const from = await this.current();
    const to = input.toSessionId === from.id ? from : await this.later(input.toSessionId, from);
    return this.runOrPreview(input.dryRun, async () => {
      const m = this.tx.manager();
      const schoolId = RequestContext.schoolId();
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`rolls:${schoolId}:${to.id}`]);
      const order = input.order === 'admissionNo' ? 's.admission_no' : `s.first_name, s.last_name`;
      const rows: Array<{ id: string; n: number }> = await m.query(
        `WITH base AS (
           SELECT e.id, e.class_id, e.section,
                  COALESCE(MAX(e.roll_no) OVER (PARTITION BY e.class_id, e.section), 0) AS top,
                  ROW_NUMBER() OVER (PARTITION BY e.class_id, e.section ORDER BY ${order}) AS k,
                  e.roll_no
           FROM enrolments e JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
           WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL AND e.roll_no IS NULL
         )
         SELECT b.id, (SELECT COALESCE(MAX(x.roll_no), 0) FROM enrolments x WHERE x.session_id = $2 AND x.class_id = b.class_id AND x.section = b.section AND x.deleted_at IS NULL)::int + b.k::int AS n
         FROM base b`,
        [schoolId, to.id],
      );
      for (const r of rows) await m.query(`UPDATE enrolments SET roll_no = $1, updated_at = now() WHERE id = $2`, [r.n, r.id]);
      await this.audit.record('rolls.assigned', 'AcademicSession', to.id, { count: rows.length, order: input.order });
      const sections = await m.query(
        `SELECT COUNT(DISTINCT (class_id, section))::int AS n FROM enrolments WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL`,
        [schoolId, to.id],
      );
      return { session: to.name, assigned: rows.length, sections: sections[0].n as number };
    });
  }

  // ---- old dues --------------------------------------------------------------------------------

  /** Students who still owe fees of an earlier session (default: the one just before the viewed one). */
  async oldDues(fromSessionId?: string) {
    const current = await this.current();
    const schoolId = RequestContext.schoolId();
    const from = fromSessionId
      ? await this.sessions.findOneBy({ id: fromSessionId, schoolId })
      : await this.sessions
          .createQueryBuilder('s')
          .where('s.schoolId = :schoolId AND s.startDate < :start', { schoolId, start: current.startDate })
          .orderBy('s.startDate', 'DESC')
          .getOne();
    const sessions = (await this.sessions.find({ where: { schoolId }, order: { startDate: 'DESC' } })).filter((s) => s.startDate < current.startDate).map((s) => ({ id: s.id, name: s.name }));
    if (!from) return { from: null, sessions, total: 0, rows: [], note: 'There is no earlier session.' };
    // A session whose fees were never kept here (no structures, no receipts) would show every old
    // transport row as unpaid: say so instead of listing made-up dues.
    const [kept] = await this.q<{ n: number }>(
      `SELECT ((SELECT COUNT(*) FROM fee_structures WHERE session_id = $1 AND deleted_at IS NULL) + (SELECT COUNT(*) FROM fee_receipts WHERE session_id = $1 AND deleted_at IS NULL))::int AS n`,
      [from.id],
    );
    if (!kept!.n) return { from: { id: from.id, name: from.name }, sessions, total: 0, rows: [], note: `Fees of ${from.name} were not kept in this system (no fee structure, no receipt), so there are no old dues to show.` };
    const rows = await this.inSession(from.id, async () => {
      const list: Array<Record<string, unknown>> = await this.q(
        `SELECT e.student_id, e.class_id, e.fee_start_month, c.name || '-' || c.stream || ' ' || e.section AS class_label,
                s.id, s.first_name, s.middle_name, s.last_name, s.admission_no, s.mobile, s.father_name, s.status, s.relaxation, s.transport, s.extra,
                (SELECT c2.name || '-' || c2.stream || ' ' || t.section FROM enrolments t JOIN classes c2 ON c2.id = t.class_id WHERE t.session_id = $3 AND t.student_id = e.student_id AND t.deleted_at IS NULL LIMIT 1) AS now_in
         FROM enrolments e JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL JOIN classes c ON c.id = e.class_id
         WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL`,
        [schoolId, from.id, current.id],
      );
      const sums = await this.ledger.summaries(
        list.map((r) => ({
          student: { id: r.id as string, relaxation: r.relaxation as string, transport: r.transport as never, extra: r.extra as never },
          classId: r.class_id as string,
          feeStartMonth: r.fee_start_month as string | null,
        })),
      );
      return list
        .map((r) => ({
          studentId: r.student_id as string,
          name: fullName(r.first_name as string, r.middle_name as string | null, r.last_name as string | null),
          admissionNo: r.admission_no as string,
          mobile: r.mobile as string,
          fatherName: r.father_name as string | null,
          status: r.status as string,
          classLabel: r.class_label as string,
          nowIn: (r.now_in as string | null) ?? null,
          ...sums.get(r.student_id as string)!,
        }))
        .filter((r) => r.dues > 0)
        .sort((a, b) => b.dues - a.dues);
    });
    return { from: { id: from.id, name: from.name }, sessions, total: Math.round(rows.reduce((a, r) => a + r.dues, 0) * 100) / 100, rows, note: null };
  }
}
