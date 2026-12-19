import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Conflict, Forbidden, NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { SubjectTeacher } from '../academics/entities/academics.entities.js';
import { ClassTeacher } from '../attendance/entities/class-teacher.entity.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { Exam, ExamMark, ExamRemark, ExamSettings, ExamSubject, type ExamStatus } from './entities/exams.entities.js';
import { DEFAULT_GRADES, examOutcome, finalOutcome, ranks, type ExamOutcome, type MarkIn, type Rules } from './exams.results.js';
import type { ExamInput, MarksSaveInput, SettingsInput } from './exams.schemas.js';

/** Moves an exam may make. Draft → Open needs papers; Publish needs every mark. */
const MOVES: Record<ExamStatus, ExamStatus[]> = {
  Draft: ['Open'],
  Open: ['Draft', 'Locked'],
  Locked: ['Open', 'Published'],
  Published: ['Locked'],
};

interface RosterRow {
  studentId: string;
  section: string;
  rollNo: number | null;
  name: string;
  admissionNo: string;
  status: string;
  fatherName: string | null;
  motherName: string | null;
  dob: string;
  gender: string | null;
}

@Injectable()
export class ExamsService {
  constructor(
    @InjectScoped(Exam) private readonly exams: ScopedRepository<Exam>,
    @InjectScoped(ExamSubject) private readonly papers: ScopedRepository<ExamSubject>,
    @InjectScoped(ExamMark) private readonly marks: ScopedRepository<ExamMark>,
    @InjectScoped(ExamRemark) private readonly remarks: ScopedRepository<ExamRemark>,
    @InjectScoped(ExamSettings) private readonly settingsRepo: ScopedRepository<ExamSettings>,
    @InjectScoped(SubjectTeacher) private readonly subjectTeachers: ScopedRepository<SubjectTeacher>,
    @InjectScoped(ClassTeacher) private readonly classTeachers: ScopedRepository<ClassTeacher>,
    @InjectScoped(Subject) private readonly subjects: ScopedRepository<Subject>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  // ---- helpers ---------------------------------------------------------------------------------

  private canManage() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('exams.manage');
  }

  private requireManage() {
    if (!this.canManage()) throw Forbidden('Only the admin or principal can set up exams');
  }

  private async isSubjectTeacher(classId: string, section: string, subjectId: string) {
    const staffId = RequestContext.actor().staffId;
    return !!staffId && this.subjectTeachers.exists({ classId, section, subjectId, staffId });
  }

