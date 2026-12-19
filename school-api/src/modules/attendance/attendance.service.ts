import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { NotFound, RuleViolation, Forbidden } from '../../common/errors/app-error.js';
import { addDays } from '../../common/utils/dates.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { Enrolment } from '../students/entities/enrolment.entity.js';
import { addTally, checkRegisterDate, checkRoster, emptyTally, localToday, percent, tally, type Tally } from './attendance.rules.js';
import type { AbsenteesQuery, AssignTeacherInput, MonthlyQuery, RegisterQuery, SaveRegisterInput } from './attendance.schemas.js';
import { AttendanceMark, type Mark } from './entities/attendance-mark.entity.js';
import { AttendanceRegister } from './entities/attendance-register.entity.js';
import { ClassTeacher } from './entities/class-teacher.entity.js';

const sectionKey = (classId: string, section: string) => `${classId}:${section}`;
const classLabel = (c: Pick<SchoolClass, 'name' | 'stream'>, section?: string) => `${c.name}-${c.stream}${section ? ` ${section}` : ''}`;

interface RosterRow {
  studentId: string;
  rollNo: number | null;
  firstName: string;
  middleName: string | null;
  lastName: string | null;
  admissionNo: string;
  gender: string | null;
  fatherName: string | null;
  mobile: string;
}

@Injectable()
export class AttendanceService {
  constructor(
    @InjectScoped(AttendanceRegister) private readonly registers: ScopedRepository<AttendanceRegister>,
    @InjectScoped(AttendanceMark) private readonly marks: ScopedRepository<AttendanceMark>,
    @InjectScoped(ClassTeacher) private readonly classTeachers: ScopedRepository<ClassTeacher>,
    @InjectScoped(Enrolment) private readonly enrolments: ScopedRepository<Enrolment>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  // ---- helpers --------------------------------------------------------------------------------

  private today() {
    return localToday();
  }

  private canManage() {
    return RequestContext.actor().permissions.has('attendance.manage');
  }

  private async session() {
    const row = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!row) throw NotFound('Session');
    return row;
  }

  /** Sections whose register this user may take: all of them for managers, their own otherwise. */
  private async writableSections(): Promise<Set<string> | 'all'> {
    if (this.canManage()) return 'all';
    const staffId = RequestContext.actor().staffId;
    if (!staffId) return new Set();
    const rows = await this.classTeachers.find({ where: { staffId } });
    return new Set(rows.map((r) => sectionKey(r.classId, r.section)));
  }

  private async assertCanWrite(classId: string, section: string) {
    const allowed = await this.writableSections();
    if (allowed !== 'all' && !allowed.has(sectionKey(classId, section))) {
      throw Forbidden('Only the class teacher (or an admin) can take this register');
    }
  }

  private async classSection(classId: string, section: string) {
    const c = await this.classes.get(classId);
    if (!c.sections.includes(section)) throw NotFound('Section');
    return c;
  }

  /** Active students enrolled in a class-section this session, by roll number. */
  private async roster(classId: string, section: string): Promise<RosterRow[]> {
    return this.enrolments
      .qb('e')
      .innerJoin('e.student', 's')
      .andWhere('e.classId = :classId AND e.section = :section', { classId, section })
      .andWhere("s.status = 'Active' AND s.deletedAt IS NULL")
      .select([
        'e.studentId AS "studentId"',
        'e.rollNo AS "rollNo"',
        's.firstName AS "firstName"',
        's.middleName AS "middleName"',
        's.lastName AS "lastName"',
        's.admissionNo AS "admissionNo"',
        's.gender AS "gender"',
        's.fatherName AS "fatherName"',
        's.mobile AS "mobile"',
      ])
      .orderBy('e.rollNo', 'ASC', 'NULLS LAST')
      .addOrderBy('s.firstName', 'ASC')
      .getRawMany<RosterRow>();
  }

  private async teacherNames(staffIds: string[]) {
    if (!staffIds.length) return new Map<string, string>();
    const rows = await this.staff.find({ where: { id: In([...new Set(staffIds)]) } });
    return new Map(rows.map((s) => [s.id, fullName(s.firstName, s.middleName, s.lastName)]));
  }

