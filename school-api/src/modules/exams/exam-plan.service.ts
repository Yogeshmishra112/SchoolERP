import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { paperDates, pickInvigilators } from '../timetable/timetable.rules.js';
import type { AutoDutiesInput, DutiesInput, GenerateInput } from './exam-plan.schemas.js';
import { ExamsService } from './exams.service.js';

/** Thrown to roll a preview back after the work ran for real. */
class Preview<T> extends Error {
  constructor(readonly report: T) {
    super('preview');
  }
}

interface PaperRow {
  paper_id: string;
  exam_id: string;
  exam_name: string;
  status: string;
  class_id: string;
  class_label: string;
  sort_order: number;
  sections: string[];
  subject_id: string;
  subject_name: string;
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  position: number;
}

/** Date sheet, invigilation duties and admit cards, on top of the exams themselves. */
@Injectable()
export class ExamPlanService {
  constructor(
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
    private readonly exams: ExamsService,
  ) {}

  private canManage() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('exams.manage');
  }

  private requireManage() {
    if (!this.canManage()) throw Forbidden('Only the admin or principal can plan exams');
  }

  private q<T>(sql: string, params: unknown[]): Promise<T[]> {
    return this.tx.manager().query(sql, params);
  }

  private async session() {
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!s) throw RuleViolation('Pick a session first');
    return s;
  }

  private papers(where: string, params: unknown[]) {
    return this.q<PaperRow>(
      `SELECT p.id AS paper_id, x.id AS exam_id, x.name AS exam_name, x.status, x.class_id, c.name || '-' || c.stream AS class_label, c.sort_order, x.sections,
              p.subject_id, s.name AS subject_name, p.exam_date::text AS exam_date, p.start_time, p.end_time, p.position
       FROM exams x JOIN exam_subjects p ON p.exam_id = x.id AND p.deleted_at IS NULL
       JOIN classes c ON c.id = x.class_id JOIN subjects s ON s.id = p.subject_id
       WHERE x.school_id = $1 AND x.session_id = $2 AND x.deleted_at IS NULL AND ${where}
       ORDER BY c.sort_order, c.name, p.position`,
      [RequestContext.schoolId(), RequestContext.sessionId(), ...params],
    );
  }

  // ---- date sheet ------------------------------------------------------------------------------

  /** Exam names of the session, and for one name every class's papers with dates and times. */
  async dateSheet(name?: string) {
    const names = await this.q<{ name: string; classes: number; dated: boolean }>(
      `SELECT x.name, COUNT(DISTINCT x.id)::int AS classes, bool_and(p.exam_date IS NOT NULL) AS dated
       FROM exams x LEFT JOIN exam_subjects p ON p.exam_id = x.id AND p.deleted_at IS NULL
       WHERE x.school_id = $1 AND x.session_id = $2 AND x.deleted_at IS NULL GROUP BY x.name ORDER BY MIN(x.created_at)`,
      [RequestContext.schoolId(), RequestContext.sessionId()],
    );
    const pick = name ?? names[0]?.name;
    if (!pick) return { names, name: null, classes: [], dates: [], canManage: this.canManage() };
    const rows = await this.papers('lower(x.name) = lower($3)', [pick]);
    const classes = new Map<string, { examId: string; classId: string; classLabel: string; status: string; sections: string[]; papers: Array<{ subjectId: string; subjectName: string; examDate: string | null; startTime: string | null; endTime: string | null }> }>();
    for (const r of rows) {
      const c = classes.get(r.exam_id) ?? { examId: r.exam_id, classId: r.class_id, classLabel: r.class_label, status: r.status, sections: r.sections, papers: [] };
      c.papers.push({ subjectId: r.subject_id, subjectName: r.subject_name, examDate: r.exam_date, startTime: r.start_time, endTime: r.end_time });
      classes.set(r.exam_id, c);
    }
    const dates = [...new Set(rows.flatMap((r) => (r.exam_date ? [r.exam_date] : [])))].sort();
    return { names, name: pick, classes: [...classes.values()], dates, canManage: this.canManage() };
  }

  /**
   * Gives every paper of the chosen exams a date and time: each class writes its papers in their order,
   * one a day, skipping off days and holidays, with gap days in between. Classes run side by side.
   */
  async generate(input: GenerateInput) {
    this.requireManage();
    const session = await this.session();
    if (input.from < session.startDate || input.from > session.endDate) throw RuleViolation(`${input.from} is outside ${session.name}`);
    const rows = await this.papers('x.id = ANY($3::uuid[])', [input.examIds]);
    const examIds = [...new Set(rows.map((r) => r.exam_id))];
    if (examIds.length !== new Set(input.examIds).size) throw RuleViolation('One of the exams has no papers or was not found');
    const locked = rows.find((r) => r.status !== 'Draft' && r.status !== 'Open');
    if (locked) throw RuleViolation(`${locked.exam_name} of ${locked.class_label} is ${locked.status}; reopen it to change dates`);
    const most = Math.max(...examIds.map((id) => rows.filter((r) => r.exam_id === id).length));
    const dates = paperDates(most, input);
    const last = dates.at(-1)!;
    const limit = input.to && input.to < session.endDate ? input.to : session.endDate;
    if (last > limit) throw RuleViolation(`${most} papers${input.gapDays ? ` with ${input.gapDays} gap day${input.gapDays > 1 ? 's' : ''}` : ''} run to ${last}, after ${limit}. Start earlier, leave fewer gap days or allow a later last date.`);
    try {
      return await this.tx.run(async (m) => {
        const plan: Array<{ examId: string; classLabel: string; papers: Array<{ subjectName: string; examDate: string }> }> = [];
        for (const id of examIds) {
          const mine = rows.filter((r) => r.exam_id === id);
          for (const [i, r] of mine.entries()) await m.query(`UPDATE exam_subjects SET exam_date = $1, start_time = $2, end_time = $3, updated_at = now() WHERE id = $4`, [dates[i], input.startTime, input.endTime, r.paper_id]);
          await m.query(`UPDATE exams SET start_date = $1, end_date = $2, updated_at = now() WHERE id = $3`, [dates[0], dates[mine.length - 1], id]);
          plan.push({ examId: id, classLabel: mine[0]!.class_label, papers: mine.map((r, i) => ({ subjectName: r.subject_name, examDate: dates[i]! })) });
        }
        await this.audit.record('exams.date-sheet', 'Exam', examIds[0]!, { exams: examIds.length, from: dates[0], to: last });
        const report = { from: dates[0]!, to: last, days: dates.length, dates, plan, preview: input.dryRun };
        if (input.dryRun) throw new Preview(report);
        return report;
      });
    } catch (e) {
      if (e instanceof Preview) return e.report as Record<string, unknown>;
      throw e;
    }
  }

  // ---- invigilation ----------------------------------------------------------------------------

  /** Sittings (date and start time) of one exam name, the papers in each, and who invigilates where. */
  async duties(name: string) {
    const rows = (await this.papers('lower(x.name) = lower($3)', [name])).filter((r) => r.exam_date);
    const sittings = new Map<string, { date: string; startTime: string; endTime: string | null; papers: string[] }>();
    for (const r of rows) {
      const k = `${r.exam_date}|${r.start_time ?? ''}`;
      const s = sittings.get(k) ?? { date: r.exam_date!, startTime: r.start_time ?? '00:00', endTime: r.end_time, papers: [] };
      s.papers.push(`${r.class_label}: ${r.subject_name}`);
      sittings.set(k, s);
    }
    const list = [...sittings.values()].sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
    const dates = list.map((s) => s.date);
    const duties = dates.length
      ? await this.q<{ date: string; start_time: string; room_id: string; room: string; staff_id: string; first_name: string; middle_name: string | null; last_name: string | null }>(
          `SELECT d.date::text AS date, d.start_time, d.room_id, r.name AS room, d.staff_id, s.first_name, s.middle_name, s.last_name
           FROM exam_duties d JOIN rooms r ON r.id = d.room_id JOIN staff s ON s.id = d.staff_id
           WHERE d.school_id = $1 AND d.session_id = $2 AND d.deleted_at IS NULL AND d.date = ANY($3::date[]) ORDER BY d.date, d.start_time, r.name`,
          [RequestContext.schoolId(), RequestContext.sessionId(), dates],
        )
      : [];
    const all = duties.map((d) => ({ date: d.date, startTime: d.start_time, roomId: d.room_id, room: d.room, staffId: d.staff_id, name: fullName(d.first_name, d.middle_name, d.last_name) }));
    const perTeacher = new Map<string, { name: string; count: number }>();
    for (const d of all) perTeacher.set(d.staffId, { name: d.name, count: (perTeacher.get(d.staffId)?.count ?? 0) + 1 });
    return {
      name,
      sittings: list.map((s) => ({ ...s, duties: all.filter((d) => d.date === s.date && d.startTime === s.startTime) })),
      teachers: [...perTeacher.entries()].map(([staffId, v]) => ({ staffId, ...v })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      canManage: this.canManage(),
    };
  }

  /**
   * Creates one exam room per class section (named like "Nursery-ALL A"), skipping names already taken,
   * so a school that writes exams in its own classrooms can assign invigilators straight away.
   */
  async roomsFromClasses() {
    this.requireManage();
    return this.tx.run(async (m) => {
      const rows: Array<{ id: string }> = await m.query(
        `WITH names AS (
           SELECT DISTINCT ON (lower(n.name)) n.name
           FROM classes c CROSS JOIN LATERAL jsonb_array_elements_text(c.sections) AS s(section)
           CROSS JOIN LATERAL (SELECT left(c.name || '-' || c.stream || ' ' || s.section, 40) AS name) n
           WHERE c.school_id = $1 AND c.deleted_at IS NULL
           ORDER BY lower(n.name)
         )
         INSERT INTO rooms (id, created_at, updated_at, school_id, name, capacity, note)
         SELECT gen_random_uuid(), now(), now(), $1, names.name, 0, 'Classroom, added for exams' FROM names
         WHERE NOT EXISTS (SELECT 1 FROM rooms r WHERE r.school_id = $1 AND r.deleted_at IS NULL AND lower(r.name) = lower(names.name))
         RETURNING id`,
        [RequestContext.schoolId()],
      );
      if (rows.length) await this.audit.record('exams.rooms-from-classes', 'Room', null, { count: rows.length });
      return { created: rows.length };
    });
  }

  /** Replaces who invigilates where in one sitting. */
  async saveDuties(input: DutiesInput) {
    this.requireManage();
    const staffIds = input.items.map((i) => i.staffId);
    if (new Set(staffIds).size !== staffIds.length) throw RuleViolation('A teacher can be in only one room at a time');
    return this.tx.run(async (m) => {
      const ok = await m.query(
        `SELECT (SELECT COUNT(*) FROM rooms WHERE school_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL)::int AS rooms,
                (SELECT COUNT(*) FROM staff WHERE school_id = $1 AND id = ANY($3::uuid[]) AND active AND deleted_at IS NULL)::int AS staff`,
        [RequestContext.schoolId(), [...new Set(input.items.map((i) => i.roomId))], [...new Set(staffIds)]],
      );
      if (ok[0].rooms !== new Set(input.items.map((i) => i.roomId)).size) throw RuleViolation('One of the rooms does not exist');
      if (ok[0].staff !== new Set(staffIds).size) throw RuleViolation('One of the teachers is not an active staff member');
      await m.query(`DELETE FROM exam_duties WHERE school_id = $1 AND session_id = $2 AND date = $3 AND start_time = $4`, [RequestContext.schoolId(), RequestContext.sessionId(), input.date, input.startTime]);
      for (const it of input.items)
        await m.query(`INSERT INTO exam_duties (id, created_at, updated_at, school_id, session_id, date, start_time, room_id, staff_id) VALUES (gen_random_uuid(), now(), now(), $1, $2, $3, $4, $5, $6)`, [
          RequestContext.schoolId(),
          RequestContext.sessionId(),
          input.date,
          input.startTime,
          it.roomId,
          it.staffId,
        ]);
      await this.audit.record('exams.duties', 'ExamDuty', null, { date: input.date, startTime: input.startTime, count: input.items.length });
      return { saved: input.items.length };
    });
  }

  /**
   * Fills every sitting of an exam: `perRoom` teachers in each chosen room, spreading duties evenly and
   * never giving a teacher a sitting where a subject they teach is being written. Replaces earlier duties of those sittings.
   */
  async autoDuties(input: AutoDutiesInput) {
    this.requireManage();
    const schoolId = RequestContext.schoolId();
    const ses = RequestContext.sessionId();
    const rows = (await this.papers('lower(x.name) = lower($3)', [input.name])).filter((r) => r.exam_date);
    if (!rows.length) throw RuleViolation(`${input.name} has no dated papers yet. Make the date sheet first.`);
    const rooms = await this.q<{ id: string; name: string }>(`SELECT id, name FROM rooms WHERE school_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL ORDER BY name`, [schoolId, input.roomIds]);
    if (rooms.length !== new Set(input.roomIds).size) throw RuleViolation('One of the rooms does not exist');
    // Teaching staff: anyone who is a subject teacher, class teacher or has a timetable period this session.
    const pool = (
      await this.q<{ id: string; first_name: string; middle_name: string | null; last_name: string | null }>(
        `SELECT s.id, s.first_name, s.middle_name, s.last_name FROM staff s
         WHERE s.school_id = $1 AND s.active AND s.deleted_at IS NULL AND (
           EXISTS (SELECT 1 FROM subject_teachers t WHERE t.staff_id = s.id AND t.session_id = $2 AND t.deleted_at IS NULL)
           OR EXISTS (SELECT 1 FROM class_teachers t WHERE t.staff_id = s.id AND t.session_id = $2 AND t.deleted_at IS NULL)
           OR EXISTS (SELECT 1 FROM timetable_slots t WHERE t.staff_id = s.id AND t.session_id = $2 AND t.deleted_at IS NULL))`,
        [schoolId, ses],
      )
    ).map((s) => ({ staffId: s.id, name: fullName(s.first_name, s.middle_name, s.last_name) }));
    if (!pool.length) throw RuleViolation('No teaching staff found. Assign subject or class teachers first.');
    const teachersOf = await this.q<{ class_id: string; section: string; subject_id: string; staff_id: string }>(
      `SELECT class_id, section, subject_id, staff_id FROM subject_teachers WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL`,
      [schoolId, ses],
    );
    const sittings = new Map<string, PaperRow[]>();
    for (const r of rows) sittings.set(`${r.exam_date}|${r.start_time ?? ''}`, [...(sittings.get(`${r.exam_date}|${r.start_time ?? ''}`) ?? []), r]);
    const keys = [...sittings.keys()].sort();
    try {
      return await this.tx.run(async (m) => {
        await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam-duties:${ses}`]);
        for (const k of keys) {
          const [date, start] = k.split('|');
          await m.query(`DELETE FROM exam_duties WHERE school_id = $1 AND session_id = $2 AND date = $3 AND start_time = $4`, [schoolId, ses, date, start || '00:00']);
        }
        const so = new Map<string, number>();
        for (const d of await m.query(`SELECT staff_id, COUNT(*)::int AS n FROM exam_duties WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL GROUP BY staff_id`, [schoolId, ses]))
          so.set(d.staff_id, d.n);
        const report: Array<{ date: string; startTime: string; assigned: number; short: string[] }> = [];
        for (const k of keys) {
          const [date, startRaw] = k.split('|') as [string, string];
          const start = startRaw || '00:00';
          const written = sittings.get(k)!;
          const excluded = new Set(teachersOf.filter((t) => written.some((w) => w.class_id === t.class_id && w.subject_id === t.subject_id && w.sections.includes(t.section))).map((t) => t.staff_id));
          const { picks, short } = pickInvigilators(rooms.map((r) => r.id), input.perRoom, pool, so, excluded);
          for (const p of picks)
            await m.query(`INSERT INTO exam_duties (id, created_at, updated_at, school_id, session_id, date, start_time, room_id, staff_id) VALUES (gen_random_uuid(), now(), now(), $1, $2, $3, $4, $5, $6)`, [
              schoolId,
              ses,
              date,
              start,
              p.roomId,
              p.staffId,
            ]);
          report.push({ date, startTime: start, assigned: picks.length, short: short.map((id) => rooms.find((r) => r.id === id)!.name) });
        }
        await this.audit.record('exams.duties-auto', 'ExamDuty', null, { name: input.name, sittings: keys.length, rooms: rooms.length, perRoom: input.perRoom });
        const out = { name: input.name, sittings: report, preview: input.dryRun, duties: input.dryRun ? await this.duties(input.name) : null };
        if (input.dryRun) throw new Preview(out);
        return out;
      });
    } catch (e) {
      if (e instanceof Preview) return e.report as Record<string, unknown>;
      throw e;
    }
  }

  // ---- admit cards -----------------------------------------------------------------------------

  /** Everything an admit card or desk slip needs: the exam, its dated papers and the students (not Left). */
  async admitCards(examId: string, section?: string) {
    const rows = await this.papers('x.id = $3', [examId]);
    if (!rows.length) throw RuleViolation('This exam has no papers');
    const first = rows[0]!;
    if (section && !first.sections.includes(section)) throw RuleViolation(`This exam is not for section ${section}`);
    const students = (await this.exams.roster(first.class_id, section)).filter((s) => s.status !== 'Left' && first.sections.includes(s.section));
    // The student photo's version (kind:updatedAt), so the card can show it and refetch a replaced one.
    const photos = new Map(
      (
        await this.q<{ student_id: string; v: string }>(
          `SELECT student_id, ((extract(epoch FROM updated_at) * 1000)::bigint)::text AS v FROM student_photos WHERE school_id = $1 AND kind = 'student' AND student_id = ANY($2::uuid[]) AND deleted_at IS NULL`,
          [RequestContext.schoolId(), students.map((x) => x.studentId)],
        )
      ).map((r) => [r.student_id, r.v]),
    );
    return {
      exam: { id: examId, name: first.exam_name, status: first.status, classLabel: first.class_label, sections: first.sections },
      undated: rows.filter((r) => !r.exam_date).map((r) => r.subject_name),
      papers: rows.map((r) => ({ subjectName: r.subject_name, examDate: r.exam_date, startTime: r.start_time, endTime: r.end_time })).sort((a, b) => (a.examDate ?? '9').localeCompare(b.examDate ?? '9')),
      students: students.map((s) => ({ studentId: s.studentId, name: s.name, rollNo: s.rollNo, section: s.section, admissionNo: s.admissionNo, fatherName: s.fatherName, dob: s.dob, photo: photos.get(s.studentId) ?? null })),
    };
  }
}
