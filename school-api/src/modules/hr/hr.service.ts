import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThanOrEqual, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { Conflict, Forbidden, NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { localToday } from '../attendance/attendance.rules.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { Department } from '../setup/entities/department.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { JoiningRequest, LeaveApplication, StaffAttendance, type LeaveType } from './entities/hr.entities.js';
import { balances, isoDay, leaveDays, overlaps, schoolDates, unpaidDays } from './hr.rules.js';
import type { AttendanceSaveInput, DecisionInput, JoiningApproveInput, JoiningInput, JoiningListQuery, LeaveApplyInput, LeaveListQuery, MonthQuery } from './hr.schemas.js';

const TYPE_NAME: Record<LeaveType, string> = { CL: 'Casual leave', SL: 'Sick leave', PL: 'Privilege leave', LWP: 'Leave without pay' };
const DAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

@Injectable()
export class HrService {
  constructor(
    @InjectScoped(StaffAttendance) private readonly marks: ScopedRepository<StaffAttendance>,
    @InjectScoped(LeaveApplication) private readonly leaves: ScopedRepository<LeaveApplication>,
    @InjectScoped(JoiningRequest) private readonly joining: ScopedRepository<JoiningRequest>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    @InjectScoped(Department) private readonly departments: ScopedRepository<Department>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly sequences: SequenceService,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  // ---- who may do what ---------------------------------------------------------------------------

  /** HR: approves leave, sees everyone, keeps joining requests. */
  canHr() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('hr.view');
  }

  /** The staff register is kept by HR or the front desk. */
  canMark() {
    const a = RequestContext.actor();
    return this.canHr() || a.permissions.has('reception.view');
  }

  private requireHr() {
    if (!this.canHr()) throw Forbidden('Only HR, the principal or the admin can do this');
  }

  private requireMark() {
    if (!this.canMark()) throw Forbidden('Only HR or the front desk keeps the staff register');
  }

  private me() {
    const id = RequestContext.actor().staffId;
    if (!id) throw RuleViolation('Your login is not linked to a staff record');
    return id;
  }

  // ---- shared lookups ----------------------------------------------------------------------------

  private async session() {
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!s) throw RuleViolation('Pick a session first');
    return s;
  }

  private async inSession(...dates: string[]) {
    const s = await this.session();
    for (const d of dates) if (d < s.startDate || d > s.endDate) throw RuleViolation(`${d} is outside session ${s.name} (${s.startDate} to ${s.endDate})`);
    return s;
  }

  /** School days from the bell schedule (Phase 4); Monday to Saturday until one is saved. */
  async schoolDays(): Promise<number[]> {
    const rows: Array<{ days: number[] }> = await this.tx
      .manager()
      .query(`SELECT days FROM bell_schedules WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL LIMIT 1`, [RequestContext.schoolId(), RequestContext.sessionId()]);
    return rows[0]?.days?.length ? rows[0].days : [1, 2, 3, 4, 5, 6];
  }

  private async staffMap(ids?: string[]) {
    const rows = await this.staff.find(ids ? { where: { id: In(ids.length ? ids : ['00000000-0000-0000-0000-000000000000']) } } : {});
    return new Map(rows.map((s) => [s.id, s]));
  }

  private name(s: Staff | undefined) {
    return s ? fullName(s.firstName, s.middleName, s.lastName) : '';
  }

  /** Approved leave of anyone on any of the given dates. */
  private approvedOn(from: string, to: string, staffId?: string) {
    return this.leaves.find({ where: { status: 'Approved', fromDate: LessThanOrEqual(to), toDate: MoreThanOrEqual(from), ...(staffId ? { staffId } : {}) } });
  }

  // ---- staff attendance --------------------------------------------------------------------------

  /** Everyone working on that date, with the mark or approved leave. */
  async register(dateIn?: string) {
    this.requireMark();
    const today = localToday();
    const date = dateIn ?? today;
    await this.inSession(date);
    const [people, marks, onLeave, depts, days] = await Promise.all([
      this.staff.find({ where: { active: true, joiningDate: LessThanOrEqual(date) }, order: { empCode: 'ASC' } }),
      this.marks.find({ where: { date } }),
      this.approvedOn(date, date),
      this.departments.find(),
      this.schoolDays(),
    ]);
    const markOf = new Map(marks.map((m) => [m.staffId, m]));
    const leaveOf = new Map(onLeave.map((l) => [l.staffId, l]));
    const deptName = new Map(depts.map((d) => [d.id, d.name]));
    const rows = people.map((s) => {
      const m = markOf.get(s.id);
      const l = leaveOf.get(s.id);
      return {
        staffId: s.id,
        empCode: s.empCode,
        name: this.name(s),
        designation: s.designation,
        department: s.departmentId ? (deptName.get(s.departmentId) ?? null) : null,
        status: m?.status ?? null,
        leave: l ? { id: l.id, type: l.type, halfDay: l.halfDay } : null,
        inTime: m?.inTime ?? null,
        outTime: m?.outTime ?? null,
        note: m?.note ?? null,
        markedByName: m?.markedByName ?? null,
      };
    });
    const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
    return {
      date,
      today,
      weekday: DAY_SHORT[isoDay(date)],
      schoolDay: days.includes(isoDay(date)),
      rows,
      counts: {
        total: rows.length,
        present: count((r) => r.status === 'P'),
        absent: count((r) => r.status === 'A'),
        halfDay: count((r) => r.status === 'H'),
        leave: count((r) => !!r.leave && !r.leave.halfDay),
        unmarked: count((r) => !r.status && (!r.leave || !!r.leave.halfDay)),
      },
    };
  }

  async saveRegister(input: AttendanceSaveInput) {
    this.requireMark();
    const today = localToday();
    if (input.date > today) throw RuleViolation('Attendance cannot be marked for a future date');
    await this.inSession(input.date);
    const ids = input.rows.map((r) => r.staffId);
    if (new Set(ids).size !== ids.length) throw RuleViolation('A staff member is listed twice');
    const [people, onLeave] = await Promise.all([this.staffMap(ids), this.approvedOn(input.date, input.date)]);
    const leaveOf = new Map(onLeave.map((l) => [l.staffId, l]));
    const problems: Array<{ staffId: string; message: string }> = [];
    for (const r of input.rows) {
      const s = people.get(r.staffId);
      if (!s || !s.active) problems.push({ staffId: r.staffId, message: 'Not an active staff member' });
      else if (s.joiningDate > input.date) problems.push({ staffId: r.staffId, message: `${this.name(s)} joins on ${s.joiningDate}` });
      else if (r.status && leaveOf.get(r.staffId) && !leaveOf.get(r.staffId)!.halfDay)
        problems.push({ staffId: r.staffId, message: `${this.name(s)} is on approved leave that day; cancel the leave first` });
    }
    if (problems.length) throw RuleViolation(problems[0]!.message, problems);
    const actor = RequestContext.actor();
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`staff-register:${RequestContext.schoolId()}:${input.date}`]);
      const existing = new Map((await this.marks.find({ where: { date: input.date, staffId: In(ids.length ? ids : [newId()]) } })).map((x) => [x.staffId, x]));
      const save: StaffAttendance[] = [];
      for (const r of input.rows) {
        const row = existing.get(r.staffId);
        if (!r.status) {
          if (row) await this.marks.softRemove(row.id);
          continue;
        }
        save.push(
          Object.assign(row ?? this.marks.create({ id: newId(), staffId: r.staffId, date: input.date }), {
            status: r.status,
            inTime: r.inTime,
            outTime: r.outTime,
            note: r.note,
            markedByName: actor.name,
          }),
        );
      }
      if (save.length) await this.marks.saveMany(save);
      await this.audit.record('hr.staff-attendance', 'StaffAttendance', null, { date: input.date, marked: save.length });
    });
    return this.register(input.date);
  }

  /** A month grid: one row per staff member, a cell per day (P, A, H, L, L½), totals and unpaid days. */
  async monthly(q: MonthQuery) {
    const own = !this.canMark();
    const staffId = own ? this.me() : q.staffId;
    const s = await this.session();
    const first = `${q.month}-01`;
    const last = new Date(Date.UTC(Number(q.month.slice(0, 4)), Number(q.month.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const from = first < s.startDate ? s.startDate : first;
    const to = last > s.endDate ? s.endDate : last;
    if (from > to) throw RuleViolation(`${q.month} is outside session ${s.name}`);
    const today = localToday();
    const days = await this.schoolDays();
    const dates: string[] = [];
    for (let d = from; d <= to; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) dates.push(d);
    const where = staffId ? { id: staffId } : { active: true };
    const [people, marks, leaves] = await Promise.all([
      this.staff.find({ where, order: { empCode: 'ASC' } }),
      this.marks.find({ where: { date: In(dates), ...(staffId ? { staffId } : {}) } }),
      this.approvedOn(from, to, staffId),
    ]);
    const rows = people.map((p) => {
      const mine = marks.filter((m) => m.staffId === p.id);
      const myLeaves = leaves.filter((l) => l.staffId === p.id);
      const markOn = new Map(mine.map((m) => [m.date, m.status]));
      const cells = dates.map((d) => {
        const l = myLeaves.find((x) => x.fromDate <= d && x.toDate >= d && days.includes(isoDay(d)));
        if (l && !l.halfDay) return 'L';
        const m = markOn.get(d);
        if (l) return m ? `${m}/L½` : 'L½';
        return m ?? null;
      });
      const leaveDaysTaken = myLeaves.reduce((a, l) => a + schoolDates(l.fromDate < from ? from : l.fromDate, l.toDate > to ? to : l.toDate, days).length * (l.halfDay ? 0.5 : 1), 0);
      return {
        staffId: p.id,
        empCode: p.empCode,
        name: this.name(p),
        cells,
        totals: {
          present: mine.filter((m) => m.status === 'P').length,
          absent: mine.filter((m) => m.status === 'A').length,
          halfDay: mine.filter((m) => m.status === 'H').length,
          leave: leaveDaysTaken,
          unpaid: unpaidDays(q.month, mine, myLeaves, days),
        },
      };
    });
    return {
      month: q.month,
      dates: dates.map((d) => ({ date: d, day: DAY_SHORT[isoDay(d)], schoolDay: days.includes(isoDay(d)), future: d > today })),
      rows,
    };
  }

  /** Unpaid days per staff member for payroll: absent, half days, LWP. */
  async unpaidByStaff(month: string): Promise<Map<string, number>> {
    const first = `${month}-01`;
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const [marks, leaves, days] = await Promise.all([
      this.marks.find({ where: { date: In(schoolDatesAll(first, last)), status: In(['A', 'H']) } }),
      this.approvedOn(first, last),
      this.schoolDays(),
    ]);
    const ids = new Set([...marks.map((m) => m.staffId), ...leaves.map((l) => l.staffId)]);
    const out = new Map<string, number>();
    for (const id of ids) {
      const n = unpaidDays(month, marks.filter((m) => m.staffId === id), leaves.filter((l) => l.staffId === id), days);
      if (n > 0) out.set(id, n);
    }
    return out;
  }

  // ---- leave ------------------------------------------------------------------------------------

  private async leaveView(rows: LeaveApplication[]) {
    const people = await this.staffMap([...new Set(rows.map((r) => r.staffId))]);
    const me = RequestContext.actor().staffId;
    const today = localToday();
    return rows.map((r) => {
      const s = people.get(r.staffId);
      return {
        id: r.id,
        staffId: r.staffId,
        name: this.name(s),
        empCode: s?.empCode ?? '',
        type: r.type,
        typeName: TYPE_NAME[r.type],
        fromDate: r.fromDate,
        toDate: r.toDate,
        halfDay: r.halfDay,
        days: Number(r.days),
        reason: r.reason,
        status: r.status,
        appliedByName: r.appliedByName,
        appliedAt: r.createdAt,
        decidedByName: r.decidedByName,
        decidedAt: r.decidedAt,
        decisionNote: r.decisionNote,
        canDecide: r.status === 'Pending' && this.canHr() && (r.staffId !== me || this.selfApprove()),
        canCancel: (r.status === 'Pending' || (r.status === 'Approved' && r.fromDate > today)) && (r.staffId === me || this.canHr()),
      };
    });
  }

  /** The admin may approve their own leave; anyone else needs someone else to. */
  private selfApprove() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.role === 'admin';
  }

  async listLeave(q: LeaveListQuery) {
    const mine = q.mine || !this.canHr();
    const staffId = mine ? this.me() : q.staffId;
    const rows = await this.leaves.find({ where: { ...(staffId ? { staffId } : {}), ...(q.status ? { status: q.status } : {}) }, order: { fromDate: 'DESC', createdAt: 'DESC' } });
    const items = await this.leaveView(rows);
    const all = mine ? rows : await this.leaves.find({ where: staffId ? { staffId } : {} });
    return {
      items,
      counts: { pending: all.filter((r) => r.status === 'Pending').length, approved: all.filter((r) => r.status === 'Approved').length, rejected: all.filter((r) => r.status === 'Rejected').length },
    };
  }

  /** Allowance, used, pending and left of each paid leave type. */
  async balance(staffIdIn?: string) {
    const staffId = staffIdIn ?? this.me();
    if (staffId !== RequestContext.actor().staffId) this.requireHr();
    const s = await this.staff.get(staffId);
    const rows = await this.leaves.find({ where: { staffId, status: In(['Pending', 'Approved']) } });
    return {
      staffId,
      name: this.name(s),
      balances: balances(s.leaveBalance ?? { cl: 0, sl: 0, pl: 0 }, rows.map((r) => ({ type: r.type, days: Number(r.days), status: r.status }))),
      lwp: rows.filter((r) => r.type === 'LWP' && r.status === 'Approved').reduce((a, r) => a + Number(r.days), 0),
    };
  }

  /** Checks a leave against the calendar, other leave and the balance; returns its days. */
  private async checkLeave(staffId: string, l: { type: LeaveType; fromDate: string; toDate: string; halfDay: string | null }, ignoreId?: string, pendingCounts = true) {
    await this.inSession(l.fromDate, l.toDate);
    const days = leaveDays(l.fromDate, l.toDate, !!l.halfDay, await this.schoolDays());
    if (days <= 0) throw RuleViolation('There are no school days in those dates');
    const others = await this.leaves.find({ where: { staffId, status: In(['Pending', 'Approved']), ...(ignoreId ? { id: Not(ignoreId) } : {}) } });
    const clash = others.find((o) => overlaps(o, l) && !(o.halfDay && l.halfDay && o.halfDay !== l.halfDay));
    if (clash) throw Conflict(`There is already ${clash.status.toLowerCase()} leave from ${clash.fromDate} to ${clash.toDate}`);
    if (l.type !== 'LWP') {
      const s = await this.staff.get(staffId);
      const b = balances(s.leaveBalance ?? { cl: 0, sl: 0, pl: 0 }, others.map((o) => ({ type: o.type, days: Number(o.days), status: o.status }))).find((x) => x.type === l.type)!;
      const free = b.left - (pendingCounts ? b.pending : 0);
      if (days > free)
        throw RuleViolation(
          `Only ${free} day${free === 1 ? '' : 's'} of ${TYPE_NAME[l.type].toLowerCase()} left${pendingCounts && b.pending ? ` (${b.pending} waiting for approval)` : ''}; apply the rest as leave without pay`,
        );
    }
    return days;
  }

  async apply(input: LeaveApplyInput) {
    const me = RequestContext.actor().staffId;
    const staffId = input.staffId ?? this.me();
    if (staffId !== me) this.requireHr();
    const s = await this.staff.get(staffId);
    if (!s.active) throw RuleViolation(`${this.name(s)} is de-activated`);
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`leave:${staffId}`]);
      const days = await this.checkLeave(staffId, input);
      const row = await this.leaves.save(
        this.leaves.create({ id: newId(), staffId, type: input.type, fromDate: input.fromDate, toDate: input.toDate, halfDay: input.halfDay, days, reason: input.reason, status: 'Pending', appliedByName: RequestContext.actor().name }),
      );
      await this.audit.record('hr.leave-apply', 'LeaveApplication', row.id, { staffId, type: input.type, days });
      return (await this.leaveView([row]))[0]!;
    });
  }

  private async decide(id: string, status: 'Approved' | 'Rejected', input: DecisionInput) {
    this.requireHr();
    return this.tx.run(async (m) => {
      const row = await this.leaves.get(id);
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`leave:${row.staffId}`]);
      if (row.status !== 'Pending') throw RuleViolation(`This leave is already ${row.status.toLowerCase()}`);
      if (row.staffId === RequestContext.actor().staffId && !this.selfApprove()) throw Forbidden('Someone else has to decide your own leave');
      if (status === 'Approved') {
        await this.checkLeave(row.staffId, row, row.id, false);
        if (!row.halfDay) {
          // A full day of leave replaces an absent mark; a present mark means the leave is wrong.
          const marked = await this.marks.find({ where: { staffId: row.staffId, date: In(schoolDatesAll(row.fromDate, row.toDate)) } });
          const present = marked.find((x) => x.status !== 'A');
          if (present) throw RuleViolation(`Marked ${present.status === 'P' ? 'present' : 'half day'} on ${present.date}; correct the register first`);
          for (const x of marked) await this.marks.softRemove(x.id);
        }
      }
      Object.assign(row, { status, decidedByName: RequestContext.actor().name, decidedAt: new Date(), decisionNote: input.note });
      await this.leaves.save(row);
      await this.audit.record(`hr.leave-${status.toLowerCase()}`, 'LeaveApplication', row.id, { staffId: row.staffId, days: Number(row.days) });
      return (await this.leaveView([row]))[0]!;
    });
  }

  approve(id: string, input: DecisionInput) {
    return this.decide(id, 'Approved', input);
  }

  reject(id: string, input: DecisionInput) {
    return this.decide(id, 'Rejected', input);
  }

  /** The applicant (or HR) takes back a pending leave, or an approved one that has not started. */
  async cancel(id: string) {
    const row = await this.leaves.get(id);
    if (row.staffId !== RequestContext.actor().staffId) this.requireHr();
    if (row.status === 'Approved' && row.fromDate <= localToday()) throw RuleViolation('This leave has started; HR can correct the register instead');
    if (row.status !== 'Pending' && row.status !== 'Approved') throw RuleViolation(`This leave is already ${row.status.toLowerCase()}`);
    row.status = 'Cancelled';
    await this.leaves.save(row);
    await this.audit.record('hr.leave-cancel', 'LeaveApplication', row.id, { staffId: row.staffId });
    return (await this.leaveView([row]))[0]!;
  }

  // ---- joining requests --------------------------------------------------------------------------

  private async joiningView(rows: JoiningRequest[]) {
    const depts = new Map((await this.departments.find()).map((d) => [d.id, d.name]));
    const linked = await this.staffMap(rows.flatMap((r) => (r.staffId ? [r.staffId] : [])));
    return rows.map((r) => ({
      id: r.id,
      requestNo: r.requestNo,
      firstName: r.firstName,
      lastName: r.lastName,
      gender: r.gender,
      email: r.email,
      mobile: r.mobile,
      primaryRole: r.primaryRole,
      designation: r.designation,
      departmentId: r.departmentId,
      qualification: r.qualification,
      experience: r.experience,
      expectedJoining: r.expectedJoining,
      note: r.note,
      status: r.status,
      decidedByName: r.decidedByName,
      decidedAt: r.decidedAt,
      decisionNote: r.decisionNote,
      createdAt: r.createdAt,
      salaryOffered: r.salaryOffered === null ? null : Number(r.salaryOffered),
      name: fullName(r.firstName, null, r.lastName),
      department: r.departmentId ? (depts.get(r.departmentId) ?? null) : null,
      staff: r.staffId ? { id: r.staffId, empCode: linked.get(r.staffId)?.empCode ?? '', name: this.name(linked.get(r.staffId)) } : null,
    }));
  }

  async listJoining(q: JoiningListQuery) {
    this.requireHr();
    const rows = await this.joining.find({ where: q.status ? { status: q.status } : {}, order: { createdAt: 'DESC' } });
    const all = q.status ? await this.joining.find() : rows;
    return { items: await this.joiningView(rows), counts: { pending: all.filter((r) => r.status === 'Pending').length, approved: all.filter((r) => r.status === 'Approved').length, rejected: all.filter((r) => r.status === 'Rejected').length } };
  }

  async getJoining(id: string) {
    this.requireHr();
    return (await this.joiningView([await this.joining.get(id)]))[0]!;
  }

  private async checkDepartment(id: string | null) {
    if (id && !(await this.departments.exists({ id }))) throw NotFound('Department');
  }

  async createJoining(input: JoiningInput) {
    this.requireHr();
    await this.checkDepartment(input.departmentId);
    const requestNo = await this.sequences.format(RequestContext.schoolId(), 'joining', 'JR-', 4);
    const row = await this.joining.save(this.joining.create({ ...input, id: newId(), requestNo, status: 'Pending', staffId: null }));
    await this.audit.record('create', 'JoiningRequest', row.id, { requestNo, role: input.primaryRole });
    return this.getJoining(row.id);
  }

  async updateJoining(id: string, input: JoiningInput) {
    this.requireHr();
    const row = await this.joining.get(id);
    if (row.status !== 'Pending') throw RuleViolation(`This request is already ${row.status.toLowerCase()}`);
    await this.checkDepartment(input.departmentId);
    Object.assign(row, input);
    await this.joining.save(row);
    await this.audit.record('update', 'JoiningRequest', id, { requestNo: row.requestNo });
    return this.getJoining(id);
  }

  async rejectJoining(id: string, input: DecisionInput) {
    this.requireHr();
    const row = await this.joining.get(id);
    if (row.status !== 'Pending') throw RuleViolation(`This request is already ${row.status.toLowerCase()}`);
    Object.assign(row, { status: 'Rejected', decidedByName: RequestContext.actor().name, decidedAt: new Date(), decisionNote: input.note });
    await this.joining.save(row);
    await this.audit.record('hr.joining-reject', 'JoiningRequest', id, { requestNo: row.requestNo });
    return this.getJoining(id);
  }

  /** Called after the Add Staff form saves the new staff member made from this request. */
  async approveJoining(id: string, input: JoiningApproveInput) {
    this.requireHr();
    return this.tx.run(async (m) => {
      const row = await this.joining.get(id);
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`joining:${id}`]);
      if (row.status !== 'Pending') throw RuleViolation(`This request is already ${row.status.toLowerCase()}`);
      await this.staff.get(input.staffId);
      if (await this.joining.exists({ staffId: input.staffId })) throw Conflict('That staff member is already linked to another joining request');
      Object.assign(row, { status: 'Approved', staffId: input.staffId, decidedByName: RequestContext.actor().name, decidedAt: new Date(), decisionNote: input.note });
      await this.joining.save(row);
      await this.audit.record('hr.joining-approve', 'JoiningRequest', id, { requestNo: row.requestNo, staffId: input.staffId });
      return this.getJoining(id);
    });
  }

  // ---- my day --------------------------------------------------------------------------------------

  /** The signed-in staff member's own summary for the dashboard. */
  async me_() {
    const staffId = RequestContext.actor().staffId;
    if (!staffId) return { staffId: null };
    const today = localToday();
    const [b, mine, mark, duties, toCheck, complaints] = await Promise.all([
      this.balance(staffId),
      this.leaves.find({ where: { staffId, status: In(['Pending', 'Approved']), toDate: MoreThanOrEqual(today) }, order: { fromDate: 'ASC' } }),
      this.marks.findOne({ staffId, date: today }),
      this.tx.manager().query(
        `SELECT d.date::text AS date, d.start_time AS "startTime", r.name AS room
         FROM exam_duties d JOIN rooms r ON r.id = d.room_id
         WHERE d.school_id = $1 AND d.session_id = $2 AND d.staff_id = $3 AND d.deleted_at IS NULL AND d.date >= $4
         ORDER BY d.date, d.start_time LIMIT 10`,
        [RequestContext.schoolId(), RequestContext.sessionId(), staffId, today],
      ) as Promise<Array<{ date: string; startTime: string; room: string }>>,
      // Homework I set that is due and nobody has checked yet.
      this.tx.manager().query(
        `SELECT count(*)::int n FROM homework h
         WHERE h.school_id = $1 AND h.session_id = $2 AND h.staff_id = $3 AND h.deleted_at IS NULL AND h.due_on <= $4
           AND NOT EXISTS (SELECT 1 FROM homework_checks c WHERE c.homework_id = h.id AND c.deleted_at IS NULL)`,
        [RequestContext.schoolId(), RequestContext.sessionId(), staffId, today],
      ) as Promise<Array<{ n: number }>>,
      this.tx.manager().query(
        `SELECT count(*)::int n FROM complaints WHERE school_id = $1 AND session_id = $2 AND assigned_to_staff_id = $3 AND deleted_at IS NULL AND status IN ('Open', 'In Progress')`,
        [RequestContext.schoolId(), RequestContext.sessionId(), staffId],
      ) as Promise<Array<{ n: number }>>,
    ]);
    return {
      staffId,
      name: b.name,
      today,
      attendance: mark?.status ?? null,
      balances: b.balances,
      leave: await this.leaveView(mine),
      examDuties: duties,
      homeworkToCheck: toCheck[0]?.n ?? 0,
      complaintsAssigned: complaints[0]?.n ?? 0,
    };
  }
}

/** Every date in a range, for `In(...)` lookups. */
function schoolDatesAll(from: string, to: string) {
  return schoolDates(from, to, [1, 2, 3, 4, 5, 6, 7]);
}
