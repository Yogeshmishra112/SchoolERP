import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Conflict, Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { todayIso } from '../../common/utils/dates.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { SubjectTeacher } from '../academics/entities/academics.entities.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Subject } from '../setup/entities/subject.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { BellSchedule, Room, Substitution, TimetableSlot, type BellPeriod } from './entities/timetable.entities.js';
import { bellProblems, clashes, DAY_NAMES, heldIn, rankSubstitutes, suggestWeek, weekday, type Busy } from './timetable.rules.js';
import type { BellInput, GridSaveInput, RoomInput, SubstitutesInput } from './timetable.schemas.js';

/** A school day to start from: 8 periods of 40 minutes with a short break and lunch. */
export const DEFAULT_PERIODS: BellPeriod[] = (() => {
  const plan: Array<[string, number, boolean]> = [
    ['Period 1', 40, false],
    ['Period 2', 40, false],
    ['Short break', 10, true],
    ['Period 3', 40, false],
    ['Period 4', 40, false],
    ['Lunch', 30, true],
    ['Period 5', 40, false],
    ['Period 6', 40, false],
    ['Period 7', 40, false],
    ['Period 8', 40, false],
  ];
  const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  let s = 7 * 60 + 50;
  let w = 8 * 60 + 50;
  return plan.map(([name, mins, isBreak]) => {
    const p = { name, isBreak, summerStart: clock(s), summerEnd: clock(s + mins), winterStart: clock(w), winterEnd: clock(w + mins) };
    s += mins;
    w += mins;
    return p;
  });
})();

type Grid = { day: number; period: number; subjectId: string; staffId: string | null; roomId: string | null };

@Injectable()
export class TimetableService {
  constructor(
    @InjectScoped(BellSchedule) private readonly bells: ScopedRepository<BellSchedule>,
    @InjectScoped(Room) private readonly rooms: ScopedRepository<Room>,
    @InjectScoped(TimetableSlot) private readonly slots: ScopedRepository<TimetableSlot>,
    @InjectScoped(Substitution) private readonly subs: ScopedRepository<Substitution>,
    @InjectScoped(SubjectTeacher) private readonly subjectTeachers: ScopedRepository<SubjectTeacher>,
    @InjectScoped(Subject) private readonly subjects: ScopedRepository<Subject>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  // ---- helpers ---------------------------------------------------------------------------------

  canManage() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('academics.manage');
  }

  private requireManage() {
    if (!this.canManage()) throw Forbidden('Only the admin or principal can change the timetable');
  }

