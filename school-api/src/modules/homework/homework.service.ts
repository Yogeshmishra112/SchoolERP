import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { addDays } from '../../common/utils/dates.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { localToday } from '../attendance/attendance.rules.js';
import { AttachmentsService } from '../communication/attachments.service.js';
import { MessagingService } from '../communication/messaging.service.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { Homework, HomeworkCheckRow } from './entities/homework.entities.js';
import type { ChecksSaveInput, HomeworkInput, HomeworkListQuery, NotifyInput, SummaryQuery } from './homework.schemas.js';

const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Homework per section and subject, checked student by student, and sent to families. */
@Injectable()
export class HomeworkService {
  constructor(
    @InjectScoped(Homework) private readonly homework: ScopedRepository<Homework>,
    @InjectScoped(HomeworkCheckRow) private readonly checks: ScopedRepository<HomeworkCheckRow>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectScoped(Subject) private readonly subjects: ScopedRepository<Subject>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly files: AttachmentsService,
    private readonly messaging: MessagingService,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  private q<T = Record<string, unknown>>(sql: string, params: unknown[]): Promise<T[]> {
    return this.homework.repo.manager.query(sql, params);
  }

  private canView() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('academics.view') || a.permissions.has('academics.manage');
  }

  private canManage() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('academics.manage');
  }

  private requireView() {
    if (!this.canView()) throw Forbidden();
  }

  /** Sections and subjects I teach, and sections I am class teacher of. */
  private async myTeaching() {
    const staffId = RequestContext.actor().staffId;
    if (!staffId) return { subjects: new Set<string>(), sections: new Set<string>() };
    const params = [RequestContext.schoolId(), RequestContext.sessionId(), staffId];
    const [subj, cls] = await Promise.all([
      this.q<{ class_id: string; section: string; subject_id: string }>('SELECT class_id, section, subject_id FROM subject_teachers WHERE school_id = $1 AND session_id = $2 AND staff_id = $3 AND deleted_at IS NULL', params),
      this.q<{ class_id: string; section: string }>('SELECT class_id, section FROM class_teachers WHERE school_id = $1 AND session_id = $2 AND staff_id = $3 AND deleted_at IS NULL', params),
    ]);
    return { subjects: new Set(subj.map((r) => `${r.class_id}|${r.section}|${r.subject_id}`)), sections: new Set(cls.map((r) => `${r.class_id}|${r.section}`)) };
  }

  /** The admin/principal, the subject's teacher in that section, or the section's class teacher. */
  private async canSet(classId: string, section: string, subjectId: string, mine?: Awaited<ReturnType<HomeworkService['myTeaching']>>) {
    if (this.canManage()) return true;
    const t = mine ?? (await this.myTeaching());
    return t.subjects.has(`${classId}|${section}|${subjectId}`) || t.sections.has(`${classId}|${section}`);
  }

  private async canChange(h: Homework, mine?: Awaited<ReturnType<HomeworkService['myTeaching']>>) {
    if (this.canManage()) return true;
    const me = RequestContext.actor().staffId;
    return (!!me && h.staffId === me) || (await this.canSet(h.classId, h.section, h.subjectId, mine));
  }

  private async check(input: HomeworkInput) {
    const cls = await this.classes.get(input.classId);
    if (!cls.sections.includes(input.section)) throw RuleViolation(`${cls.name}-${cls.stream} has no section ${input.section}`);
    const subject = await this.subjects.get(input.subjectId);
    if (subject.classIds.length && !subject.classIds.includes(input.classId)) throw RuleViolation(`${subject.name} is not taught in ${cls.name}-${cls.stream}`);
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (s && (input.assignedOn < s.startDate || input.dueOn > s.endDate)) throw RuleViolation(`Dates must be inside session ${s.name} (${s.startDate} to ${s.endDate})`);
    if (input.assignedOn > addDays(localToday(), 30)) throw RuleViolation('Homework can be set at most 30 days ahead');
    if (!(await this.canSet(input.classId, input.section, input.subjectId))) throw Forbidden('Only the subject teacher, the class teacher or the principal can set homework for this section');
    return { cls, subject };
  }

  private async views(rows: Homework[]) {
    const ids = rows.map((r) => r.id);
    const [classes, subjects, files, staff, counts, strength, mine] = await Promise.all([
      this.classes.find({}),
      this.subjects.find({}),
      this.files.meta(rows.flatMap((r) => r.attachmentIds)),
      this.q<{ id: string; first_name: string; middle_name: string | null; last_name: string | null }>('SELECT id, first_name, middle_name, last_name FROM staff WHERE id = ANY($1::uuid[])', [[...new Set(rows.flatMap((r) => (r.staffId ? [r.staffId] : [])))]]),
      ids.length
        ? this.q<{ homework_id: string; status: string; n: number }>('SELECT homework_id, status, count(*)::int n FROM homework_checks WHERE homework_id = ANY($1::uuid[]) AND deleted_at IS NULL GROUP BY homework_id, status', [ids])
        : [],
      this.q<{ class_id: string; section: string; n: number }>(
        `SELECT e.class_id, e.section, count(*)::int n FROM enrolments e JOIN students s ON s.id = e.student_id AND s.status = 'Active' AND s.deleted_at IS NULL
          WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL GROUP BY e.class_id, e.section`,
        [RequestContext.schoolId(), RequestContext.sessionId()],
      ),
      this.myTeaching(),
    ]);
    const cls = new Map(classes.map((c) => [c.id, `${c.name}-${c.stream}`]));
    const sub = new Map(subjects.map((s) => [s.id, s.name]));
    const names = new Map(staff.map((s) => [s.id, fullName(s.first_name, s.middle_name, s.last_name)]));
    const size = new Map(strength.map((r) => [`${r.class_id}|${r.section}`, r.n]));
    const today = localToday();
    return Promise.all(
      rows.map(async (h) => {
        const c = Object.fromEntries(counts.filter((x) => x.homework_id === h.id).map((x) => [x.status, x.n]));
        const checked = Object.values(c).reduce((a: number, b) => a + (b as number), 0);
        return {
          id: h.id,
          classId: h.classId,
          section: h.section,
          classLabel: `${cls.get(h.classId) ?? '?'} ${h.section}`,
          subjectId: h.subjectId,
          subjectName: sub.get(h.subjectId) ?? '?',
          title: h.title,
          details: h.details,
          assignedOn: h.assignedOn,
          dueOn: h.dueOn,
          teacher: h.staffId ? (names.get(h.staffId) ?? null) : h.createdByName,
          attachments: h.attachmentIds.flatMap((id) => files.get(id) ?? []),
          students: size.get(`${h.classId}|${h.section}`) ?? 0,
          checked,
          done: c.Done ?? 0,
          partly: c.Partly ?? 0,
          notDone: c['Not done'] ?? 0,
          absent: c.Absent ?? 0,
          toCheck: h.dueOn <= today && checked === 0,
          canEdit: await this.canChange(h, mine),
        };
      }),
    );
  }

  async list(q: HomeworkListQuery) {
    this.requireView();
    const today = localToday();
    const from = q.from ?? addDays(today, -7);
    const to = q.to ?? addDays(today, 7);
    const params: unknown[] = [RequestContext.schoolId(), RequestContext.sessionId(), from, to];
    let where = 'school_id = $1 AND session_id = $2 AND deleted_at IS NULL AND assigned_on BETWEEN $3 AND $4';
    if (q.classId) where += ` AND class_id = $${params.push(q.classId)}`;
    if (q.section) where += ` AND section = $${params.push(q.section)}`;
    if (q.subjectId) where += ` AND subject_id = $${params.push(q.subjectId)}`;
    const idRows = await this.q<{ id: string }>(`SELECT id FROM homework WHERE ${where} ORDER BY assigned_on DESC, created_at DESC LIMIT 500`, params);
    const order = new Map(idRows.map((r, i) => [r.id, i]));
    let rows = idRows.length ? await this.homework.find({ where: { id: In(idRows.map((r) => r.id)) } }) : [];
    rows.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
    if (q.mine) {
      const me = RequestContext.actor().staffId;
      const t = await this.myTeaching();
      rows = rows.filter((h) => h.staffId === me || t.subjects.has(`${h.classId}|${h.section}|${h.subjectId}`) || t.sections.has(`${h.classId}|${h.section}`));
    }
    return { from, to, items: await this.views(rows) };
  }

  /** For one day: every section, its subjects, and which have homework. */
  async summary(q: SummaryQuery) {
    this.requireView();
    const date = q.date ?? localToday();
    const [classes, subjects, set] = await Promise.all([
      this.classes.find({ order: { sortOrder: 'ASC' } }),
      this.subjects.find({ order: { name: 'ASC' } }),
      this.q<{ class_id: string; section: string; subject_id: string }>('SELECT DISTINCT class_id, section, subject_id FROM homework WHERE school_id = $1 AND session_id = $2 AND assigned_on = $3 AND deleted_at IS NULL', [
        RequestContext.schoolId(),
        RequestContext.sessionId(),
        date,
      ]),
    ]);
    const has = new Set(set.map((r) => `${r.class_id}|${r.section}|${r.subject_id}`));
    const rows = classes.flatMap((c) => {
      const subs = subjects.filter((s) => !s.classIds.length || s.classIds.includes(c.id));
      return c.sections.map((section) => {
        const missing = subs.filter((s) => !has.has(`${c.id}|${section}|${s.id}`)).map((s) => s.name);
        return { classId: c.id, section, classLabel: `${c.name}-${c.stream} ${section}`, subjects: subs.length, created: subs.length - missing.length, missing };
      });
    });
    return { date, rows, created: rows.reduce((a, r) => a + r.created, 0), notCreated: rows.reduce((a, r) => a + r.missing.length, 0) };
  }

  async get(id: string) {
    this.requireView();
    return (await this.views([await this.homework.get(id)]))[0]!;
  }

  async create(input: HomeworkInput) {
    this.requireView();
    await this.check(input);
    const a = RequestContext.actor();
    const id = newId();
    await this.tx.run(async () => {
      await this.homework.save(this.homework.create({ ...input, id, staffId: a.staffId ?? null, createdByName: a.name }));
      await this.files.claim(input.attachmentIds, 'homework', id);
      await this.audit.record('create', 'Homework', id, { title: input.title, classId: input.classId, section: input.section });
    });
    return this.get(id);
  }

  async update(id: string, input: HomeworkInput) {
    const h = await this.homework.get(id);
    if (!(await this.canChange(h))) throw Forbidden('Only the teacher who set it, the class teacher or the principal can change this homework');
    await this.check(input);
    if ((h.classId !== input.classId || h.section !== input.section) && (await this.checks.exists({ homeworkId: id }))) throw RuleViolation('It has been checked already; the class and section can no longer change');
    await this.tx.run(async () => {
      Object.assign(h, input);
      await this.homework.save(h);
      await this.files.claim(input.attachmentIds, 'homework', id);
      await this.audit.record('update', 'Homework', id, { title: input.title });
    });
    return this.get(id);
  }

  async remove(id: string) {
    const h = await this.homework.get(id);
    if (!(await this.canChange(h))) throw Forbidden('Only the teacher who set it, the class teacher or the principal can delete this homework');
    await this.homework.softRemove(id);
    await this.audit.record('delete', 'Homework', id, { title: h.title });
  }

  // ---- checking ------------------------------------------------------------------------------------

  private async roster(h: Homework) {
    return this.q<{ student_id: string; roll_no: number | null; first_name: string; middle_name: string | null; last_name: string | null; admission_no: string }>(
      `SELECT e.student_id, e.roll_no, s.first_name, s.middle_name, s.last_name, s.admission_no
         FROM enrolments e JOIN students s ON s.id = e.student_id AND s.status = 'Active' AND s.deleted_at IS NULL
        WHERE e.school_id = $1 AND e.session_id = $2 AND e.class_id = $3 AND e.section = $4 AND e.deleted_at IS NULL
        ORDER BY e.roll_no NULLS LAST, s.first_name`,
      [RequestContext.schoolId(), RequestContext.sessionId(), h.classId, h.section],
    );
  }

  async checkSheet(id: string) {
    const view = await this.get(id);
    const h = await this.homework.get(id);
    const [roster, marks] = await Promise.all([this.roster(h), this.checks.find({ where: { homeworkId: id } })]);
    const byStudent = new Map(marks.map((m) => [m.studentId, m]));
    return {
      homework: view,
      students: roster.map((r) => ({
        studentId: r.student_id,
        rollNo: r.roll_no,
        admissionNo: r.admission_no,
        name: fullName(r.first_name, r.middle_name, r.last_name),
        status: byStudent.get(r.student_id)?.status ?? null,
        remark: byStudent.get(r.student_id)?.remark ?? null,
      })),
    };
  }

  async saveChecks(id: string, input: ChecksSaveInput) {
    const h = await this.homework.get(id);
    if (!(await this.canChange(h))) throw Forbidden('Only the teacher who set it, the class teacher or the principal can check this homework');
    if (h.assignedOn > localToday()) throw RuleViolation('This homework has not been set yet');
    const roster = new Set((await this.roster(h)).map((r) => r.student_id));
    const stranger = input.rows.find((r) => !roster.has(r.studentId));
    if (stranger) throw RuleViolation('A student on the list is not in this section');
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`homework-check:${id}`]);
      const existing = new Map((await this.checks.find({ where: { homeworkId: id } })).map((c) => [c.studentId, c]));
      const repo = m.getRepository(HomeworkCheckRow);
      for (const r of input.rows) {
        const row = existing.get(r.studentId);
        if (!r.status) {
          if (row) await repo.delete({ id: row.id });
        } else if (row) {
          if (row.status !== r.status || row.remark !== r.remark) await repo.update({ id: row.id }, { status: r.status, remark: r.remark });
        } else {
          await repo.insert({ id: newId(), schoolId: RequestContext.schoolId(), sessionId: RequestContext.sessionId(), homeworkId: id, studentId: r.studentId, status: r.status, remark: r.remark });
        }
      }
      await this.audit.record('homework.check', 'Homework', id, { rows: input.rows.length });
    });
    return this.checkSheet(id);
  }

  /** Sends the homework to the section's families by SMS or WhatsApp. */
  async notify(id: string, input: NotifyInput) {
    const view = await this.get(id);
    const body = `Homework for {name} ({class}), ${view.subjectName}: ${view.title}. Due ${fmt(view.dueOn)}. - {school}`;
    return this.messaging.send({ channel: input.channel, audience: { type: 'students', classes: [{ classId: view.classId, section: view.section }] }, body });
  }
}