  private async session() {
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!s) throw RuleViolation('Pick a session first');
    return s;
  }

  private async classLabel(classId: string) {
    const c = await this.classes.get(classId);
    return { cls: c, label: `${c.name}-${c.stream}` };
  }

  private async subjectNames(ids: string[]) {
    if (!ids.length) return new Map<string, { name: string; code: string | null }>();
    const rows = await this.subjects.find({ where: { id: In([...new Set(ids)]) }, withDeleted: true });
    return new Map(rows.map((s) => [s.id, { name: s.name, code: s.code }]));
  }

  async rules(): Promise<Rules & { showRank: boolean; saved: boolean }> {
    const s = await this.settingsRepo.findOne({});
    if (!s) return { passPercent: 33, compartmentMax: 2, grades: DEFAULT_GRADES, showRank: true, saved: false };
    return { passPercent: s.passPercent, compartmentMax: s.compartmentMax, grades: s.grades.length ? s.grades : DEFAULT_GRADES, showRank: s.showRank, saved: true };
  }

  /** Students enrolled in a class (optionally one section) this session, roll order. */
  async roster(classId: string, section?: string, studentIds?: string[]): Promise<RosterRow[]> {
    const params: unknown[] = [RequestContext.schoolId(), RequestContext.sessionId(), classId];
    let extra = '';
    if (section) {
      params.push(section);
      extra += ` AND e.section = $${params.length}`;
    }
    if (studentIds) {
      params.push(studentIds);
      extra += ` AND e.student_id = ANY($${params.length}::uuid[])`;
    }
    const rows: Array<Record<string, string | number | null>> = await this.tx.manager().query(
      `SELECT e.student_id, e.section, e.roll_no, s.first_name, s.middle_name, s.last_name, s.admission_no, s.status, s.father_name, s.mother_name, s.dob::text AS dob, s.gender
       FROM enrolments e JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
       WHERE e.school_id = $1 AND e.session_id = $2 AND e.class_id = $3 AND e.deleted_at IS NULL ${extra}
       ORDER BY e.section, e.roll_no NULLS LAST, s.first_name, s.last_name`,
      params,
    );
    return rows.map((r) => ({
      studentId: r.student_id as string,
      section: r.section as string,
      rollNo: r.roll_no as number | null,
      name: fullName(r.first_name as string, r.middle_name as string | null, r.last_name as string | null),
      admissionNo: r.admission_no as string,
      status: r.status as string,
      fatherName: r.father_name as string | null,
      motherName: r.mother_name as string | null,
      dob: r.dob as string,
      gender: r.gender as string | null,
    }));
  }

  private async getExam(id: string) {
    const exam = await this.exams.get(id);
    const papers = await this.papers.find({ where: { examId: id }, order: { position: 'ASC' } });
    return { exam, papers };
  }

  // ---- settings --------------------------------------------------------------------------------

  async settings() {
    return this.rules();
  }

  async saveSettings(input: SettingsInput) {
    this.requireManage();
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam-settings:${RequestContext.sessionId()}`]);
      const row = (await this.settingsRepo.findOne({})) ?? this.settingsRepo.create({});
      Object.assign(row, { ...input, grades: [...input.grades].sort((a, b) => b.min - a.min) });
      await this.settingsRepo.save(row);
      await this.audit.record('exam-settings.saved', 'AcademicSession', RequestContext.sessionId(), input);
    });
    return this.rules();
  }

  // ---- exams -----------------------------------------------------------------------------------

  async list(q: { classId?: string; status?: ExamStatus }) {
    const where: Record<string, unknown> = {};
    if (q.classId) where.classId = q.classId;
    if (q.status) where.status = q.status;
    const rows = await this.exams.find({ where, order: { startDate: 'ASC', createdAt: 'ASC' } });
    if (!rows.length) return [];
    const ids = rows.map((e) => e.id);
    const stats: Array<{ exam_id: string; papers: number; entered: number; expected: number }> = await this.tx.manager().query(
      `SELECT x.id AS exam_id,
              (SELECT COUNT(*) FROM exam_subjects p WHERE p.exam_id = x.id AND p.deleted_at IS NULL)::int AS papers,
              (SELECT COUNT(*) FROM exam_marks k WHERE k.exam_id = x.id AND k.deleted_at IS NULL)::int AS entered,
              ((SELECT COUNT(*) FROM exam_subjects p WHERE p.exam_id = x.id AND p.deleted_at IS NULL) *
               (SELECT COUNT(*) FROM enrolments e JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
                 WHERE e.school_id = x.school_id AND e.session_id = x.session_id AND e.class_id = x.class_id AND e.deleted_at IS NULL
                   AND x.sections ? e.section AND s.status <> 'Left'))::int AS expected
       FROM exams x WHERE x.id = ANY($1::uuid[])`,
      [ids],
    );
    const classRows = await this.classes.find({ withDeleted: true });
    const label = new Map(classRows.map((c) => [c.id, { label: `${c.name}-${c.stream}`, sort: c.sortOrder }]));
    return rows
      .map((e) => {
        const s = stats.find((x) => x.exam_id === e.id)!;
        return {
          id: e.id,
          name: e.name,
          kind: e.kind,
          classId: e.classId,
          classLabel: label.get(e.classId)?.label ?? '',
          classSort: label.get(e.classId)?.sort ?? 0,
          sections: e.sections,
          startDate: e.startDate,
          endDate: e.endDate,
          status: e.status,
          weight: e.weight,
          papers: s.papers,
          marksEntered: s.entered,
          marksExpected: s.expected,
        };
      })
      .sort((a, b) => a.classSort - b.classSort || (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  }

  async detail(id: string) {
    const { exam, papers } = await this.getExam(id);
    const { label } = await this.classLabel(exam.classId);
    const names = await this.subjectNames(papers.map((p) => p.subjectId));
    const counts: Array<{ exam_subject_id: string; section: string; n: number }> = await this.tx.manager().query(
      `SELECT exam_subject_id, section, COUNT(*)::int AS n FROM exam_marks WHERE exam_id = $1 AND deleted_at IS NULL GROUP BY 1, 2`,
      [id],
    );
    const roster = await this.roster(exam.classId);
    const strength = (section: string) => roster.filter((r) => r.section === section && r.status !== 'Left').length;
    const teachers = await this.subjectTeachers.find({ where: { classId: exam.classId } });
    const staffIds = [...new Set(teachers.map((t) => t.staffId))];
    const staffNames: Array<{ id: string; first_name: string; middle_name: string | null; last_name: string | null }> = staffIds.length
      ? await this.tx.manager().query(`SELECT id, first_name, middle_name, last_name FROM staff WHERE id = ANY($1::uuid[])`, [staffIds])
      : [];
    const staffName = new Map(staffNames.map((s) => [s.id, fullName(s.first_name, s.middle_name, s.last_name)]));
    const myStaff = RequestContext.actor().staffId;
    const manage = this.canManage();
    return {
      id: exam.id,
      name: exam.name,
      kind: exam.kind,
      classId: exam.classId,
      classLabel: label,
      sections: exam.sections,
      startDate: exam.startDate,
      endDate: exam.endDate,
      status: exam.status,
      weight: exam.weight,
      note: exam.note,
      canManage: manage,
      moves: manage ? MOVES[exam.status] : [],
      subjects: papers.map((p) => ({
        id: p.id,
        subjectId: p.subjectId,
        subjectName: names.get(p.subjectId)?.name ?? '',
        maxTheory: p.maxTheory,
        maxPractical: p.maxPractical,
        passMarks: p.passMarks,
        examDate: p.examDate,
        startTime: p.startTime,
        endTime: p.endTime,
        sections: exam.sections.map((section) => {
          const t = teachers.find((x) => x.section === section && x.subjectId === p.subjectId);
          return {
            section,
            entered: counts.find((c) => c.exam_subject_id === p.id && c.section === section)?.n ?? 0,
            students: strength(section),
            teacher: t ? (staffName.get(t.staffId) ?? null) : null,
            canEnter: exam.status === 'Open' && (manage || (!!myStaff && t?.staffId === myStaff)),
          };
        }),
      })),
    };
  }

  private async validate(input: ExamInput) {
    const { cls, label } = await this.classLabel(input.classId);
    const bad = input.sections.filter((s) => !cls.sections.includes(s));
    if (bad.length) throw RuleViolation(`${label} has no section ${bad.join(', ')}`);
    const subjects = await this.subjects.find({ where: { id: In(input.subjects.map((s) => s.subjectId)) } });
    for (const s of input.subjects) {
      const subj = subjects.find((x) => x.id === s.subjectId);
      if (!subj) throw RuleViolation('One of the subjects was not found');
      if (subj.classIds.length && !subj.classIds.includes(input.classId)) throw RuleViolation(`${subj.name} is not taught in ${label}`);
    }
    const session = await this.session();
    for (const d of [input.startDate, input.endDate, ...input.subjects.map((s) => s.examDate)]) {
      if (d && (d < session.startDate || d > session.endDate)) throw RuleViolation(`Exam dates must fall in ${session.name}`);
    }
    // One paper a day: a class sits only one paper of an exam on any date.
    const dated = input.subjects.filter((s) => s.examDate).map((s) => s.examDate!);
    const twice = dated.find((d, i) => dated.indexOf(d) !== i);
    if (twice) throw RuleViolation(`Two papers are on ${twice}. A class sits one paper a day.`);
    return label;
  }

  private async assertNameFree(classId: string, name: string, exceptId?: string) {
    const clash = await this.tx
      .manager()
      .query(
        `SELECT id FROM exams WHERE school_id = $1 AND session_id = $2 AND class_id = $3 AND lower(name) = lower($4) AND deleted_at IS NULL AND ($5::uuid IS NULL OR id <> $5)`,
        [RequestContext.schoolId(), RequestContext.sessionId(), classId, name, exceptId ?? null],
      );
    if (clash.length) throw Conflict(`This class already has an exam called "${name}"`);
  }

  async create(input: ExamInput) {
    this.requireManage();
    await this.validate(input);
    const id = await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam:${RequestContext.sessionId()}:${input.classId}`]);
      await this.assertNameFree(input.classId, input.name);
      const exam = await this.exams.save(
        this.exams.create({ name: input.name, kind: input.kind, classId: input.classId, sections: input.sections, startDate: input.startDate, endDate: input.endDate, weight: input.weight, note: input.note, status: 'Draft' }),
      );
      await this.papers.saveMany(input.subjects.map((s, i) => this.papers.create({ ...s, examId: exam.id, position: i + 1 })));
      await this.audit.record('exam.created', 'Exam', exam.id, { name: input.name, classId: input.classId, papers: input.subjects.length });
      return exam.id;
    });
    return this.detail(id);
  }

  async update(id: string, input: ExamInput) {
    this.requireManage();
    await this.validate(input);
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam-edit:${id}`]);
      const { exam, papers } = await this.getExam(id);
      if (exam.status !== 'Draft' && exam.status !== 'Open') throw RuleViolation(`The exam is ${exam.status}. Open it again to change its setup.`);
      const entered: Array<{ subject_id: string; section: string; max_t: number | null; max_p: number | null }> = await m.query(
        `SELECT subject_id, section, MAX(theory)::float AS max_t, MAX(practical)::float AS max_p FROM exam_marks WHERE exam_id = $1 AND deleted_at IS NULL GROUP BY 1, 2`,
        [id],
      );
      if (entered.length && input.classId !== exam.classId) throw RuleViolation('Marks are already entered, so the class cannot change');
      const lostSection = entered.find((e) => !input.sections.includes(e.section));
      if (lostSection) throw RuleViolation(`Section ${lostSection.section} already has marks, so it cannot be removed`);
      const names = await this.subjectNames(papers.map((p) => p.subjectId));
      for (const e of entered) {
        const next = input.subjects.find((s) => s.subjectId === e.subject_id);
        const name = names.get(e.subject_id)?.name ?? 'A subject';
        if (!next) throw RuleViolation(`${name} already has marks, so it cannot be removed`);
        const maxT = Math.max(...entered.filter((x) => x.subject_id === e.subject_id).map((x) => x.max_t ?? 0));
        const maxP = Math.max(...entered.filter((x) => x.subject_id === e.subject_id).map((x) => x.max_p ?? 0));
        if (maxT > next.maxTheory || maxP > next.maxPractical) throw RuleViolation(`${name}: a student already has more marks than the new maximum`);
      }
      if (input.name.toLowerCase() !== exam.name.toLowerCase() || input.classId !== exam.classId) await this.assertNameFree(input.classId, input.name, id);
      Object.assign(exam, { name: input.name, kind: input.kind, classId: input.classId, sections: input.sections, startDate: input.startDate, endDate: input.endDate, weight: input.weight, note: input.note });
      await this.exams.save(exam);
      for (const p of papers) if (!input.subjects.some((s) => s.subjectId === p.subjectId)) await this.papers.softRemove(p.id);
      for (const [i, s] of input.subjects.entries()) {
        const row = papers.find((p) => p.subjectId === s.subjectId) ?? this.papers.create({ examId: id, subjectId: s.subjectId });
        Object.assign(row, { maxTheory: s.maxTheory, maxPractical: s.maxPractical, passMarks: s.passMarks, examDate: s.examDate, startTime: s.startTime, endTime: s.endTime, position: i + 1 });
        await this.papers.save(row);
      }
      await this.audit.record('exam.updated', 'Exam', id, { name: input.name, papers: input.subjects.length });
    });
    return this.detail(id);
  }

  async setStatus(id: string, status: ExamStatus) {
    this.requireManage();
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam-edit:${id}`]);
      const { exam, papers } = await this.getExam(id);
      if (exam.status === status) return;
      if (!MOVES[exam.status].includes(status)) throw RuleViolation(`A ${exam.status} exam cannot be made ${status}`);
      if (status === 'Open' && !papers.length) throw RuleViolation('Add at least one subject first');
      if (status === 'Draft' && (await this.marks.count({ examId: id }))) throw RuleViolation('Marks are already entered, so it cannot go back to Draft');
      if (status === 'Published') {
        const missing = await this.missingMarks(exam, papers);
        if (missing) throw RuleViolation(`${missing} marks are still missing. Enter them (or mark the student absent) before publishing.`);
      }
      exam.status = status;
      await this.exams.save(exam);
      await this.audit.record('exam.status', 'Exam', id, { status });
    });
    return this.detail(id);
  }

  private async missingMarks(exam: Exam, papers: ExamSubject[]) {
    const roster = (await this.roster(exam.classId)).filter((r) => exam.sections.includes(r.section) && r.status !== 'Left');
    const marks = await this.marks.find({ where: { examId: exam.id } });
    let missing = 0;
    for (const r of roster) {
      for (const p of papers) {
        const k = marks.find((x) => x.examSubjectId === p.id && x.studentId === r.studentId);
        if (!k || (!k.absent && ((p.maxTheory > 0 && k.theory == null) || (p.maxPractical > 0 && k.practical == null)))) missing++;
      }
    }
    return missing;
  }

  async remove(id: string) {
    this.requireManage();
    await this.tx.run(async () => {
      const { exam, papers } = await this.getExam(id);
      if (await this.marks.count({ examId: id })) throw RuleViolation('This exam has marks, so it cannot be deleted');
      for (const p of papers) await this.papers.softRemove(p.id);
      await this.exams.softRemove(exam.id);
      await this.audit.record('exam.deleted', 'Exam', id, { name: exam.name });
    });
  }

  /** Copies an exam's setup (name, dates, weight, the papers the class studies) to other classes as Drafts. */
  async copy(id: string, toClassIds: string[], name?: string) {
    this.requireManage();
    const { exam, papers } = await this.getExam(id);
    const allSubjects = await this.subjects.find({ where: { id: In(papers.map((p) => p.subjectId)) } });
    const made: Array<{ classLabel: string; papers: number; skipped: number }> = [];
    await this.tx.run(async (m) => {
      for (const classId of new Set(toClassIds)) {
        if (classId === exam.classId && !name) continue;
        const { cls, label } = await this.classLabel(classId);
        await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam:${RequestContext.sessionId()}:${classId}`]);
        await this.assertNameFree(classId, name ?? exam.name);
        const fits = papers.filter((p) => {
          const s = allSubjects.find((x) => x.id === p.subjectId);
          return s && (!s.classIds.length || s.classIds.includes(classId));
        });
        if (!fits.length) throw RuleViolation(`${label} studies none of these subjects`);
        const copy = await this.exams.save(
          this.exams.create({ name: name ?? exam.name, kind: exam.kind, classId, sections: cls.sections, startDate: exam.startDate, endDate: exam.endDate, weight: exam.weight, note: exam.note, status: 'Draft' }),
        );
        await this.papers.saveMany(
          fits.map((p, i) => this.papers.create({ examId: copy.id, subjectId: p.subjectId, maxTheory: p.maxTheory, maxPractical: p.maxPractical, passMarks: p.passMarks, examDate: p.examDate, startTime: p.startTime, endTime: p.endTime, position: i + 1 })),
        );
        made.push({ classLabel: label, papers: fits.length, skipped: papers.length - fits.length });
      }
      await this.audit.record('exam.copied', 'Exam', id, { to: made.map((x) => x.classLabel) });
    });
    return { created: made };
  }

  // ---- marks -----------------------------------------------------------------------------------

  async sheet(id: string, section: string, subjectId: string) {
    const { exam, papers } = await this.getExam(id);
    if (!exam.sections.includes(section)) throw RuleViolation(`This exam is not for section ${section}`);
    const paper = papers.find((p) => p.subjectId === subjectId);
    if (!paper) throw NotFound('Subject of this exam');
    const roster = await this.roster(exam.classId, section);
    const marks = await this.marks.find({ where: { examSubjectId: paper.id, section } });
    const canEdit = exam.status === 'Open' && (this.canManage() || (await this.isSubjectTeacher(exam.classId, section, subjectId)));
    const { label } = await this.classLabel(exam.classId);
    const names = await this.subjectNames([subjectId]);
    const rules = await this.rules();
    return {
      exam: { id: exam.id, name: exam.name, status: exam.status, classLabel: label, section },
      paper: {
        subjectId,
        subjectName: names.get(subjectId)?.name ?? '',
        maxTheory: paper.maxTheory,
        maxPractical: paper.maxPractical,
        passMarks: paper.passMarks ?? Math.round(((paper.maxTheory + paper.maxPractical) * rules.passPercent) / 100 * 100) / 100,
      },
      canEdit,
      rows: roster
        .filter((r) => r.status !== 'Left' || marks.some((k) => k.studentId === r.studentId))
        .map((r) => {
          const k = marks.find((x) => x.studentId === r.studentId);
          return { studentId: r.studentId, rollNo: r.rollNo, name: r.name, admissionNo: r.admissionNo, status: r.status, theory: k?.theory ?? null, practical: k?.practical ?? null, absent: k?.absent ?? false };
        }),
    };
  }

  async saveMarks(id: string, input: MarksSaveInput) {
    const actor = RequestContext.actor();
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`exam-edit:${id}`]);
      const { exam, papers } = await this.getExam(id);
      if (exam.status !== 'Open') throw RuleViolation(exam.status === 'Draft' ? 'Marks entry is not open yet' : `The exam is ${exam.status}: marks can no longer change`);
      if (!exam.sections.includes(input.section)) throw RuleViolation(`This exam is not for section ${input.section}`);
      const paper = papers.find((p) => p.subjectId === input.subjectId);
      if (!paper) throw NotFound('Subject of this exam');
      if (!this.canManage() && !(await this.isSubjectTeacher(exam.classId, input.section, input.subjectId))) {
        throw Forbidden('Only the subject teacher of this section, or the admin or principal, can enter these marks');
      }
      const roster = new Set((await this.roster(exam.classId, input.section)).map((r) => r.studentId));
      const details: Array<{ row: number; message: string }> = [];
      input.rows.forEach((r, i) => {
        if (!roster.has(r.studentId)) details.push({ row: i + 1, message: 'Student is not in this section' });
        if (r.absent) return;
        if (r.theory != null && r.theory > paper.maxTheory) details.push({ row: i + 1, message: `Theory is more than ${paper.maxTheory}` });
        if (r.practical != null && r.practical > paper.maxPractical) details.push({ row: i + 1, message: `Practical is more than ${paper.maxPractical}` });
        if (paper.maxTheory === 0 && r.theory) details.push({ row: i + 1, message: 'This subject has no theory marks' });
      });
      if (details.length) throw RuleViolation(`${details.length} row(s) need fixing: ${details[0]!.message} (row ${details[0]!.row})`, details);
      const existing = await this.marks.find({ where: { examSubjectId: paper.id, section: input.section } });
      let saved = 0;
      let cleared = 0;
      for (const r of input.rows) {
        const row = existing.find((k) => k.studentId === r.studentId);
        const empty = !r.absent && r.theory == null && r.practical == null;
        if (empty) {
          if (row) {
            await this.marks.softRemove(row.id);
            cleared++;
          }
          continue;
        }
        const next = row ?? this.marks.create({ examId: id, examSubjectId: paper.id, subjectId: paper.subjectId, studentId: r.studentId, classId: exam.classId, section: input.section });
        const theory = r.absent ? null : r.theory;
        const practical = r.absent ? null : r.practical;
        if (row && row.theory === theory && row.practical === practical && row.absent === r.absent) continue;
        Object.assign(next, { theory, practical, absent: r.absent, enteredBy: actor.userId });
        await this.marks.save(next);
        saved++;
      }
      await this.audit.record('exam.marks', 'Exam', id, { section: input.section, subjectId: input.subjectId, saved, cleared });
      return { saved, cleared };
    });
  }

  /** Papers the signed-in teacher enters marks for, in exams that are open or done. */
  async myPapers() {
    const staffId = RequestContext.actor().staffId;
    if (!staffId) return [];
    const mine = await this.subjectTeachers.find({ where: { staffId } });
    if (!mine.length) return [];
    const exams = await this.exams.find({ where: { classId: In([...new Set(mine.map((t) => t.classId))]), status: In(['Open', 'Locked', 'Published']) } });
    if (!exams.length) return [];
    const papers = await this.papers.find({ where: { examId: In(exams.map((e) => e.id)) } });
    const counts: Array<{ exam_subject_id: string; section: string; n: number }> = await this.tx
      .manager()
      .query(`SELECT exam_subject_id, section, COUNT(*)::int AS n FROM exam_marks WHERE exam_id = ANY($1::uuid[]) AND deleted_at IS NULL GROUP BY 1, 2`, [exams.map((e) => e.id)]);
    const names = await this.subjectNames(papers.map((p) => p.subjectId));
    const classRows = await this.classes.find({ withDeleted: true });
    const out = [];
    for (const t of mine) {
      for (const e of exams.filter((x) => x.classId === t.classId && x.sections.includes(t.section))) {
        const p = papers.find((x) => x.examId === e.id && x.subjectId === t.subjectId);
        if (!p) continue;
        const c = classRows.find((x) => x.id === e.classId);
        const strength = (await this.roster(e.classId, t.section)).filter((r) => r.status !== 'Left').length;
        out.push({
          examId: e.id,
          examName: e.name,
          status: e.status,
          classLabel: c ? `${c.name}-${c.stream}` : '',
          section: t.section,
          subjectId: t.subjectId,
          subjectName: names.get(t.subjectId)?.name ?? '',
          examDate: p.examDate,
          entered: counts.find((x) => x.exam_subject_id === p.id && x.section === t.section)?.n ?? 0,
          students: strength,
        });
      }
    }
    return out.sort((a, b) => (a.status === 'Open' ? 0 : 1) - (b.status === 'Open' ? 0 : 1) || a.classLabel.localeCompare(b.classLabel) || a.examName.localeCompare(b.examName));
  }

  // ---- results ---------------------------------------------------------------------------------

  /** Outcomes of every student of a class in each exam (only exams with papers). */
  private async outcomes(classId: string, rules: Rules, studentIds?: string[]) {
    const exams = await this.exams.find({ where: { classId }, order: { startDate: 'ASC', createdAt: 'ASC' } });
    const papers = exams.length ? await this.papers.find({ where: { examId: In(exams.map((e) => e.id)) }, order: { position: 'ASC' } }) : [];
    const marks = exams.length ? await this.marks.find({ where: { examId: In(exams.map((e) => e.id)), ...(studentIds ? { studentId: In(studentIds) } : {}) }, take: 100_000 }) : [];
    const per = new Map<string, Map<string, ExamOutcome>>(); // examId → studentId → outcome
    const roster = await this.roster(classId, undefined, studentIds);
    for (const e of exams) {
      const ps = papers.filter((p) => p.examId === e.id);
      const map = new Map<string, ExamOutcome>();
      for (const r of roster) {
        if (!e.sections.includes(r.section)) continue;
        const mine = new Map<string, MarkIn>(marks.filter((k) => k.examId === e.id && k.studentId === r.studentId).map((k) => [k.subjectId, k]));
        map.set(r.studentId, examOutcome(ps, mine, rules));
      }
      per.set(e.id, map);
    }
    return { exams, papers, per, roster };
  }

  async results(q: { classId: string; section?: string; examId?: string }) {
    const rules = await this.rules();
    const { exams, papers, per, roster } = await this.outcomes(q.classId, rules);
    const { label } = await this.classLabel(q.classId);
    const names = await this.subjectNames(papers.map((p) => p.subjectId));
    const visible = roster.filter((r) => r.status !== 'Left');
    let rows: Array<{ studentId: string; section: string; percent: number | null; result: string; [k: string]: unknown }>;
    let columns: Array<{ subjectId: string; subjectName: string; max: number | null }>;
    if (q.examId) {
      const exam = exams.find((e) => e.id === q.examId);
      if (!exam) throw NotFound('Exam');
      const ps = papers.filter((p) => p.examId === exam.id);
      columns = ps.map((p) => ({ subjectId: p.subjectId, subjectName: names.get(p.subjectId)?.name ?? '', max: p.maxTheory + p.maxPractical }));
      rows = visible
        .filter((r) => per.get(exam.id)!.has(r.studentId))
        .map((r) => {
          const o = per.get(exam.id)!.get(r.studentId)!;
          return { ...r, percent: o.percent, obtained: o.obtained, max: o.max, grade: o.grade, result: o.result, failed: o.failedSubjects.map((s) => names.get(s)?.name ?? ''), cells: o.papers.map((p) => (p.absent ? 'AB' : p.obtained)) };
        });
    } else {
      const counted = exams.filter((e) => e.weight > 0);
      const subjectIds = [...new Set(papers.filter((p) => counted.some((e) => e.id === p.examId)).map((p) => p.subjectId))];
      columns = subjectIds.map((s) => ({ subjectId: s, subjectName: names.get(s)?.name ?? '', max: null }));
      rows = visible.map((r) => {
        const f = finalOutcome(
          counted.filter((e) => per.get(e.id)!.has(r.studentId)).map((e) => ({ weight: e.weight, pending: e.status !== 'Locked' && e.status !== 'Published', outcome: per.get(e.id)!.get(r.studentId)! })),
          rules,
        );
        return { ...r, percent: f.percent, grade: f.grade, result: f.result, failed: f.failedSubjects.map((s) => names.get(s)?.name ?? ''), cells: subjectIds.map((s) => f.subjects.find((x) => x.subjectId === s)?.percent ?? null) };
      });
    }
    const rank = ranks(rows.map((r) => ({ key: r.studentId, percent: r.percent })));
    const shown = rows.filter((r) => !q.section || r.section === q.section).map((r) => ({ ...r, rank: rules.showRank ? (rank.get(r.studentId) ?? null) : null }));
    const exam = q.examId ? exams.find((e) => e.id === q.examId)! : null;
    return {
      classLabel: label,
      exam: exam ? { id: exam.id, name: exam.name, status: exam.status } : null,
      finalExams: exams.filter((e) => e.weight > 0).map((e) => ({ id: e.id, name: e.name, weight: e.weight, status: e.status })),
      exams: exams.map((e) => ({ id: e.id, name: e.name, status: e.status, weight: e.weight })),
      columns,
      rules: { passPercent: rules.passPercent, compartmentMax: rules.compartmentMax, showRank: rules.showRank },
      summary: {
        students: shown.length,
        pass: shown.filter((r) => r.result === 'Pass').length,
        compartment: shown.filter((r) => r.result === 'Compartment').length,
        fail: shown.filter((r) => r.result === 'Fail').length,
        pending: shown.filter((r) => r.result === 'Pending').length,
      },
      rows: shown,
    };
  }

  /** Final result of each student of a class (for promotion and certificates). Only Published exams count as final. */
  async finalResults(classId: string, studentIds?: string[]) {
    const rules = await this.rules();
    const { exams, per } = await this.outcomes(classId, rules, studentIds);
    const counted = exams.filter((e) => e.weight > 0);
    const out = new Map<string, { result: string; percent: number | null; grade: string | null }>();
    const ids = new Set<string>();
    for (const map of per.values()) for (const id of map.keys()) ids.add(id);
    for (const id of ids) {
      const f = finalOutcome(
        counted.filter((e) => per.get(e.id)!.has(id)).map((e) => ({ weight: e.weight, pending: e.status !== 'Published', outcome: per.get(e.id)!.get(id)! })),
        rules,
      );
      out.set(id, { result: f.result, percent: f.percent, grade: f.grade });
    }
    return out;
  }

  async reportCard(studentId: string) {
    const enrol: Array<{ class_id: string; section: string; roll_no: number | null }> = await this.tx
      .manager()
      .query(`SELECT class_id, section, roll_no FROM enrolments WHERE school_id = $1 AND session_id = $2 AND student_id = $3 AND deleted_at IS NULL`, [
        RequestContext.schoolId(),
        RequestContext.sessionId(),
        studentId,
      ]);
    if (!enrol.length) throw NotFound('Student in this session');
    const { class_id: classId, section } = enrol[0]!;
    const rules = await this.rules();
    const { exams, papers, per, roster } = await this.outcomes(classId, rules);
    const me = roster.find((r) => r.studentId === studentId)!;
    const names = await this.subjectNames(papers.map((p) => p.subjectId));
    const { label } = await this.classLabel(classId);
    const done = exams.filter((e) => (e.status === 'Locked' || e.status === 'Published') && e.sections.includes(section));
    const remarks = done.length ? await this.remarks.find({ where: { studentId, examId: In(done.map((e) => e.id)) } }) : [];
    const att: Array<{ present: number; total: number }> = await this.tx.manager().query(
      `SELECT COUNT(*) FILTER (WHERE status = 'P')::int AS present, COUNT(*) FILTER (WHERE status <> 'H')::int AS total
       FROM attendance_marks WHERE school_id = $1 AND session_id = $2 AND student_id = $3 AND deleted_at IS NULL`,
      [RequestContext.schoolId(), RequestContext.sessionId(), studentId],
    );
    const session = await this.session();
    const examRanks = new Map(
      done.map((e) => [e.id, ranks([...per.get(e.id)!.entries()].filter(([id]) => roster.find((r) => r.studentId === id)?.status !== 'Left').map(([key, o]) => ({ key, percent: o.percent })))]),
    );
    const counted = exams.filter((e) => e.weight > 0);
    const final = finalOutcome(
      counted.filter((e) => per.get(e.id)!.has(studentId)).map((e) => ({ weight: e.weight, pending: e.status !== 'Locked' && e.status !== 'Published', outcome: per.get(e.id)!.get(studentId)! })),
      rules,
    );
    return {
      session: session.name,
      student: { ...me, classLabel: label, section, classId },
      attendance: att[0] ?? { present: 0, total: 0 },
      rules: { passPercent: rules.passPercent, grades: rules.grades, showRank: rules.showRank },
      exams: done.map((e) => {
        const o = per.get(e.id)!.get(studentId)!;
        return {
          id: e.id,
          name: e.name,
          kind: e.kind,
          status: e.status,
          weight: e.weight,
          obtained: o.obtained,
          max: o.max,
          percent: o.percent,
          grade: o.grade,
          result: o.result,
          rank: rules.showRank ? (examRanks.get(e.id)!.get(studentId) ?? null) : null,
          remark: remarks.find((r) => r.examId === e.id)?.remark ?? null,
          papers: o.papers.map((p) => ({ ...p, subjectName: names.get(p.subjectId)?.name ?? '', maxTheory: papers.find((x) => x.examId === e.id && x.subjectId === p.subjectId)!.maxTheory, maxPractical: papers.find((x) => x.examId === e.id && x.subjectId === p.subjectId)!.maxPractical })),
        };
      }),
      final: counted.length
        ? { ...final, subjects: final.subjects.map((s) => ({ ...s, subjectName: names.get(s.subjectId)?.name ?? '' })), failedSubjects: final.failedSubjects.map((s) => names.get(s)?.name ?? ''), exams: counted.map((e) => ({ name: e.name, weight: e.weight, status: e.status })) }
        : null,
    };
  }

  // ---- remarks ---------------------------------------------------------------------------------

  async getRemarks(id: string, section: string) {
    const { exam } = await this.getExam(id);
    const roster = (await this.roster(exam.classId, section)).filter((r) => r.status !== 'Left');
    const rows = await this.remarks.find({ where: { examId: id, studentId: In(roster.map((r) => r.studentId).concat('00000000-0000-0000-0000-000000000000')) } });
    return {
      canEdit: exam.status !== 'Published' && (await this.canRemark(exam.classId, section)),
      rows: roster.map((r) => ({ studentId: r.studentId, rollNo: r.rollNo, name: r.name, remark: rows.find((x) => x.studentId === r.studentId)?.remark ?? '' })),
    };
  }

  private async canRemark(classId: string, section: string) {
    if (this.canManage()) return true;
    const staffId = RequestContext.actor().staffId;
    return !!staffId && this.classTeachers.exists({ classId, section, staffId });
  }

  async saveRemarks(id: string, section: string, items: Array<{ studentId: string; remark: string }>) {
    const { exam } = await this.getExam(id);
    if (exam.status === 'Published') throw RuleViolation('The result is published. Unpublish it to change remarks.');
    if (!(await this.canRemark(exam.classId, section))) throw Forbidden('Only the class teacher, or the admin or principal, can write remarks');
    const roster = new Set((await this.roster(exam.classId, section)).map((r) => r.studentId));
    if (items.some((i) => !roster.has(i.studentId))) throw RuleViolation('A student is not in this section');
    await this.tx.run(async () => {
      const existing = await this.remarks.find({ where: { examId: id, studentId: In(items.map((i) => i.studentId).concat('00000000-0000-0000-0000-000000000000')) } });
      for (const it of items) {
        const row = existing.find((r) => r.studentId === it.studentId);
        if (!it.remark) {
          if (row) await this.remarks.softRemove(row.id);
        } else if (!row || row.remark !== it.remark) {
          const next = row ?? this.remarks.create({ examId: id, studentId: it.studentId });
          next.remark = it.remark;
          await this.remarks.save(next);
        }
      }
      await this.audit.record('exam.remarks', 'Exam', id, { section, count: items.length });
    });
    return this.getRemarks(id, section);
  }
}