  private async session() {
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!s) throw RuleViolation('Pick a session first');
    return s;
  }

  private async inSession(date: string) {
    const s = await this.session();
    if (date < s.startDate || date > s.endDate) throw RuleViolation(`${date} is outside session ${s.name}`);
    return s;
  }

  private async names(ids: Array<string | null | undefined>) {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (!unique.length) return new Map<string, string>();
    const rows = await this.staff.find({ where: { id: In(unique) }, withDeleted: true });
    return new Map(rows.map((s) => [s.id, fullName(s.firstName, s.middleName, s.lastName)]));
  }

  private async classLabels() {
    const rows = await this.classes.find({ withDeleted: true });
    return new Map(rows.map((c) => [c.id, `${c.name}-${c.stream}`]));
  }

  private async subjectNames() {
    const rows = await this.subjects.find({ withDeleted: true });
    return new Map(rows.map((s) => [s.id, s.name]));
  }

  private async roomNames() {
    const rows = await this.rooms.find({ withDeleted: true });
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  /** The periods held in a timing, with its clock times. `no` stays the position in the whole schedule. */
  private withTimes(periods: BellPeriod[], timing: 'Summer' | 'Winter') {
    return periods.flatMap((p, i) =>
      heldIn(p, timing)
        ? [
            {
              no: i + 1,
              name: p.name,
              isBreak: p.isBreak,
              start: timing === 'Summer' ? p.summerStart : p.winterStart,
              end: timing === 'Summer' ? p.summerEnd : p.winterEnd,
            },
          ]
        : [],
    );
  }

  // ---- bell schedule ---------------------------------------------------------------------------

  async bell() {
    const s = await this.session();
    const row = await this.bells.findOne({});
    const periods = row?.periods.length ? row.periods : DEFAULT_PERIODS;
    const counts = (t: 'Summer' | 'Winter') => periods.filter((p) => !p.isBreak && heldIn(p, t)).length;
    return {
      saved: !!row,
      days: row?.days ?? [1, 2, 3, 4, 5, 6],
      periods,
      timing: s.activeTiming,
      now: this.withTimes(periods, s.activeTiming),
      teachingPeriods: { Summer: counts('Summer'), Winter: counts('Winter') },
      canManage: this.canManage(),
    };
  }

  async saveBell(input: BellInput) {
    this.requireManage();
    const problems = bellProblems(input.periods);
    if (problems.length) throw RuleViolation(problems[0]!, problems);
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`timetable:${RequestContext.sessionId()}`]);
      const used: Array<{ day: number; period: number; n: number }> = await m.query(
        `SELECT day, period, COUNT(*)::int AS n FROM timetable_slots WHERE session_id = $1 AND deleted_at IS NULL GROUP BY day, period`,
        [RequestContext.sessionId()],
      );
      for (const u of used) {
        if (!input.days.includes(u.day)) throw RuleViolation(`${DAY_NAMES[u.day]} has ${u.n} timetable periods. Clear them before making it a day off.`);
        const p = input.periods[u.period - 1];
        if (!p) throw RuleViolation(`Period ${u.period} is used in ${u.n} timetable cells. Clear them before removing it.`);
        if (p.isBreak) throw RuleViolation(`${p.name} is used in ${u.n} timetable cells, so it cannot become a break.`);
      }
      const row = (await this.bells.findOne({})) ?? this.bells.create({});
      row.days = input.days;
      row.periods = input.periods;
      await this.bells.save(row);
      await this.audit.record('timetable.bell', 'BellSchedule', row.id, { periods: input.periods.length, days: input.days });
      return this.bell();
    });
  }

  // ---- rooms -----------------------------------------------------------------------------------

  async listRooms() {
    const rows = await this.rooms.find({ order: { name: 'ASC' } });
    const used: Array<{ room_id: string; n: number }> = await this.tx.manager().query(
      `SELECT room_id, COUNT(*)::int AS n FROM timetable_slots WHERE school_id = $1 AND session_id = $2 AND room_id IS NOT NULL AND deleted_at IS NULL GROUP BY room_id`,
      [RequestContext.schoolId(), RequestContext.sessionId()],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, capacity: r.capacity, note: r.note, periodsUsed: used.find((u) => u.room_id === r.id)?.n ?? 0 }));
  }

  private async roomNameFree(name: string, id?: string) {
    const rows = await this.rooms.find({});
    if (rows.some((r) => r.id !== id && r.name.toLowerCase() === name.toLowerCase())) throw Conflict(`Room ${name} already exists`);
  }

  async createRoom(input: RoomInput) {
    this.requireManage();
    await this.roomNameFree(input.name);
    const row = await this.rooms.save(this.rooms.create(input));
    await this.audit.record('create', 'Room', row.id, { name: row.name });
    return row;
  }

  async updateRoom(id: string, input: RoomInput) {
    this.requireManage();
    const row = await this.rooms.get(id);
    await this.roomNameFree(input.name, id);
    Object.assign(row, input);
    await this.audit.record('update', 'Room', id, input);
    return this.rooms.save(row);
  }

  async removeRoom(id: string) {
    this.requireManage();
    const row = await this.rooms.get(id);
    const [u] = await this.tx.manager().query(
      `SELECT ((SELECT COUNT(*) FROM timetable_slots WHERE room_id = $1 AND deleted_at IS NULL) + (SELECT COUNT(*) FROM exam_duties WHERE room_id = $1 AND deleted_at IS NULL))::int AS n`,
      [id],
    );
    if (u.n) throw RuleViolation(`${row.name} is used in ${u.n} timetable periods or exam duties`);
    await this.rooms.softRemove(id);
    await this.audit.record('delete', 'Room', id, { name: row.name });
  }

  // ---- class timetable -------------------------------------------------------------------------

  private async classInfo(classId: string, section: string) {
    const cls = await this.classes.get(classId);
    if (!cls.sections.includes(section)) throw RuleViolation(`${cls.name}-${cls.stream} has no section ${section}`);
    const subjects = (await this.subjects.find({ order: { name: 'ASC' } })).filter((s) => !s.classIds.length || s.classIds.includes(classId));
    return { cls, label: `${cls.name}-${cls.stream} ${section}`, subjects };
  }

  /** A section's week. `timing` picks which timing's periods are shown (default: the one in use). */
  async classGrid(classId: string, section: string, timing?: 'Summer' | 'Winter') {
    const { subjects } = await this.classInfo(classId, section);
    const [bell, rows, teachers, roomNames] = await Promise.all([this.bell(), this.slots.find({ where: { classId, section } }), this.subjectTeachers.find({ where: { classId, section } }), this.roomNames()]);
    const names = await this.names([...rows.map((r) => r.staffId), ...teachers.map((t) => t.staffId)]);
    const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
    const perWeek = new Map<string, number>();
    for (const r of rows) perWeek.set(r.subjectId, (perWeek.get(r.subjectId) ?? 0) + 1);
    const shown = timing ?? bell.timing;
    return {
      days: bell.days,
      periods: shown === bell.timing ? bell.now : this.withTimes(bell.periods, shown),
      timing: shown,
      activeTiming: bell.timing,
      bellSaved: bell.saved,
      canManage: this.canManage(),
      subjects: subjects.map((s) => {
        const t = teachers.find((x) => x.subjectId === s.id);
        return { id: s.id, name: s.name, code: s.code, teacherId: t?.staffId ?? null, teacherName: t ? (names.get(t.staffId) ?? null) : null, perWeek: perWeek.get(s.id) ?? 0, needed: t?.periodsPerWeek ?? null };
      }),
      slots: rows.map((r) => ({
        day: r.day,
        period: r.period,
        subjectId: r.subjectId,
        subjectName: subjectName.get(r.subjectId) ?? '',
        staffId: r.staffId,
        staffName: r.staffId ? (names.get(r.staffId) ?? '') : null,
        roomId: r.roomId,
        roomName: r.roomId ? (roomNames.get(r.roomId) ?? '') : null,
      })),
    };
  }

  /**
   * A suggested week for a section from its subject allocation (periods a week per subject): fills only
   * empty cells of the timing shown, never where the teacher is already in another section. Saves nothing.
   */
  async suggest(classId: string, section: string, timing?: 'Summer' | 'Winter') {
    this.requireManage();
    const { subjects } = await this.classInfo(classId, section);
    const [bell, own, alloc] = await Promise.all([this.bell(), this.slots.find({ where: { classId, section } }), this.subjectTeachers.find({ where: { classId, section } })]);
    const shown = timing ?? bell.timing;
    const periods = (shown === bell.timing ? bell.now : this.withTimes(bell.periods, shown)).filter((p) => !p.isBreak).map((p) => p.no);
    const held = new Set(periods);
    const filled = own.filter((r) => held.has(r.period) && bell.days.includes(r.day));
    const taught = new Set(subjects.map((s) => s.id));
    const needs = alloc
      .filter((a) => a.periodsPerWeek && taught.has(a.subjectId))
      .map((a) => ({ subjectId: a.subjectId, staffId: a.staffId, count: a.periodsPerWeek! - filled.filter((f) => f.subjectId === a.subjectId).length }))
      .filter((n) => n.count > 0);
    const others: Array<{ day: number; period: number; staff_id: string }> = await this.tx.manager().query(
      `SELECT day, period, staff_id FROM timetable_slots WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL AND staff_id IS NOT NULL AND NOT (class_id = $3 AND section = $4)`,
      [RequestContext.schoolId(), RequestContext.sessionId(), classId, section],
    );
    const busy = new Set(others.map((o) => `${o.staff_id}|${o.day}|${o.period}`));
    const result = suggestWeek({ days: bell.days, periods, filled, needs, busy });
    const names = await this.names(alloc.map((a) => a.staffId));
    const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
    const emptyLeft = bell.days.length * periods.length - filled.length - result.placed.length;
    return {
      allocated: alloc.filter((a) => a.periodsPerWeek).length,
      cells: result.placed.map((c) => ({ ...c, subjectName: subjectName.get(c.subjectId) ?? '', staffName: names.get(c.staffId) ?? '', roomId: null, roomName: null })),
      short: result.short.map((s) => ({
        subjectName: subjectName.get(s.subjectId) ?? '',
        staffName: names.get(s.staffId) ?? '',
        count: s.count,
        reason: emptyLeft <= 0 ? 'no empty period left in the week' : `${names.get(s.staffId) ?? 'the teacher'} is busy in another section, or it would be twice in a row, in the empty periods left`,
      })),
    };
  }

  /** Replaces a section's whole week. Refuses a teacher or room already used at that day and period in another section. */
  async saveClassGrid(input: GridSaveInput) {
    this.requireManage();
    const { subjects, label } = await this.classInfo(input.classId, input.section);
    const bell = await this.bell();
    const seen = new Set<string>();
    for (const s of input.slots) {
      const k = `${s.day}|${s.period}`;
      if (seen.has(k)) throw RuleViolation(`${DAY_NAMES[s.day]} period ${s.period} is given twice`);
      seen.add(k);
      if (!bell.days.includes(s.day)) throw RuleViolation(`${DAY_NAMES[s.day]} is not a school day in the bell schedule`);
      const p = bell.periods[s.period - 1];
      if (!p) throw RuleViolation(`There is no period ${s.period} in the bell schedule`);
      if (p.isBreak) throw RuleViolation(`${p.name} is a break`);
      if (!subjects.some((x) => x.id === s.subjectId)) throw RuleViolation(`A subject on ${DAY_NAMES[s.day]} is not taught in ${label}`);
    }
    const staffIds = [...new Set(input.slots.flatMap((s) => (s.staffId ? [s.staffId] : [])))];
    if (staffIds.length) {
      const found = await this.staff.find({ where: { id: In(staffIds) } });
      if (found.length !== staffIds.length || found.some((s) => !s.active)) throw RuleViolation('One of the teachers is not an active staff member');
    }
    const roomIds = [...new Set(input.slots.flatMap((s) => (s.roomId ? [s.roomId] : [])))];
    if (roomIds.length && (await this.rooms.find({ where: { id: In(roomIds) } })).length !== roomIds.length) throw RuleViolation('One of the rooms does not exist');

    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`timetable:${RequestContext.sessionId()}`]);
      const others: Array<{ day: number; period: number; staff_id: string | null; room_id: string | null; class_id: string; section: string }> = await m.query(
        `SELECT day, period, staff_id, room_id, class_id, section FROM timetable_slots
         WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL AND NOT (class_id = $3 AND section = $4) AND (staff_id IS NOT NULL OR room_id IS NOT NULL)`,
        [RequestContext.schoolId(), RequestContext.sessionId(), input.classId, input.section],
      );
      const labels = await this.classLabels();
      const elsewhere: Busy[] = others.map((o) => ({ day: o.day, period: o.period, staffId: o.staff_id, roomId: o.room_id, where: `${labels.get(o.class_id)} ${o.section}` }));
      const found = clashes(input.slots, elsewhere);
      if (found.length) {
        const [names, rooms] = await Promise.all([this.names(found.filter((c) => c.kind === 'teacher').map((c) => c.id)), this.roomNames()]);
        const details = found.map((c) => ({
          day: c.day,
          period: c.period,
          kind: c.kind,
          id: c.id,
          message: `${c.kind === 'teacher' ? names.get(c.id) : `Room ${rooms.get(c.id)}`} is already in ${c.where} on ${DAY_NAMES[c.day]}, ${bell.periods[c.period - 1]?.name ?? `period ${c.period}`}`,
        }));
        throw RuleViolation(details[0]!.message + (details.length > 1 ? ` (and ${details.length - 1} more)` : ''), details);
      }
      // The screen shows one timing's periods. Cells in periods that timing does not hold (e.g. summer-only
      // periods 7 and 8, edited in winter) are kept unless the save names them.
      const shownTiming = input.timing ?? bell.timing;
      const sent = new Set(input.slots.map((s) => `${s.day}|${s.period}`));
      const kept = (await this.slots.find({ where: { classId: input.classId, section: input.section } })).filter((r) => {
        const p = bell.periods[r.period - 1];
        return p && !heldIn(p, shownTiming) && !sent.has(`${r.day}|${r.period}`) && bell.days.includes(r.day);
      });
      const cells: Grid[] = [...input.slots, ...kept.map((r) => ({ day: r.day, period: r.period, subjectId: r.subjectId, staffId: r.staffId, roomId: r.roomId }))];
      await m.query(`DELETE FROM timetable_slots WHERE school_id = $1 AND session_id = $2 AND class_id = $3 AND section = $4`, [RequestContext.schoolId(), RequestContext.sessionId(), input.classId, input.section]);
      if (cells.length) await this.slots.saveMany(cells.map((s: Grid) => this.slots.create({ classId: input.classId, section: input.section, ...s })));
      await this.audit.record('timetable.saved', 'TimetableSlot', input.classId, { section: input.section, cells: input.slots.length });
      return this.classGrid(input.classId, input.section, input.timing);
    });
  }

  /** Every section with how full its week is, and every teacher's periods per week. */
  async overview() {
    const bell = await this.bell();
    // A week's teaching periods in the timing in use; cells in periods it does not hold are not counted.
    const teaching = bell.days.length * bell.now.filter((p) => !p.isBreak).length;
    const heldNow = new Set(bell.now.map((p) => p.no));
    const [classes, allRows] = await Promise.all([this.classes.find({ order: { sortOrder: 'ASC', name: 'ASC' } }), this.slots.find({})]);
    const rows = allRows.filter((r) => heldNow.has(r.period));
    const names = await this.names(rows.map((r) => r.staffId));
    const sections = classes.flatMap((c) =>
      c.sections.map((section) => {
        const mine = rows.filter((r) => r.classId === c.id && r.section === section);
        return { classId: c.id, classLabel: `${c.name}-${c.stream}`, section, filled: mine.length, total: teaching, noTeacher: mine.filter((r) => !r.staffId).length };
      }),
    );
    const load = new Map<string, number>();
    for (const r of rows) if (r.staffId) load.set(r.staffId, (load.get(r.staffId) ?? 0) + 1);
    const teachers = [...load.entries()].map(([staffId, periods]) => ({ staffId, name: names.get(staffId) ?? '', periods, perDay: Math.round((periods / bell.days.length) * 10) / 10 })).sort((a, b) => b.periods - a.periods);
    return { bellSaved: bell.saved, teaching, sections, teachers, canManage: this.canManage() };
  }

  // ---- a teacher's week and day ----------------------------------------------------------------

  async teacher(staffIdIn: string | undefined, dateIn: string | undefined) {
    const actor = RequestContext.actor();
    const staffId = staffIdIn ?? actor.staffId;
    if (!staffId) throw RuleViolation('Pick a teacher');
    if (!this.canManage() && staffId !== actor.staffId) throw Forbidden('You can see only your own timetable');
    const date = dateIn ?? todayIso();
    const [bell, rows, labels, subjectNames, roomNames, names] = await Promise.all([
      this.bell(),
      this.slots.find({ where: { staffId } }),
      this.classLabels(),
      this.subjectNames(),
      this.roomNames(),
      this.names([staffId]),
    ]);
    const allocated = await this.subjectTeachers.find({ where: { staffId } });
    // Only periods held in the timing in use (a summer-only period is not taught in winter).
    const heldNow = new Set(bell.now.map((p) => p.no));
    const ownRows = rows.filter((r) => heldNow.has(r.period));
    const cell = (r: TimetableSlot) => ({ day: r.day, period: r.period, classId: r.classId, section: r.section, classLabel: `${labels.get(r.classId)} ${r.section}`, subject: subjectNames.get(r.subjectId) ?? '', room: r.roomId ? (roomNames.get(r.roomId) ?? '') : null });
    const day = weekday(date);
    const [givenAway, taken] = await Promise.all([this.subs.find({ where: { date, absentStaffId: staffId } }), this.subs.find({ where: { date, staffId } })]);
    const absentNames = await this.names([...givenAway.map((s) => s.staffId), ...taken.map((s) => s.absentStaffId)]);
    const schoolDay = bell.days.includes(day);
    const today = bell.now.map((p) => {
      const own = schoolDay && !p.isBreak ? ownRows.find((r) => r.day === day && r.period === p.no) : undefined;
      const away = givenAway.find((s) => s.period === p.no);
      const sub = taken.find((s) => s.period === p.no);
      return {
        ...p,
        own: own ? cell(own) : null,
        away: away ? { substitute: away.staffId ? (absentNames.get(away.staffId) ?? '') : null } : null,
        substitution: sub ? { classLabel: `${labels.get(sub.classId)} ${sub.section}`, for: absentNames.get(sub.absentStaffId) ?? '' } : null,
      };
    });
    return {
      staffId,
      name: names.get(staffId) ?? '',
      date,
      weekday: DAY_NAMES[day],
      schoolDay,
      absent: givenAway.length > 0,
      days: bell.days,
      periods: bell.now,
      week: ownRows.map(cell),
      today,
      free: schoolDay ? today.filter((p) => !p.isBreak && !p.own && !p.substitution).map((p) => p.name) : [],
      perWeek: ownRows.length,
      // What the teacher is allocated (Subject allocation) and how much of it is in the timetable.
      teaches: allocated
        .map((a) => ({
          classId: a.classId,
          section: a.section,
          classLabel: `${labels.get(a.classId) ?? ''} ${a.section}`,
          subject: subjectNames.get(a.subjectId) ?? '',
          periodsPerWeek: a.periodsPerWeek,
          placed: ownRows.filter((r) => r.classId === a.classId && r.section === a.section && r.subjectId === a.subjectId).length,
        }))
        .sort((x, y) => x.classLabel.localeCompare(y.classLabel, undefined, { numeric: true }) || x.subject.localeCompare(y.subject)),
    };
  }

  // ---- substitutes -----------------------------------------------------------------------------

  /** Teachers away on a date and who takes each of their periods. */
  async substitutions(date: string) {
    await this.inSession(date);
    const rows = await this.subs.find({ where: { date }, order: { period: 'ASC' } });
    const [names, labels] = await Promise.all([this.names(rows.flatMap((r) => [r.absentStaffId, r.staffId])), this.classLabels()]);
    const bell = await this.bell();
    const byTeacher = new Map<string, typeof rows>();
    for (const r of rows) byTeacher.set(r.absentStaffId, [...(byTeacher.get(r.absentStaffId) ?? []), r]);
    return [...byTeacher.entries()].map(([absentStaffId, list]) => ({
      absentStaffId,
      name: names.get(absentStaffId) ?? '',
      periods: list.map((r) => ({
        period: r.period,
        periodName: bell.periods[r.period - 1]?.name ?? `Period ${r.period}`,
        classLabel: `${labels.get(r.classId)} ${r.section}`,
        substitute: r.staffId ? (names.get(r.staffId) ?? '') : null,
        note: r.note,
      })),
    }));
  }

  /**
   * Staff away on a date from Human Resources: approved leave, or marked absent / half day in the staff register.
   * The Substitutes tab lists them; full-day absentees are never suggested as substitutes.
   */
  async away(date: string) {
    await this.inSession(date);
    const rows: Array<{ staff_id: string; why: string; full: boolean; leave_type: string | null }> = await this.tx.manager().query(
      `SELECT staff_id, CASE type WHEN 'CL' THEN 'Casual leave' WHEN 'SL' THEN 'Sick leave' WHEN 'PL' THEN 'Privilege leave' ELSE 'Leave without pay' END
                || CASE WHEN half_day IS NOT NULL THEN ' (' || lower(half_day) || ' half)' ELSE '' END AS why,
              half_day IS NULL AS full, type AS leave_type
       FROM leave_applications
       WHERE school_id = $1 AND session_id = $2 AND status = 'Approved' AND from_date <= $3 AND to_date >= $3 AND deleted_at IS NULL
       UNION ALL
       SELECT staff_id, CASE status WHEN 'A' THEN 'Absent' ELSE 'Half day' END, status = 'A', NULL
       FROM staff_attendance
       WHERE school_id = $1 AND session_id = $2 AND date = $3 AND status IN ('A', 'H') AND deleted_at IS NULL`,
      [RequestContext.schoolId(), RequestContext.sessionId(), date],
    );
    const day = weekday(date);
    const [names, periods] = await Promise.all([
      this.names(rows.map((r) => r.staff_id)),
      this.slots.find({ where: { day, staffId: In(rows.length ? rows.map((r) => r.staff_id) : [RequestContext.schoolId()]) } }),
    ]);
    const seen = new Set<string>();
    return rows
      .filter((r) => !seen.has(r.staff_id) && seen.add(r.staff_id))
      .map((r) => ({ staffId: r.staff_id, name: names.get(r.staff_id) ?? '', why: r.why, fullDay: r.full, periods: periods.filter((p) => p.staffId === r.staff_id).length }))
      .sort((a, b) => b.periods - a.periods || a.name.localeCompare(b.name));
  }

  /** The absent teacher's periods that day, who is on them now, and free teachers to suggest, best first. */
  async substitutePlan(date: string, absentStaffId: string) {
    this.requireManage();
    await this.inSession(date);
    const day = weekday(date);
    const bell = await this.bell();
    if (!bell.days.includes(day)) throw RuleViolation(`${date} is a ${DAY_NAMES[day]}, not a school day`);
    const m = this.tx.manager();
    const ses = RequestContext.sessionId();
    const heldNow = new Set(bell.now.map((p) => p.no));
    const [theirsAll, existing, allTodayAll, subsToday, absentToday, labels, subjectNames] = await Promise.all([
      this.slots.find({ where: { staffId: absentStaffId, day }, order: { period: 'ASC' } }),
      this.subs.find({ where: { date, absentStaffId } }),
      this.slots.find({ where: { day } }),
      this.subs.find({ where: { date } }),
      m.query(`SELECT DISTINCT absent_staff_id FROM substitutions WHERE session_id = $1 AND date = $2 AND deleted_at IS NULL`, [ses, date]) as Promise<Array<{ absent_staff_id: string }>>,
      this.classLabels(),
      this.subjectNames(),
    ]);
    // Periods the timing in use does not hold are not taught today, so they need no substitute.
    const theirs = theirsAll.filter((r) => heldNow.has(r.period));
    const allToday = allTodayAll.filter((r) => heldNow.has(r.period));
    const staff = (await this.staff.find({ where: { active: true } })).filter((s) => s.id !== absentStaffId);
    const offToday = (await this.away(date)).filter((a) => a.fullDay).map((a) => a.staffId);
    const away = new Set([...absentToday.map((a) => a.absent_staff_id), ...offToday, absentStaffId]);
    const sectionsOf = new Map<string, Set<string>>();
    for (const r of allToday) if (r.staffId) sectionsOf.set(r.staffId, (sectionsOf.get(r.staffId) ?? new Set()).add(`${r.classId}|${r.section}`));
    const allWeek: Array<{ staff_id: string; class_id: string; section: string }> = await m.query(
      `SELECT DISTINCT staff_id, class_id, section FROM timetable_slots WHERE session_id = $1 AND staff_id IS NOT NULL AND deleted_at IS NULL`,
      [ses],
    );
    const knows = new Set(allWeek.map((r) => `${r.staff_id}|${r.class_id}|${r.section}`));
    const teaching = new Set(allWeek.map((r) => r.staff_id));
    const names = await this.names([absentStaffId, ...existing.map((e) => e.staffId)]);
    return {
      date,
      weekday: DAY_NAMES[day],
      absentStaffId,
      name: names.get(absentStaffId) ?? '',
      periods: theirs.map((slot) => {
        const p = bell.periods[slot.period - 1];
        const at = bell.now.find((x) => x.no === slot.period);
        const now = existing.find((e) => e.period === slot.period);
        const busy = new Set([
          ...allToday.filter((r) => r.period === slot.period && r.staffId).map((r) => r.staffId!),
          ...subsToday.filter((s) => s.period === slot.period && s.staffId && s.absentStaffId !== absentStaffId).map((s) => s.staffId!),
        ]);
        const loadOf = (id: string) => allToday.filter((r) => r.staffId === id).length + subsToday.filter((s) => s.staffId === id && s.absentStaffId !== absentStaffId).length;
        const candidates = rankSubstitutes(
          staff
            .filter((s) => !away.has(s.id) && !busy.has(s.id) && teaching.has(s.id))
            .map((s) => ({ staffId: s.id, name: fullName(s.firstName, s.middleName, s.lastName), load: loadOf(s.id), knowsClass: knows.has(`${s.id}|${slot.classId}|${slot.section}`) })),
        );
        return {
          period: slot.period,
          periodName: p?.name ?? `Period ${slot.period}`,
          time: at ? `${at.start}–${at.end}` : '',
          classId: slot.classId,
          section: slot.section,
          classLabel: `${labels.get(slot.classId)} ${slot.section}`,
          subject: subjectNames.get(slot.subjectId) ?? '',
          substituteId: now?.staffId ?? null,
          substitute: now?.staffId ? (names.get(now.staffId) ?? '') : null,
          saved: !!now,
          note: now?.note ?? null,
          candidates: candidates.slice(0, 8),
        };
      }),
    };
  }

  /** Saves who takes each period of an absent teacher on a date (all of that teacher's rows for the date are replaced). */
  async saveSubstitutes(input: SubstitutesInput) {
    this.requireManage();
    await this.inSession(input.date);
    const day = weekday(input.date);
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`substitutes:${RequestContext.sessionId()}:${input.date}`]);
      const theirs = await this.slots.find({ where: { staffId: input.absentStaffId, day } });
      const ses = RequestContext.sessionId();
      for (const it of input.items) {
        if (!theirs.some((s) => s.classId === it.classId && s.section === it.section && s.period === it.period)) throw RuleViolation(`Period ${it.period} is not one of this teacher's periods on that day`);
        if (!it.staffId) continue;
        if (it.staffId === input.absentStaffId) throw RuleViolation('A teacher cannot substitute for themself');
        const [busy] = await m.query(
          `SELECT
             (SELECT COUNT(*) FROM timetable_slots WHERE session_id = $1 AND staff_id = $2 AND day = $3 AND period = $4 AND deleted_at IS NULL)::int AS own,
             (SELECT COUNT(*) FROM substitutions WHERE session_id = $1 AND staff_id = $2 AND date = $5 AND period = $4 AND absent_staff_id <> $6 AND deleted_at IS NULL)::int AS sub,
             (SELECT COUNT(*) FROM substitutions WHERE session_id = $1 AND absent_staff_id = $2 AND date = $5 AND deleted_at IS NULL)::int AS away`,
          [ses, it.staffId, day, it.period, input.date, input.absentStaffId],
        );
        if (busy.own || busy.sub || busy.away) {
          const n = await this.names([it.staffId]);
          throw RuleViolation(`${n.get(it.staffId)} is ${busy.away ? 'away that day' : `busy in period ${it.period}`}`);
        }
      }
      await m.query(`DELETE FROM substitutions WHERE session_id = $1 AND date = $2 AND absent_staff_id = $3`, [ses, input.date, input.absentStaffId]);
      if (input.items.length)
        await this.subs.saveMany(input.items.map((it) => this.subs.create({ date: input.date, absentStaffId: input.absentStaffId, classId: it.classId, section: it.section, period: it.period, staffId: it.staffId, note: it.note })));
      await this.audit.record('timetable.substitutes', 'Staff', input.absentStaffId, { date: input.date, periods: input.items.length });
      return this.substitutePlan(input.date, input.absentStaffId);
    });
  }
}
