import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { todayIso } from '../../common/utils/dates.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { SubjectTeacher, SyllabusChapter, SyllabusProgress } from './entities/academics.entities.js';
import type { AllocationSaveInput, ProgressSaveInput, SubjectTeachersInput, SyllabusCopyInput, SyllabusSaveInput, TrackerQuery } from './academics.schemas.js';

const shiftMonth = (m: string, years: number) => `${Number(m.slice(0, 4)) + years}${m.slice(4)}`;

@Injectable()
export class AcademicsService {
  constructor(
    @InjectScoped(SubjectTeacher) private readonly teachers: ScopedRepository<SubjectTeacher>,
    @InjectScoped(SyllabusChapter) private readonly chapters: ScopedRepository<SyllabusChapter>,
    @InjectScoped(SyllabusProgress) private readonly progress: ScopedRepository<SyllabusProgress>,
    @InjectScoped(Subject) private readonly subjects: ScopedRepository<Subject>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  // ---- helpers ---------------------------------------------------------------------------------

  private canManage() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('academics.manage');
  }

  private requireManage() {
    if (!this.canManage()) throw Forbidden('Only the admin or principal can change this');
  }

  private async session() {
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!s) throw RuleViolation('Pick a session first');
    return s;
  }

  /** The class, the section checked against it, and the subjects it studies (a subject with no classes = every class). */
  private async classInfo(classId: string, section?: string) {
    const cls = await this.classes.get(classId);
    if (section && !cls.sections.includes(section)) throw RuleViolation(`${cls.name}-${cls.stream} has no section ${section}`);
    const subjects = (await this.subjects.find({ order: { name: 'ASC' } })).filter((s) => !s.classIds.length || s.classIds.includes(classId));
    return { cls, label: `${cls.name}-${cls.stream}`, subjects };
  }

  private async subjectOf(classId: string, subjectId: string) {
    const { subjects, label } = await this.classInfo(classId);
    const subject = subjects.find((s) => s.id === subjectId);
    if (!subject) throw RuleViolation(`This subject is not taught in ${label}. Add it to the class under Subjects first.`);
    return subject;
  }

  private async staffNames(ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return new Map<string, string>();
    const rows = await this.staff.find({ where: { id: In(unique) } });
    return new Map(rows.map((s) => [s.id, fullName(s.firstName, s.middleName, s.lastName)]));
  }

  // ---- subject allocation (who teaches what, school-wide) ---------------------------------------

  /**
   * Every section and subject of the school with its teacher and periods a week, in class order.
   * Teachers' loads and "what is left to allocate" are worked out from these rows on the screen.
   */
  async allocation() {
    const [classes, subjects, rows] = await Promise.all([
      this.classes.find({ order: { sortOrder: 'ASC', name: 'ASC' } }),
      this.subjects.find({ order: { name: 'ASC' } }),
      this.teachers.find({}),
    ]);
    const names = await this.staffNames(rows.map((r) => r.staffId));
    const byKey = new Map(rows.map((r) => [`${r.classId}|${r.section}|${r.subjectId}`, r]));
    const out: Array<{ classId: string; classLabel: string; section: string; subjectId: string; subjectName: string; staffId: string | null; staffName: string | null; periodsPerWeek: number | null }> = [];
    for (const c of classes) {
      const taught = subjects.filter((s) => !s.classIds.length || s.classIds.includes(c.id));
      for (const section of c.sections)
        for (const s of taught) {
          const t = byKey.get(`${c.id}|${section}|${s.id}`);
          out.push({ classId: c.id, classLabel: `${c.name}-${c.stream}`, section, subjectId: s.id, subjectName: s.name, staffId: t?.staffId ?? null, staffName: t ? (names.get(t.staffId) ?? '') : null, periodsPerWeek: t?.periodsPerWeek ?? null });
        }
    }
    return { canManage: this.canManage(), rows: out };
  }

  /** Gives one teacher subjects in sections (taking them over from whoever had them) and takes others away. */
  async saveAllocation(input: AllocationSaveInput) {
    this.requireManage();
    const teacher = await this.staff.findOne({ id: input.staffId });
    if (!teacher || !teacher.active) throw RuleViolation('Pick an active staff member');
    const key = (x: { classId: string; section: string; subjectId: string }) => `${x.classId}|${x.section}|${x.subjectId}`;
    const seen = new Set<string>();
    const info = new Map<string, Awaited<ReturnType<AcademicsService['classInfo']>>>();
    for (const it of [...input.assign, ...input.unassign]) {
      if (seen.has(key(it))) throw RuleViolation('The same class, section and subject is given twice');
      seen.add(key(it));
      if (!info.has(it.classId)) info.set(it.classId, await this.classInfo(it.classId));
      const { cls, label, subjects } = info.get(it.classId)!;
      if (!cls.sections.includes(it.section)) throw RuleViolation(`${label} has no section ${it.section}`);
      if (!subjects.some((s) => s.id === it.subjectId)) throw RuleViolation(`One of the subjects is not taught in ${label}. Add it to the class under Subjects first.`);
    }
    await this.tx.run(async () => {
      const existing = await this.teachers.find({ where: { classId: In([...info.keys()]) } });
      const byKey = new Map(existing.map((r) => [key(r), r]));
      for (const it of input.assign) {
        const row = byKey.get(key(it));
        if (row) {
          if (row.staffId === input.staffId && row.periodsPerWeek === it.periodsPerWeek) continue;
          row.staffId = input.staffId;
          row.periodsPerWeek = it.periodsPerWeek;
          await this.teachers.save(row);
        } else {
          await this.teachers.save(this.teachers.create({ ...it, staffId: input.staffId }));
        }
      }
      // Only this teacher's own allocations can be taken away here.
      for (const it of input.unassign) {
        const row = byKey.get(key(it));
        if (row && row.staffId === input.staffId) await this.teachers.softRemove(row.id);
      }
      await this.audit.record('allocation.saved', 'Staff', input.staffId, { assign: input.assign, unassign: input.unassign });
    });
    return this.allocation();
  }

  // ---- subject teachers ------------------------------------------------------------------------

  /** Every subject of a class with the teacher who takes it in this section. */
  async subjectTeachers(classId: string, section: string) {
    const { subjects } = await this.classInfo(classId, section);
    const rows = await this.teachers.find({ where: { classId, section } });
    const names = await this.staffNames(rows.map((r) => r.staffId));
    return subjects.map((s) => {
      const t = rows.find((r) => r.subjectId === s.id);
      return { subjectId: s.id, subjectName: s.name, subjectCode: s.code, staffId: t?.staffId ?? null, staffName: t ? (names.get(t.staffId) ?? '') : null, periodsPerWeek: t?.periodsPerWeek ?? null };
    });
  }

  async saveSubjectTeachers(input: SubjectTeachersInput) {
    this.requireManage();
    const { subjects } = await this.classInfo(input.classId, input.section);
    for (const it of input.items) if (!subjects.some((s) => s.id === it.subjectId)) throw RuleViolation('One of the subjects is not taught in this class');
    const staffIds = input.items.flatMap((i) => (i.staffId ? [i.staffId] : []));
    const found = await this.staffNames(staffIds);
    if (staffIds.some((id) => !found.has(id))) throw RuleViolation('One of the teachers was not found');
    await this.tx.run(async () => {
      const existing = await this.teachers.find({ where: { classId: input.classId, section: input.section } });
      for (const it of input.items) {
        const row = existing.find((r) => r.subjectId === it.subjectId);
        if (!it.staffId) {
          if (row) await this.teachers.softRemove(row.id);
        } else if (row) {
          const periods = it.periodsPerWeek === undefined ? row.periodsPerWeek : it.periodsPerWeek;
          if (row.staffId !== it.staffId || row.periodsPerWeek !== periods) {
            row.staffId = it.staffId;
            row.periodsPerWeek = periods;
            await this.teachers.save(row);
          }
        } else {
          await this.teachers.save(this.teachers.create({ classId: input.classId, section: input.section, subjectId: it.subjectId, staffId: it.staffId, periodsPerWeek: it.periodsPerWeek ?? null }));
        }
      }
      await this.audit.record('subject-teachers.saved', 'Class', input.classId, { section: input.section, items: input.items });
    });
    return this.subjectTeachers(input.classId, input.section);
  }

  // ---- syllabus --------------------------------------------------------------------------------

  async syllabus(classId: string, subjectId: string) {
    await this.subjectOf(classId, subjectId);
    const rows = await this.chapters.find({ where: { classId, subjectId }, order: { position: 'ASC' } });
    const used = rows.length ? await this.progress.find({ where: { chapterId: In(rows.map((r) => r.id)) } }) : [];
    return rows.map((c) => ({
      id: c.id,
      unitNo: c.unitNo,
      unitName: c.unitName,
      position: c.position,
      name: c.name,
      topics: c.topics,
      periods: c.periods,
      targetMonth: c.targetMonth,
      /** Sections that started or finished it: it cannot be removed then. */
      sectionsStarted: [...new Set(used.filter((p) => p.chapterId === c.id).map((p) => p.section))].sort(),
    }));
  }

  /**
   * Replaces the chapter list of one class and subject. Chapters keep their ids (and so their
   * progress); a chapter a section has started cannot be dropped.
   */
  async saveSyllabus(input: SyllabusSaveInput) {
    this.requireManage();
    const session = await this.session();
    await this.subjectOf(input.classId, input.subjectId);
    const first = session.startDate.slice(0, 7);
    const last = session.endDate.slice(0, 7);
    for (const c of input.chapters) {
      if (c.targetMonth && (c.targetMonth < first || c.targetMonth > last)) throw RuleViolation(`"${c.name}": the target month must fall in ${session.name}`);
    }
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`syllabus:${session.id}:${input.classId}:${input.subjectId}`]);
      const existing = await this.chapters.find({ where: { classId: input.classId, subjectId: input.subjectId } });
      const keep = new Set(input.chapters.flatMap((c) => (c.id ? [c.id] : [])));
      for (const id of keep) if (!existing.some((e) => e.id === id)) throw RuleViolation('A chapter in the list does not belong to this syllabus. Reload and try again.');
      const dropped = existing.filter((e) => !keep.has(e.id));
      if (dropped.length) {
        const started = await this.progress.find({ where: { chapterId: In(dropped.map((d) => d.id)) } });
        if (started.length) {
          const ch = dropped.find((d) => d.id === started[0]!.chapterId)!;
          throw RuleViolation(`"${ch.name}" is already being taught in section ${started[0]!.section}, so it cannot be removed. Rename it instead.`);
        }
        for (const d of dropped) await this.chapters.softRemove(d.id);
      }
      for (const [i, c] of input.chapters.entries()) {
        const row = c.id ? existing.find((e) => e.id === c.id)! : this.chapters.create({ classId: input.classId, subjectId: input.subjectId });
        Object.assign(row, { unitNo: c.unitNo, unitName: c.unitName, position: i + 1, name: c.name, topics: c.topics, periods: c.periods, targetMonth: c.targetMonth });
        await this.chapters.save(row);
      }
      await this.audit.record('syllabus.saved', 'Subject', input.subjectId, { classId: input.classId, chapters: input.chapters.length, removed: dropped.length });
    });
    return this.syllabus(input.classId, input.subjectId);
  }

  /** Copies another session's syllabus into this one, for every class-subject that has no chapters yet. */
  async copySyllabus(input: SyllabusCopyInput) {
    this.requireManage();
    const session = await this.session();
    const from = await this.sessions.findOneBy({ id: input.fromSessionId, schoolId: RequestContext.schoolId() });
    if (!from || from.id === session.id) throw RuleViolation('Pick another session to copy from');
    const years = Number(session.startDate.slice(0, 4)) - Number(from.startDate.slice(0, 4));
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`syllabus-copy:${session.id}`]);
      const source: SyllabusChapter[] = await m.getRepository(SyllabusChapter).find({
        where: { schoolId: RequestContext.schoolId(), sessionId: from.id, ...(input.classId ? { classId: input.classId } : {}) },
        order: { position: 'ASC' },
      });
      const here = await this.chapters.find({ where: input.classId ? { classId: input.classId } : {} });
      const filled = new Set(here.map((c) => `${c.classId}|${c.subjectId}`));
      let copied = 0;
      const subjects = new Set<string>();
      for (const c of source) {
        const key = `${c.classId}|${c.subjectId}`;
        if (filled.has(key)) continue;
        subjects.add(key);
        const target = c.targetMonth && input.shiftMonths ? shiftMonth(c.targetMonth, years) : c.targetMonth;
        await this.chapters.save(
          this.chapters.create({ classId: c.classId, subjectId: c.subjectId, unitNo: c.unitNo, unitName: c.unitName, position: c.position, name: c.name, topics: c.topics, periods: c.periods, targetMonth: target }),
        );
        copied++;
      }
      await this.audit.record('syllabus.copied', 'AcademicSession', session.id, { from: from.name, chapters: copied, subjects: subjects.size });
      return { chapters: copied, subjects: subjects.size, from: from.name };
    });
  }

  // ---- progress --------------------------------------------------------------------------------

  /** May the signed-in user update this section's progress in this subject? */
  private async canUpdate(classId: string, section: string, subjectId: string) {
    if (this.canManage()) return true;
    const staffId = RequestContext.actor().staffId;
    if (!staffId) return false;
    return this.teachers.exists({ classId, section, subjectId, staffId });
  }

  async sectionProgress(classId: string, section: string, subjectId: string) {
    await this.classInfo(classId, section);
    const chapters = await this.syllabus(classId, subjectId);
    const rows = chapters.length ? await this.progress.find({ where: { section, chapterId: In(chapters.map((c) => c.id)) } }) : [];
    const names = await this.staffNames(rows.flatMap((r) => (r.staffId ? [r.staffId] : [])));
    const assigned = await this.teachers.findOne({ classId, section, subjectId });
    const teacher = assigned ? ((await this.staffNames([assigned.staffId])).get(assigned.staffId) ?? null) : null;
    return {
      canUpdate: await this.canUpdate(classId, section, subjectId),
      teacher,
      thisMonth: todayIso().slice(0, 7),
      chapters: chapters.map((c) => {
        const p = rows.find((r) => r.chapterId === c.id);
        return {
          ...c,
          status: p?.status ?? 'NotStarted',
          startedOn: p?.startedOn ?? null,
          completedOn: p?.completedOn ?? null,
          periodsTaken: p?.periodsTaken ?? null,
          note: p?.note ?? null,
          updatedBy: p?.staffId ? (names.get(p.staffId) ?? null) : p ? 'Office' : null,
          updatedAt: p?.updatedAt.toISOString() ?? null,
        };
      }),
    };
  }

  async saveProgress(input: ProgressSaveInput) {
    const chapter = await this.chapters.get(input.chapterId);
    await this.classInfo(chapter.classId, input.section);
    if (!(await this.canUpdate(chapter.classId, input.section, chapter.subjectId))) {
      throw Forbidden('Only the subject teacher of this section, or the admin or principal, can update it');
    }
    const session = await this.session();
    const today = todayIso();
    for (const [label, d] of [['Start date', input.startedOn], ['Completion date', input.completedOn]] as const) {
      if (d && d > today) throw RuleViolation(`${label} cannot be in the future`);
      if (d && (d < session.startDate || d > session.endDate)) throw RuleViolation(`${label} must fall in ${session.name}`);
    }
    const actor = RequestContext.actor();
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`progress:${chapter.id}:${input.section}`]);
      const row = await this.progress.findOne({ chapterId: chapter.id, section: input.section });
      if (input.status === 'NotStarted') {
        if (row) await this.progress.softRemove(row.id);
      } else {
        const next = row ?? this.progress.create({ chapterId: chapter.id, classId: chapter.classId, section: input.section, subjectId: chapter.subjectId });
        const startedOn = input.startedOn !== undefined ? input.startedOn : (next.startedOn ?? today);
        const completedOn = input.status === 'Completed' ? (input.completedOn ?? next.completedOn ?? today) : null;
        if (startedOn && completedOn && completedOn < startedOn) throw RuleViolation('It cannot be completed before it was started');
        Object.assign(next, {
          status: input.status,
          startedOn,
          completedOn,
          periodsTaken: input.periodsTaken !== undefined ? input.periodsTaken : next.periodsTaken,
          note: input.note !== undefined ? input.note || null : next.note,
          staffId: actor.staffId,
          updatedBy: actor.userId,
        });
        await this.progress.save(next);
      }
      await this.audit.record('syllabus.progress', 'SyllabusChapter', chapter.id, { section: input.section, status: input.status });
      return this.sectionProgress(chapter.classId, input.section, chapter.subjectId);
    });
  }

  // ---- tracker ---------------------------------------------------------------------------------

  /**
   * One row per class, section and subject that has a syllabus: chapters done, in progress, and how
   * many should be done by now (target month passed). Teachers without academics.manage see their own.
   */
  async tracker(q: TrackerQuery) {
    const actor = RequestContext.actor();
    const mine = q.mine || !this.canManage();
    if (mine && !actor.staffId) return { thisMonth: todayIso().slice(0, 7), rows: [] };
    const thisMonth = todayIso().slice(0, 7);
    const params: unknown[] = [RequestContext.schoolId(), RequestContext.sessionId(), thisMonth];
    let filter = '';
    if (q.classId) {
      params.push(q.classId);
      filter += ` AND c.id = $${params.length}`;
    }
    if (mine) {
      params.push(actor.staffId);
      filter += ` AND st.staff_id = $${params.length}`;
    }
    const rows: Array<{
      class_id: string; label: string; sort_order: number; section: string; subject_id: string; subject: string; staff_id: string | null;
      total: number; done: number; doing: number; expected: number; periods: number | null; periods_taken: number | null; last_update: Date | null; last_completed: string | null;
    }> = await this.tx.manager().query(
      `WITH secs AS (
         SELECT c.id AS class_id, c.name || '-' || c.stream AS label, c.sort_order, s.section
         FROM classes c CROSS JOIN LATERAL jsonb_array_elements_text(c.sections) AS s(section)
         WHERE c.school_id = $1 AND c.deleted_at IS NULL
       ), chap AS (
         SELECT class_id, subject_id, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE target_month <= $3)::int AS expected, SUM(periods)::int AS periods
         FROM syllabus_chapters WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL GROUP BY class_id, subject_id
       )
       , pairs AS (
         -- A subject shows once it has chapters or a teacher (Time Table › Subject allocation), so an
         -- allocated teacher sees their classes before anyone has written the syllabus plan.
         SELECT class_id, subject_id FROM chap
         UNION
         SELECT DISTINCT class_id, subject_id FROM subject_teachers WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL
       )
       SELECT secs.class_id, secs.label, secs.sort_order, secs.section, pairs.subject_id, sub.name AS subject, st.staff_id,
              COALESCE(chap.total, 0) AS total, COALESCE(chap.expected, 0) AS expected, chap.periods,
              COUNT(p.id) FILTER (WHERE p.status = 'Completed')::int AS done,
              COUNT(p.id) FILTER (WHERE p.status = 'InProgress')::int AS doing,
              SUM(p.periods_taken)::int AS periods_taken, MAX(p.updated_at) AS last_update, MAX(p.completed_on)::text AS last_completed
       FROM secs
       JOIN pairs ON pairs.class_id = secs.class_id
       LEFT JOIN chap ON chap.class_id = pairs.class_id AND chap.subject_id = pairs.subject_id
       JOIN classes c ON c.id = secs.class_id
       JOIN subjects sub ON sub.id = pairs.subject_id AND sub.deleted_at IS NULL
       LEFT JOIN subject_teachers st ON st.school_id = $1 AND st.session_id = $2 AND st.class_id = secs.class_id AND st.section = secs.section AND st.subject_id = pairs.subject_id AND st.deleted_at IS NULL
       LEFT JOIN syllabus_progress p ON p.school_id = $1 AND p.session_id = $2 AND p.class_id = secs.class_id AND p.section = secs.section AND p.subject_id = pairs.subject_id AND p.deleted_at IS NULL
       WHERE (chap.total IS NOT NULL OR st.staff_id IS NOT NULL) ${filter}
       GROUP BY secs.class_id, secs.label, secs.sort_order, secs.section, pairs.subject_id, sub.name, st.staff_id, chap.total, chap.expected, chap.periods
       ORDER BY secs.sort_order, secs.section, sub.name`,
      params,
    );
    const names = await this.staffNames(rows.flatMap((r) => (r.staff_id ? [r.staff_id] : [])));
    return {
      thisMonth,
      rows: rows.map((r) => ({
        classId: r.class_id,
        classLabel: r.label,
        section: r.section,
        subjectId: r.subject_id,
        subject: r.subject,
        teacher: r.staff_id ? (names.get(r.staff_id) ?? null) : null,
        total: r.total,
        completed: r.done,
        inProgress: r.doing,
        expected: r.expected,
        percent: r.total ? Math.round((r.done / r.total) * 100) : 0,
        behind: Math.max(0, r.expected - r.done),
        periodsPlanned: r.periods,
        periodsTaken: r.periods_taken,
        lastUpdate: r.last_update ? new Date(r.last_update).toISOString() : null,
        lastCompleted: r.last_completed,
      })),
    };
  }
}
