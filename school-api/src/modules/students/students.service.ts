import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppError, Conflict, RuleViolation } from '../../common/errors/app-error.js';
import { HttpStatus } from '@nestjs/common';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { NumberingService } from '../../core/sequences/numbering.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { FeeLedgerService, type StudentFeeSummary } from '../fees/fee-ledger.service.js';
import { periodsOf, startTransport, stopTransport, type TransportPeriod } from '../fees/transport-periods.js';
import { monthsBetween, todayIso } from '../../common/utils/dates.js';
import { School } from '../platform/entities/school.entity.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Enrolment } from './entities/enrolment.entity.js';
import { Student } from './entities/student.entity.js';
import { studentSchema, studentUpdateSchema, type BulkCreateInput, type BulkUpdateInput, type PromoteInput, type StudentInput, type StudentListQuery, type StudentUpdate } from './students.schemas.js';

type EnrolledStudent = { student: Student; enrolment: Enrolment | null };

const AADHAAR_KEY = /aadhaar$/i;
const masked = (v: unknown) => (typeof v === 'string' && /^\d{12}$/.test(v) ? `XXXX-XXXX-${v.slice(-4)}` : v);

/** Parent details as sent out: any parent Aadhaar shows only its last 4 digits. */
function maskParents(parents: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(parents ?? {}).map(([k, v]) => [k, AADHAAR_KEY.test(k) ? masked(v) : v]));
}

/**
 * Applies parent details from a form onto the stored ones. A masked Aadhaar coming back unchanged
 * keeps the stored number; empty values clear a key.
 */
export function mergeParents(stored: Record<string, unknown>, incoming: Record<string, unknown>) {
  const next: Record<string, unknown> = { ...stored };
  for (const [k, v] of Object.entries(incoming)) {
    if (AADHAAR_KEY.test(k) && typeof v === 'string' && v.startsWith('XXXX')) continue;
    if (AADHAAR_KEY.test(k) && v !== null && v !== '' && !(typeof v === 'string' && /^\d{12}$/.test(v))) {
      throw RuleViolation('Aadhaar is 12 digits', [{ path: `parents.${k}`, message: 'Aadhaar is 12 digits' }]);
    }
    if (v === null || v === '') delete next[k];
    else next[k] = v;
  }
  return next;
}

type Address = Record<string, unknown> & { line?: string | null; district?: string | null; state?: string | null; pin?: string | null; sameAsCurrent?: boolean };

/** With "permanent address is the same as current", the permanent fields copy the current ones. */
function normalizeAddress(a: Address): Address {
  if (!a.sameAsCurrent) return a;
  return { ...a, permanentLine: a.line ?? null, permanentDistrict: a.district ?? null, permanentState: a.state ?? null, permanentPin: a.pin ?? null };
}

/** Fields whose change sends a verified profile back for checking. */
/** The transport details kept on the student; the months live in its transport periods. */
const stripMonth = ({ from: _from, ...t }: { from?: string; vehicle?: string | null; route?: string | null; stop?: string | null; fee: number; routeId?: string | null; stopId?: string | null }) => t;

// Transport changes (a new route or stop) are routine and do not need the profile checked again.
const UNVERIFY_IGNORES = new Set(['status', 'verified', 'feeStart', 'rollNo', 'house', 'classId', 'section', 'transport', 'transportUntil']);