  /** Every class-section with its enrolment, class teacher and (if taken) the register for a date. */
  private async sectionBoard(date: string, only?: Set<string> | 'all') {
    const [classes, counts, registers, teachers] = await Promise.all([
      this.classes.find({ order: { sortOrder: 'ASC' } }),
      this.enrolments
        .qb('e')
        .innerJoin('e.student', 's')
        .andWhere("s.status = 'Active' AND s.deletedAt IS NULL")
        .select(['e.classId AS "classId"', 'e.section AS "section"', 'COUNT(*)::int AS "count"'])
        .groupBy('e.classId')
        .addGroupBy('e.section')
        .getRawMany<{ classId: string; section: string; count: number }>(),
      this.registers.find({ where: { date } }),
      this.classTeachers.find(),
    ]);
    const enrolled = new Map(counts.map((r) => [sectionKey(r.classId, r.section), r.count]));
    const byRegister = new Map(registers.map((r) => [sectionKey(r.classId, r.section), r]));
    const byTeacher = new Map(teachers.map((t) => [sectionKey(t.classId, t.section), t.staffId]));
    const names = await this.teacherNames(teachers.map((t) => t.staffId));

    return classes.flatMap((c) =>
      c.sections
        .filter((section) => !only || only === 'all' || only.has(sectionKey(c.id, section)))
        .map((section) => {
          const key = sectionKey(c.id, section);
          const reg = byRegister.get(key);
          const teacherId = byTeacher.get(key) ?? null;
          return {
            classId: c.id,
            className: c.name,
            stream: c.stream,
            section,
            label: classLabel(c, section),
            enrolled: enrolled.get(key) ?? 0,
            classTeacher: teacherId ? { staffId: teacherId, name: names.get(teacherId) ?? '—' } : null,
            register: reg
              ? {
                  id: reg.id,
                  total: reg.total,
                  present: reg.present,
                  absent: reg.absent,
                  leave: reg.leave,
                  halfDay: reg.halfDay,
                  percent: percent(reg),
                  takenByName: reg.takenByName,
                  updatedAt: reg.updatedAt,
                }
              : null,
          };
        }),
    );
  }

  // ---- marking ----------------------------------------------------------------------------------

  /** Sections this user can take a register for, with today's state. */
  async myClasses(date = this.today()) {
    const sections = await this.sectionBoard(date, await this.writableSections());
    return { date, today: this.today(), canManage: this.canManage(), sections };
  }

  /** The register screen: class list with any marks already saved for that date. */
  async register(q: RegisterQuery) {
    const date = q.date ?? this.today();
    const c = await this.classSection(q.classId, q.section);
    await this.assertCanWrite(q.classId, q.section);
    const [session, roster, register] = await Promise.all([
      this.session(),
      this.roster(q.classId, q.section),
      this.registers.findOne({ classId: q.classId, section: q.section, date }),
    ]);
    const marks = register ? await this.marks.find({ where: { registerId: register.id } }) : [];
    const byStudent = new Map(marks.map((m) => [m.studentId, m]));
    const check = checkRegisterDate(date, this.today(), session, this.canManage());
    return {
      classId: c.id,
      section: q.section,
      label: classLabel(c, q.section),
      date,
      today: this.today(),
      editable: check.ok,
      lockedReason: check.ok ? null : check.reason,
      register: register
        ? { id: register.id, takenByName: register.takenByName, updatedAt: register.updatedAt, ...tallyOf(register), percent: percent(register) }
        : null,
      students: roster.map((r) => ({
        studentId: r.studentId,
        rollNo: r.rollNo,
        name: fullName(r.firstName, r.middleName, r.lastName),
        admissionNo: r.admissionNo,
        gender: r.gender,
        fatherName: r.fatherName,
        status: byStudent.get(r.studentId)?.status ?? null,
        remark: byStudent.get(r.studentId)?.remark ?? null,
      })),
    };
  }