/** List/detail shape; matches the UI's DemoStudent so tables render unchanged. Aadhaar is masked. */
export function toStudent({ student: s, enrolment: e }: EnrolledStudent, fees?: StudentFeeSummary, photos: string[] = []) {
  const extra = (s.extra ?? {}) as { medical?: Record<string, unknown>; hostel?: Record<string, unknown> | null };
  const address = s.address as { line?: string | null; district?: string | null };
  return {
    id: s.id,
    admissionNo: s.admissionNo,
    regNo: s.regNo ?? '',
    srNo: s.srNo ?? '',
    penNo: s.penNo ?? '',
    apaarId: s.apaarId ?? '',
    rollNo: e?.rollNo ?? null,
    firstName: s.firstName,
    middleName: s.middleName,
    lastName: s.lastName ?? '',
    name: fullName(s.firstName, s.middleName, s.lastName),
    gender: s.gender,
    dob: s.dob,
    category: s.category ?? '',
    relaxation: s.relaxation,
    community: s.community ?? '',
    caste: s.caste,
    bloodGroup: s.bloodGroup ?? '',
    fatherName: s.fatherName ?? '',
    motherName: s.motherName ?? '',
    fatherOccupation: String((s.parents as Record<string, unknown>).fatherOccupation ?? ''),
    parents: maskParents(s.parents),
    email: s.email,
    mobile: s.mobile,
    address: address.line ?? '',
    addressDetail: s.address,
    district: s.district ?? address.district ?? '',
    classId: e?.classId ?? null,
    className: e?.schoolClass?.name ?? '',
    stream: e?.schoolClass?.stream ?? '',
    section: e?.section ?? '',
    classLabel: e?.schoolClass ? `${e.schoolClass.name}-${e.schoolClass.stream} ${e.section}` : 'Not enrolled',
    feeStartMonth: e?.feeStartMonth ?? null,
    admissionDate: s.admissionDate,
    firstAdmissionDate: s.firstAdmissionDate,
    studentType: s.studentType,
    admissionType: s.admissionType,
    transport: s.transport,
    transportPeriods: periodsOf(s.transport, s.extra),
    house: s.house,
    previousSchool: s.previousSchool,
    documents: s.documents,
    medical: extra.medical ?? {},
    hostel: extra.hostel ?? null,
    photos,
    verified: s.verified,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    status: s.status,
    aadhaarMasked: s.aadhaarLast4 ? `XXXX-XXXX-${s.aadhaarLast4}` : '',
    annualFee: fees?.annualFee ?? 0,
    paid: fees?.paid ?? 0,
    dues: fees?.dues ?? 0,
  };
}

@Injectable()
export class StudentsService {
  constructor(
    @InjectScoped(Student) private readonly students: ScopedRepository<Student>,
    @InjectScoped(Enrolment) private readonly enrolments: ScopedRepository<Enrolment>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    @InjectRepository(School) private readonly schools: Repository<School>,
    private readonly ledger: FeeLedgerService,
    private readonly tx: TransactionService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  /** Lists students of the current session (joined through the enrolment). */
  async list(query: StudentListQuery) {
    const qb = this.enrolments
      .qb('e')
      .innerJoinAndSelect('e.student', 's', 's.deletedAt IS NULL')
      .innerJoinAndSelect('e.schoolClass', 'c');
    if (query.classId) qb.andWhere('e.classId = :cid', { cid: query.classId });
    if (query.section) qb.andWhere('e.section = :sec', { sec: query.section.toUpperCase() });
    if (query.status) qb.andWhere('s.status = :st', { st: query.status });
    if (query.gender) qb.andWhere('s.gender = :g', { g: query.gender });
    if (query.verified !== undefined) qb.andWhere('s.verified = :v', { v: query.verified });
    if (query.studentType) qb.andWhere('s.studentType = :t', { t: query.studentType });
    if (query.q) {
      qb.andWhere(
        "(s.firstName ILIKE :q OR s.lastName ILIKE :q OR (s.firstName || ' ' || coalesce(s.lastName, '')) ILIKE :q OR s.admissionNo ILIKE :q OR s.srNo ILIKE :q OR s.apaarId ILIKE :q OR s.mobile ILIKE :q OR s.fatherName ILIKE :q)",
        { q: `%${query.q.replace(/[%_\\]/g, '\\$&')}%` },
      );
    }
    const sortable: Record<string, string> = { name: 's.firstName', admissionNo: 's.admissionNo', class: 'c.sortOrder', roll: 'e.rollNo', admissionDate: 's.admissionDate' };
    const sort = sortable[query.sort ?? ''];
    if (sort) qb.orderBy(sort, query.order === 'asc' ? 'ASC' : 'DESC');
    else qb.orderBy('c.sortOrder', 'ASC').addOrderBy('e.section', 'ASC').addOrderBy('e.rollNo', 'ASC', 'NULLS LAST');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    const fees = query.withFees === false ? new Map() : await this.ledger.summaries(rows.map((e) => ({ student: e.student, classId: e.classId, feeStartMonth: e.feeStartMonth })));
    const photos = await this.photoKinds(rows.map((e) => e.studentId));
    const sessions = query.withSessions ? await this.sessionNames(rows.map((e) => e.studentId)) : undefined;
    return {
      items: rows.map((e) => ({
        ...toStudent({ student: e.student, enrolment: e }, fees.get(e.studentId), photos.get(e.studentId)),
        ...(sessions ? { sessions: sessions.get(e.studentId) ?? [] } : {}),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * Bulk Admission: every row is checked first; nothing is saved unless all rows pass. Rows are then
   * created in one transaction, so a clash found while saving (a duplicate Aadhaar in the file) undoes all.
   */
  async bulkCreate(input: BulkCreateInput) {
    const parsed = input.rows.map((row) => studentSchema.safeParse(row));
    const errors = parsed.flatMap((p, i) =>
      p.success ? [] : p.error.issues.slice(0, 3).map((issue) => ({ row: i + 1, path: issue.path.join('.'), message: issue.message })),
    );
    if (errors.length) throw RuleViolation(`${new Set(errors.map((e) => e.row)).size} row(s) have problems. Fix them and upload again.`, errors.slice(0, 50));
    const rows = parsed.map((p) => (p as { data: StudentInput }).data);
    if (input.dryRun) return { ok: rows.length, created: 0, items: [] };
    return this.tx.run(async () => {
      const created: Array<{ row: number; id: string; admissionNo: string; name: string }> = [];
      for (const [i, row] of rows.entries()) {
        try {
          const s = await this.create(row);
          created.push({ row: i + 1, id: s.id, admissionNo: s.admissionNo, name: s.name });
        } catch (err) {
          if (err instanceof AppError) throw new AppError(err.getStatus(), err.code, `Row ${i + 1} (${row.firstName}): ${err.message}`, err.details);
          throw err;
        }
      }
      await this.audit.record('students.bulk-created', 'Student', created[0]?.id ?? 'none', { count: created.length });
      return { ok: rows.length, created: created.length, items: created };
    });
  }

  /** Bulk Edit: applies each item as a profile edit, in one transaction; roll numbers must stay unique per section. */
  async bulkUpdate(input: BulkUpdateInput) {
    const items = input.items.map(({ id, ...patch }, i) => {
      const p = studentUpdateSchema.safeParse(patch);
      if (!p.success) throw RuleViolation(`Row ${i + 1}: ${p.error.issues[0]?.path.join('.')} ${p.error.issues[0]?.message}`);
      return { id: id as string, patch: p.data };
    });
    return this.tx.run(async (m) => {
      for (const [i, it] of items.entries()) {
        try {
          await this.update(it.id, it.patch);
        } catch (err) {
          if (err instanceof AppError) throw new AppError(err.getStatus(), err.code, `Row ${i + 1}: ${err.message}`, err.details);
          throw err;
        }
      }
      // Only rolls this batch set or moved are checked, so an old clash elsewhere never blocks the save.
      const touched = items.filter((it) => it.patch.rollNo != null || it.patch.classId || it.patch.section).map((it) => it.id);
      const dup: Array<{ label: string; section: string; roll_no: number }> = touched.length
        ? await m.query(
            `SELECT c.name || '-' || c.stream AS label, e.section, e.roll_no FROM enrolments e
             JOIN enrolments o ON o.school_id = e.school_id AND o.session_id = e.session_id AND o.class_id = e.class_id AND o.section = e.section
               AND o.roll_no = e.roll_no AND o.id <> e.id AND o.deleted_at IS NULL
             JOIN students os ON os.id = o.student_id AND os.deleted_at IS NULL
             JOIN classes c ON c.id = e.class_id
             WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL AND e.student_id = ANY($3::uuid[]) LIMIT 1`,
            [RequestContext.schoolId(), RequestContext.sessionId(), touched],
          )
        : [];
      if (dup[0]) throw Conflict(`Roll number ${dup[0].roll_no} is used twice in ${dup[0].label} ${dup[0].section}`);
      return { updated: items.length };
    });
  }

  /** Session names each student was enrolled in, oldest first. */
  private async sessionNames(ids: string[]) {
    const map = new Map<string, string[]>();
    if (!ids.length) return map;
    const rows: Array<{ student_id: string; name: string }> = await this.sessions.manager.query(
      `SELECT e.student_id, s.name FROM enrolments e JOIN academic_sessions s ON s.id = e.session_id
       WHERE e.school_id = $1 AND e.student_id = ANY($2::uuid[]) AND e.deleted_at IS NULL ORDER BY s.start_date`,
      [RequestContext.schoolId(), ids],
    );
    for (const r of rows) map.set(r.student_id, [...(map.get(r.student_id) ?? []), r.name]);
    return map;
  }

  /** Student Report: headline numbers and, per class and section, active students by gender and new/old. */
  async report() {
    const rows: Array<{ class_id: string; label: string; sort_order: number; section: string; gender: string | null; student_type: string; status: string; verified: boolean; count: number }> =
      await this.sessions.manager.query(
        `SELECT c.id AS class_id, c.name || '-' || c.stream AS label, c.sort_order, e.section, s.gender, s.student_type, s.status, s.verified, COUNT(*)::int AS count
         FROM enrolments e
         JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
         JOIN classes c ON c.id = e.class_id
         WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL
         GROUP BY c.id, c.name, c.stream, c.sort_order, e.section, s.gender, s.student_type, s.status, s.verified`,
        [RequestContext.schoolId(), RequestContext.sessionId()],
      );
    const byStatus: Record<string, number> = { Active: 0, Suspended: 0, InActive: 0, Left: 0 };
    let total = 0, newAdmissions = 0, verified = 0;
    const sections = new Map<string, { classId: string; label: string; sortOrder: number; section: string; male: number; female: number; other: number; newCount: number; oldCount: number; total: number }>();
    for (const r of rows) {
      total += r.count;
      byStatus[r.status] = (byStatus[r.status] ?? 0) + r.count;
      if (r.student_type === 'New Student') newAdmissions += r.count;
      if (r.verified) verified += r.count;
      if (r.status !== 'Active') continue;
      const key = `${r.class_id}|${r.section}`;
      const sec = sections.get(key) ?? { classId: r.class_id, label: r.label, sortOrder: r.sort_order, section: r.section, male: 0, female: 0, other: 0, newCount: 0, oldCount: 0, total: 0 };
      if (r.gender === 'Male') sec.male += r.count;
      else if (r.gender === 'Female') sec.female += r.count;
      else sec.other += r.count;
      if (r.student_type === 'New Student') sec.newCount += r.count;
      else sec.oldCount += r.count;
      sec.total += r.count;
      sections.set(key, sec);
    }
    return {
      total,
      newAdmissions,
      verified,
      notVerified: total - verified,
      byStatus,
      sections: [...sections.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.section.localeCompare(b.section)),
    };
  }

  /** Deleted student records (soft-deleted), newest first, with the class they had this session. */
  async deleted(q: { page: number; pageSize: number; q?: string }) {
    const params: unknown[] = [RequestContext.schoolId(), RequestContext.sessionId()];
    let where = 's.school_id = $1 AND $2::uuid IS NOT NULL AND s.deleted_at IS NOT NULL';
    if (q.q) {
      params.push(`%${q.q.replace(/[%_\\]/g, '\\$&')}%`);
      where += ` AND (s.first_name ILIKE $3 OR s.last_name ILIKE $3 OR s.admission_no ILIKE $3 OR s.father_name ILIKE $3 OR s.mobile ILIKE $3)`;
    }
    const m = this.sessions.manager;
    const [{ count }] = await m.query(`SELECT COUNT(*)::int AS count FROM students s WHERE ${where}`, params);
    const rows: Array<Record<string, unknown>> = await m.query(
      `SELECT s.id, s.first_name, s.middle_name, s.last_name, s.admission_no, s.father_name, s.mobile, s.gender, s.deleted_at,
              c.name || '-' || c.stream || ' ' || e.section AS class_label
       FROM students s
       LEFT JOIN enrolments e ON e.student_id = s.id AND e.session_id = $2 AND e.deleted_at IS NULL
       LEFT JOIN classes c ON c.id = e.class_id
       WHERE ${where} ORDER BY s.deleted_at DESC LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
      params,
    );
    return {
      items: rows.map((r) => ({
        id: r.id,
        name: fullName(r.first_name as string, r.middle_name as string | null, r.last_name as string | null),
        admissionNo: r.admission_no,
        fatherName: r.father_name ?? '',
        mobile: r.mobile,
        gender: r.gender,
        classLabel: r.class_label ?? 'Not enrolled this session',
        deletedAt: (r.deleted_at as Date).toISOString(),
      })),
      total: count as number,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  /** Brings a deleted record back, unless another record now uses its Aadhaar or numbers. */
  async restore(id: string) {
    return this.tx.run(async (m) => {
      const repo = m.getRepository(Student);
      const row = await repo.findOne({ where: { id, schoolId: RequestContext.schoolId() }, withDeleted: true });
      if (!row) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Student not found');
      if (!row.deletedAt) throw RuleViolation('This student is not deleted');
      await this.checkUnique({ aadhaar: row.aadhaar, admissionNo: row.admissionNo, regNo: row.regNo, srNo: row.srNo, apaarId: row.apaarId }, id);
      await repo.restore({ id });
      await this.audit.record('restore', 'Student', id);
      return this.get(id);
    });
  }

  /** Which photos each student has, for the given ids. */
  async photoKinds(ids: string[]) {
    const map = new Map<string, string[]>();
    if (!ids.length) return map;
    const rows: Array<{ student_id: string; kind: string; updated_at: Date }> = await this.sessions.manager.query(
      'SELECT student_id, kind, updated_at FROM student_photos WHERE school_id = $1 AND student_id = ANY($2::uuid[]) AND deleted_at IS NULL',
      [RequestContext.schoolId(), ids],
    );
    // Each entry carries a version so the browser refetches a replaced photo.
    for (const r of rows) map.set(r.student_id, [...(map.get(r.student_id) ?? []), `${r.kind}:${new Date(r.updated_at).getTime()}`]);
    return map;
  }

  private async load(id: string): Promise<EnrolledStudent> {
    const student = await this.students.get(id);
    const enrolment = await this.enrolments.findOne({ studentId: id }, { schoolClass: true });
    return { student, enrolment };
  }

  async get(id: string) {
    const row = await this.load(id);
    const fees = row.enrolment ? (await this.ledger.summaries([{ student: row.student, classId: row.enrolment.classId, feeStartMonth: row.enrolment.feeStartMonth }])).get(id) : undefined;
    const [photos, subjects] = await Promise.all([
      this.photoKinds([id]),
      row.enrolment
        ? this.sessions.manager.query(
            `SELECT name, code, type FROM subjects WHERE school_id = $1 AND deleted_at IS NULL AND class_ids ? $2 ORDER BY name`,
            [RequestContext.schoolId(), row.enrolment.classId],
          )
        : [],
    ]);
    return { ...toStudent(row, fees, photos.get(id)), subjects: subjects as Array<{ name: string; code: string | null; type: string }> };
  }

  async checkClass(classId: string, section: string) {
    const cls = await this.classes.get(classId);
    if (!cls.sections.includes(section)) throw RuleViolation(`${cls.name}-${cls.stream} has no section ${section}`);
    return cls;
  }

  private async checkUnique(input: { admissionNo?: string | null; regNo?: string | null; srNo?: string | null; apaarId?: string | null; aadhaar?: string | null }, exceptId?: string) {
    // One record per child: the same Aadhaar cannot be admitted twice (re-admit the old record instead).
    if (input.aadhaar) {
      const twin = await this.students.qb('s').andWhere('s.aadhaar = :a', { a: input.aadhaar }).getOne();
      if (twin && twin.id !== exceptId) {
        throw Conflict(`This Aadhaar already belongs to ${fullName(twin.firstName, twin.middleName, twin.lastName)} (${twin.admissionNo}). Use Add New Student › Check Aadhar to open or re-admit that record.`);
      }
    }
    const label = { admissionNo: 'Admission number', regNo: 'Registration number', srNo: 'SR number', apaarId: 'APAAR ID' } as const;
    for (const field of ['admissionNo', 'regNo', 'srNo', 'apaarId'] as const) {
      const value = input[field];
      if (!value) continue;
      const clash = await this.students.findOne({ [field]: value });
      if (clash && clash.id !== exceptId) throw Conflict(`${label[field]} ${value} is already used`);
    }
  }

  async nextRoll(classId: string, section: string) {
    const raw = await this.enrolments
      .qb('e')
      .select('COALESCE(MAX(e.rollNo), 0)', 'max')
      .andWhere('e.classId = :cid AND e.section = :sec', { cid: classId, sec: section })
      .getRawOne<{ max: number }>();
    return Number(raw?.max ?? 0) + 1;
  }

  /** Admits a student: the master row plus an enrolment in the current session, in one transaction. */
  async create(input: StudentInput) {
    await this.checkClass(input.classId, input.section);
    await this.checkUnique(input);
    const session = await this.sessions.findOneByOrFail({ id: RequestContext.sessionId() });
    const feeStartMonth = await this.feeStartFor(input.admissionDate, session, input.feeStart);
    return this.tx.run(async () => {
      // The school's own format (Settings › Numbering); a number typed on the form or in the upload is kept as it is.
      const admissionNo = input.admissionNo ?? (await this.numbering.issue('admission', session.name));
      if (!admissionNo) throw RuleViolation('Enter the admission number: this school types admission numbers by hand (Settings › Numbering)');
      const regNo = input.regNo ?? (await this.numbering.issue('registration', session.name));
      const { classId, section, rollNo, aadhaar, address, feeStart: _feeStart, transportUntil: _until, parents, medical, hostel, transport, ...rest } = input;
      // Transport is charged from the given month, else from the admission month (not before the session).
      const first = monthsBetween(session.startDate, session.endDate)[0]!;
      const startMonth = transport?.from ?? (input.admissionDate.slice(0, 7) > first ? input.admissionDate.slice(0, 7) : first);
      if (transport?.from) this.checkSessionMonth(session, transport.from, 'transport.from');
      const transportPeriods = transport && transport.fee > 0 ? startTransport([], transport.fee, startMonth) : [];
      const student = await this.students.save(
        this.students.create({
          ...rest,
          transport: transport ? stripMonth(transport) : null,
          id: newId(),
          admissionNo,
          regNo,
          aadhaar,
          aadhaarLast4: aadhaar ? aadhaar.slice(-4) : null,
          parents: mergeParents({}, parents),
          address: normalizeAddress(address),
          district: address.district ?? null,
          firstAdmissionDate: input.admissionDate,
          extra: { ...(medical ? { medical } : {}), ...(hostel ? { hostel } : {}), transportPeriods },
          verified: false,
          status: 'Active',
        }),
      );
      await this.enrolments.save(
        this.enrolments.create({ id: newId(), studentId: student.id, classId, section, rollNo: rollNo ?? (await this.nextRoll(classId, section)), feeStartMonth }),
      );
      await this.audit.record('create', 'Student', student.id, { admissionNo, classId, section });
      return this.get(student.id);
    });
  }

  async update(id: string, input: StudentUpdate) {
    const { student, enrolment } = await this.load(id);
    await this.checkUnique(input, id);
    const { classId, section, rollNo, aadhaar, address, feeStart, transportUntil, parents, medical, hostel, transport, ...rest } = input;
    const transportPeriods = transport === undefined ? undefined : await this.transportChange(student, transport, transportUntil);
    // Changing the fee start (or the admission date with it) re-applies the rule for this session.
    const feeStartMonth =
      enrolment && feeStart
        ? await this.feeStartFor(rest.admissionDate ?? student.admissionDate, await this.sessions.findOneByOrFail({ id: RequestContext.sessionId() }), feeStart)
        : undefined;
    return this.tx.run(async () => {
      Object.assign(student, rest);
      if (transport !== undefined) {
        student.transport = transport ? stripMonth(transport) : null;
        student.extra = { ...(student.extra ?? {}), transportPeriods };
      }
      if (parents) student.parents = mergeParents(student.parents, parents);
      if (medical || hostel !== undefined) {
        const extra = { ...(student.extra ?? {}) } as Record<string, unknown>;
        if (medical) extra.medical = { ...((extra.medical as object) ?? {}), ...medical };
        if (hostel !== undefined) extra.hostel = hostel && Object.values(hostel).some(Boolean) ? hostel : null;
        student.extra = extra;
      }
      // Any change to the profile itself sends a verified profile back for checking.
      if (input.verified !== true && Object.keys(input).some((k) => !UNVERIFY_IGNORES.has(k))) student.verified = false;
      if (aadhaar !== undefined) {
        student.aadhaar = aadhaar;
        student.aadhaarLast4 = aadhaar ? aadhaar.slice(-4) : null;
      }
      if (address) {
        student.address = normalizeAddress({ ...student.address, ...address });
        student.district = address.district ?? student.district;
      }
      await this.students.save(student);
      if (enrolment && (classId || section || rollNo !== undefined)) {
        const nextClass = classId ?? enrolment.classId;
        const nextSection = section ?? enrolment.section;
        await this.checkClass(nextClass, nextSection);
        enrolment.classId = nextClass;
        enrolment.section = nextSection;
        if (rollNo !== undefined) enrolment.rollNo = rollNo;
        await this.enrolments.save(enrolment);
      }
      if (enrolment && feeStartMonth !== undefined) {
        enrolment.feeStartMonth = feeStartMonth;
        await this.enrolments.save(enrolment);
      }
      await this.audit.record('update', 'Student', id, { ...input, transportPeriods, aadhaar: aadhaar === undefined ? undefined : 'changed', parents: parents ? maskParents(parents) : undefined });
      return this.get(id);
    });
  }

  /**
   * Transport periods after an edit. On with a fee: charged from `from` (default: the start month when the
   * fee is unchanged, else this month). Off, or a fee of 0: charged up to `until` (default: this month).
   */
  private async transportChange(student: Student, transport: NonNullable<StudentUpdate['transport']> | null, until?: string): Promise<TransportPeriod[]> {
    const session = await this.sessions.findOneByOrFail({ id: RequestContext.sessionId() });
    const months = monthsBetween(session.startDate, session.endDate);
    const now = todayIso().slice(0, 7);
    const thisMonth = now < months[0]! ? months[0]! : now > months.at(-1)! ? months.at(-1)! : now;
    const current = periodsOf(student.transport, student.extra);
    if (transport && transport.fee > 0) {
      const open = current.find((p) => p.until === null);
      const from = transport.from ?? (open && open.fee === transport.fee ? open.from : thisMonth);
      // A start in the next 12 months is allowed too: route fees are revised for the next session before it is set up.
      if (transport.from) this.checkSessionMonth(session, transport.from, 'transport.from', 12);
      return startTransport(current, transport.fee, from);
    }
    if (until) this.checkSessionMonth(session, until, 'transportUntil');
    return stopTransport(current, until ?? thisMonth);
  }

  /** `ahead`: also accept that many months after the session ends. */
  private checkSessionMonth(session: AcademicSession, month: string, path: string, ahead = 0) {
    const months = monthsBetween(session.startDate, session.endDate);
    const last = months.at(-1)!;
    const [y, m] = last.split('-').map(Number) as [number, number];
    const limit = new Date(Date.UTC(y, m - 1 + ahead, 1)).toISOString().slice(0, 7);
    if (!months.includes(month) && !(ahead > 0 && month > last && month <= limit)) {
      throw RuleViolation('Pick a month of this session', [{ path, message: `${month} is outside session ${session.name}` }]);
    }
  }

  /**
   * First billed month for an admission in this session. Only an admission after the session's first
   * month can start later; the form's answer wins, else the school's policy, and 'ask' requires an answer.
   */
  async feeStartFor(admissionDate: string, session: AcademicSession, choice?: 'session' | 'admission'): Promise<string | null> {
    const month = admissionDate.slice(0, 7);
    if (month <= session.startDate.slice(0, 7) || month > session.endDate.slice(0, 7)) return null;
    let pick: 'session' | 'admission' | 'ask' | undefined = choice;
    if (!pick) pick = (await this.schools.findOneByOrFail({ id: RequestContext.schoolId() })).feeStartPolicy;
    if (pick === 'ask') {
      throw RuleViolation('This is a mid-session admission: choose whether fees start from the session start or the admission month', [
        { path: 'feeStart', message: 'Choose when fees start' },
      ]);
    }
    return pick === 'admission' ? month : null;
  }

  /** Students keep their history: removal is a soft delete and only when no fee was ever paid. */
  async remove(id: string) {
    await this.students.get(id);
    const paid = await this.ledger.settled([id]);
    if ((paid.get(id)?.size ?? 0) > 0) throw RuleViolation('Fees were collected for this student. Mark them InActive or Left instead.');
    await this.students.softRemove(id);
    await this.audit.record('delete', 'Student', id);
  }

  /** Moves students into another session's classes (one enrolment per session). */
  async promote(input: PromoteInput) {
    const schoolId = RequestContext.schoolId();
    const target = await this.sessions.findOneBy({ id: input.toSessionId, schoolId });
    if (!target) throw RuleViolation('Target session not found');
    if (target.id === RequestContext.sessionId()) throw RuleViolation('Pick a different session to promote into');
    const current = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId });
    if (current && target.startDate <= current.startDate) throw RuleViolation(`Students can only be promoted into a later session than ${current.name}`);
    return this.tx.run(async (m) => {
      let moved = 0;
      for (const move of input.moves) {
        await this.students.get(move.studentId);
        await this.checkClass(move.classId, move.section);
        const repo = m.getRepository(Enrolment);
        const existing = await repo.findOneBy({ schoolId, sessionId: target.id, studentId: move.studentId });
        if (existing) {
          Object.assign(existing, { classId: move.classId, section: move.section });
          await repo.save(existing);
        } else {
          await repo.insert({ id: newId(), schoolId, sessionId: target.id, studentId: move.studentId, classId: move.classId, section: move.section, rollNo: null });
        }
        moved++;
      }
      await this.audit.record('students.promoted', 'AcademicSession', target.id, { count: moved });
      return { moved };
    });
  }

  /** Promotion: where students of this class-section already sit in the target session. */
  async promotionTargets(toSessionId: string, classId: string, section: string) {
    const rows: Array<{ student_id: string; class_id: string; label: string; section: string }> = await this.sessions.manager.query(
      `SELECT t.student_id, t.class_id, c.name || '-' || c.stream AS label, t.section
       FROM enrolments e
       JOIN enrolments t ON t.student_id = e.student_id AND t.session_id = $3 AND t.deleted_at IS NULL
       JOIN classes c ON c.id = t.class_id
       WHERE e.school_id = $1 AND e.session_id = $2 AND e.class_id = $4 AND e.section = $5 AND e.deleted_at IS NULL`,
      [RequestContext.schoolId(), RequestContext.sessionId(), toSessionId, classId, section],
    );
    return rows.map((r) => ({ studentId: r.student_id, classId: r.class_id, classLabel: r.label, section: r.section }));
  }

  /** Counts for the student dashboard cards. */
  async stats() {
    const rows = await this.enrolments
      .qb('e')
      .innerJoin('e.student', 's', 's.deletedAt IS NULL')
      .innerJoin('e.schoolClass', 'c')
      .select(['c.id AS "classId"', "c.name || '-' || c.stream AS label", 'c.sortOrder AS "sortOrder"', 's.gender AS gender', 's.status AS status', 'COUNT(*)::int AS count'])
      .groupBy('c.id, c.name, c.stream, c.sortOrder, s.gender, s.status')
      .getRawMany<{ classId: string; label: string; sortOrder: number; gender: string | null; status: string; count: number }>();
    const byClass = new Map<string, { classId: string; label: string; sortOrder: number; total: number; male: number; female: number }>();
    let total = 0;
    let active = 0;
    let male = 0;
    let female = 0;
    for (const r of rows) {
      const c = byClass.get(r.classId) ?? { classId: r.classId, label: r.label, sortOrder: r.sortOrder, total: 0, male: 0, female: 0 };
      c.total += r.count;
      if (r.gender === 'Male') c.male += r.count;
      if (r.gender === 'Female') c.female += r.count;
      byClass.set(r.classId, c);
      total += r.count;
      if (r.status === 'Active') active += r.count;
      if (r.gender === 'Male') male += r.count;
      if (r.gender === 'Female') female += r.count;
    }
    return { total, active, male, female, byClass: [...byClass.values()].sort((a, b) => a.sortOrder - b.sortOrder) };
  }
}