  /** Saves a whole register at once. Re-submitting the same day replaces the marks. */
  async save(input: SaveRegisterInput) {
    await this.classSection(input.classId, input.section);
    await this.assertCanWrite(input.classId, input.section);
    const check = checkRegisterDate(input.date, this.today(), await this.session(), this.canManage());
    if (!check.ok) throw RuleViolation(check.reason);
    const actor = RequestContext.actor();

    const { registerId, created, counts } = await this.tx.run(async (m) => {
      // Two people saving the same register wait for each other instead of colliding.
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`att:${input.classId}:${input.section}:${input.date}`]);
      const roster = await this.roster(input.classId, input.section);
      const fit = checkRoster(new Set(roster.map((r) => r.studentId)), input.marks.map((x) => x.studentId));
      if (!fit.ok) throw RuleViolation(fit.reason);

      const counts = tally(input.marks.map((x) => x.status));
      let register = await this.registers.findOne({ classId: input.classId, section: input.section, date: input.date });
      const created = !register;
      register ??= this.registers.create({ id: newId(), classId: input.classId, section: input.section, date: input.date });
      Object.assign(register, counts, { takenById: actor.userId, takenByName: actor.name });
      register = await this.registers.save(register);

      await m.getRepository(AttendanceMark).delete({ registerId: register.id });
      await this.marks.saveMany(
        input.marks.map((x) =>
          this.marks.create({ id: newId(), registerId: register.id, studentId: x.studentId, classId: input.classId, section: input.section, date: input.date, status: x.status, remark: x.remark }),
        ),
      );
      return { registerId: register.id, created, counts };
    });

    await this.audit.record(created ? 'attendance.taken' : 'attendance.corrected', 'AttendanceRegister', registerId, { date: input.date, ...counts });
    return this.register({ classId: input.classId, section: input.section, date: input.date });
  }

  // ---- reporting --------------------------------------------------------------------------------

  /** Class-wise board for a date, school totals and the last 7 days' trend. */
  async summary(date = this.today()) {
    const sections = await this.sectionBoard(date, 'all');
    const taken = sections.filter((s) => s.register);
    const totals = taken.reduce<Tally>((acc, s) => addTally(acc, tallyOf(s.register!)), emptyTally());

    const from = addDays(date, -6);
    const trendRows = await this.registers
      .qb('r')
      .andWhere('r.date BETWEEN :from AND :to', { from, to: date })
      .select(["to_char(r.date, 'YYYY-MM-DD') AS \"date\"", 'SUM(r.total)::int AS "total"', 'SUM(r.present)::int AS "present"', 'SUM(r.halfDay)::int AS "halfDay"', 'SUM(r.absent)::int AS "absent"'])
      .groupBy('r.date')
      .getRawMany<{ date: string; total: number; present: number; halfDay: number; absent: number }>();
    const byDate = new Map(trendRows.map((r) => [r.date, r]));
    const trend = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(from, i);
      const r = byDate.get(d);
      return { date: d, marked: r?.total ?? 0, absent: r?.absent ?? 0, percent: r ? percent(r) : null };
    });

    return {
      date,
      today: this.today(),
      enrolled: sections.reduce((a, s) => a + s.enrolled, 0),
      sectionsTotal: sections.filter((s) => s.enrolled > 0).length,
      sectionsMarked: taken.length,
      ...totals,
      percent: percent(totals),
      sections,
      trend,
    };
  }

  /** Who was absent (or on leave) on a date, with a parent number to call. */
  async absentees(q: AbsenteesQuery) {
    const date = q.date ?? this.today();
    const statuses: Mark[] = q.include === 'absent-leave' ? ['A', 'L'] : ['A'];
    const qb = this.marks
      .qb('m')
      .innerJoin(Enrolment, 'e', 'e.studentId = m.studentId AND e.sessionId = m.sessionId AND e.deletedAt IS NULL')
      .innerJoin('students', 's', 's.id = m.studentId')
      .innerJoin(SchoolClass, 'c', 'c.id = m.classId')
      .andWhere('m.date = :date', { date })
      .andWhere('m.status IN (:...statuses)', { statuses });
    if (q.classId) qb.andWhere('m.classId = :classId', { classId: q.classId });
    if (q.section) qb.andWhere('m.section = :section', { section: q.section });
    const rows = await qb
      .select([
        'm.studentId AS "studentId"',
        'm.status AS "status"',
        'm.remark AS "remark"',
        'm.section AS "section"',
        'e.rollNo AS "rollNo"',
        'c.name AS "className"',
        'c.stream AS "stream"',
        'c.sortOrder AS "sortOrder"',
        's.first_name AS "firstName"',
        's.middle_name AS "middleName"',
        's.last_name AS "lastName"',
        's.admission_no AS "admissionNo"',
        's.father_name AS "fatherName"',
        's.mobile AS "mobile"',
      ])
      .orderBy('c.sortOrder', 'ASC')
      .addOrderBy('m.section', 'ASC')
      .addOrderBy('e.rollNo', 'ASC', 'NULLS LAST')
      .limit(1000)
      .getRawMany<RosterRow & { status: Mark; remark: string | null; section: string; className: string; stream: string }>();
    return {
      date,
      items: rows.map((r) => ({
        studentId: r.studentId,
        name: fullName(r.firstName, r.middleName, r.lastName),
        admissionNo: r.admissionNo,
        rollNo: r.rollNo,
        classLabel: classLabel({ name: r.className, stream: r.stream }, r.section),
        fatherName: r.fatherName,
        mobile: r.mobile,
        status: r.status,
        remark: r.remark,
      })),
    };
  }

  /** The month register for one section: a student × day grid. */
  async monthly(q: MonthlyQuery) {
    const c = await this.classSection(q.classId, q.section);
    const today = this.today();
    const first = `${q.month}-01`;
    const days: string[] = [];
    for (let d = first; d.startsWith(q.month) && d <= today; d = addDays(d, 1)) days.push(d);
    const last = days.at(-1) ?? first;

    const [roster, marks] = await Promise.all([
      this.roster(q.classId, q.section),
      days.length
        ? this.marks.find({ where: { classId: q.classId, section: q.section, date: betweenDates(first, last) } })
        : Promise.resolve([] as AttendanceMark[]),
    ]);
    const grid = new Map<string, Record<string, Mark>>();
    for (const m of marks) {
      const row = grid.get(m.studentId) ?? {};
      row[m.date] = m.status;
      grid.set(m.studentId, row);
    }
    const takenDays = [...new Set(marks.map((m) => m.date))].sort();
    return {
      classId: c.id,
      section: q.section,
      label: classLabel(c, q.section),
      month: q.month,
      days,
      takenDays,
      students: roster.map((r) => {
        const row = grid.get(r.studentId) ?? {};
        const t = tally(Object.values(row));
        return { studentId: r.studentId, rollNo: r.rollNo, name: fullName(r.firstName, r.middleName, r.lastName), marks: row, ...t, percent: percent(t) };
      }),
    };
  }

  /** One student's attendance this session, month by month, for the profile tab. */
  async forStudent(studentId: string) {
    // Another school's (or a made-up) student is "not found", like every other record.
    const [own] = await this.tx.manager().query('SELECT 1 FROM students WHERE id = $1 AND school_id = $2', [studentId, RequestContext.schoolId()]);
    if (!own) throw NotFound('Student');
    const marks = await this.marks.find({ where: { studentId }, order: { date: 'ASC' }, take: 400 });
    const months = new Map<string, Mark[]>();
    for (const m of marks) months.set(m.date.slice(0, 7), [...(months.get(m.date.slice(0, 7)) ?? []), m.status]);
    const overall = tally(marks.map((m) => m.status));
    return {
      ...overall,
      percent: percent(overall),
      months: [...months.entries()].map(([month, list]) => {
        const t = tally(list);
        return { month, ...t, percent: percent(t) };
      }),
      recentAbsences: marks
        .filter((m) => m.status === 'A' || m.status === 'L')
        .slice(-10)
        .reverse()
        .map((m) => ({ date: m.date, status: m.status, remark: m.remark })),
    };
  }

  // ---- class teachers ---------------------------------------------------------------------------

  async listClassTeachers() {
    const sections = await this.sectionBoard(this.today(), 'all');
    const staff = await this.staff.find({ where: { active: true }, order: { firstName: 'ASC' } });
    return {
      sections: sections.map((s) => ({ classId: s.classId, section: s.section, label: s.label, enrolled: s.enrolled, classTeacher: s.classTeacher })),
      staff: staff.map((s) => ({ id: s.id, name: fullName(s.firstName, s.middleName, s.lastName), role: s.primaryRole, empCode: s.empCode })),
    };
  }

  async assignClassTeacher(input: AssignTeacherInput) {
    await this.classSection(input.classId, input.section);
    if (input.staffId) {
      const s = await this.staff.get(input.staffId);
      if (!s.active) throw RuleViolation('This staff member is inactive');
    }
    await this.tx.run(async () => {
      const existing = await this.classTeachers.findOne({ classId: input.classId, section: input.section });
      if (!input.staffId) {
        if (existing) await this.classTeachers.softRemove(existing.id);
        return;
      }
      if (existing) {
        existing.staffId = input.staffId;
        await this.classTeachers.save(existing);
      } else {
        await this.classTeachers.save(this.classTeachers.create({ id: newId(), classId: input.classId, section: input.section, staffId: input.staffId }));
      }
    });
    await this.audit.record('attendance.class-teacher', 'ClassTeacher', null, input);
    return this.listClassTeachers();
  }
}

const tallyOf = (t: Tally): Tally => ({ total: t.total, present: t.present, absent: t.absent, leave: t.leave, halfDay: t.halfDay });

const betweenDates = (from: string, to: string) => Between(from, to);
