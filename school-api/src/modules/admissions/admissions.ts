import { Body, Controller, Get, Injectable, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { RuleViolation } from '../../common/errors/app-error.js';
import { listQueryWith, paginate } from '../../common/http/pagination.js';
import { idParam, isoDate, name, optionalEmail, optionalMobile, optionalText, uuid, patchOf } from '../../common/http/schemas.js';
import { addDays } from '../../common/utils/dates.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository, scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { localToday } from '../attendance/attendance.rules.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { AdmissionMastersService, CounselorsController, FormFeesController, PreviousSchoolsController } from './admission-masters.js';
import { AdmissionFormFee, Counselor, EnquiryFollowUp, FOLLOW_UP_OUTCOMES, PreviousSchool } from './entities/admission-masters.entities.js';
import { Enquiry, type EnquiryStatus } from './entities/enquiry.entity.js';

// ---- schemas ----------------------------------------------------------------------------------

const text = (max = 120) => optionalText(max);
const STATUSES = ['Open', 'Follow Up', 'Converted', 'Closed'] as const;

/** Required (spec asterisks): enquiry date and first name. Everything else is optional. */
export const enquirySchema = z.strictObject({
  enquiryDate: isoDate,
  classId: uuid.optional().nullable(),
  formNumber: text(40),
  source: text(40),
  nextFollowUp: isoDate.optional().nullable(),
  firstName: name.max(60),
  middleName: text(60),
  lastName: text(60),
  gender: z.enum(['Male', 'Female', 'Other']).optional().nullable(),
  community: text(20),
  category: text(20),
  mobile: optionalMobile,
  email: optionalEmail,
  fatherName: text(120),
  motherName: text(120),
  details: z.record(z.string(), z.unknown()).default({}),
  probability: z.coerce.number().int().min(0).max(100).optional().nullable(),
  remarks: text(1000),
  /** Omit to let the school's counselors share enquiries out; null leaves it unassigned. */
  counselorId: uuid.optional().nullable(),
  previousSchoolId: uuid.optional().nullable(),
  previousClassId: uuid.optional().nullable(),
});
export type EnquiryInput = z.infer<typeof enquirySchema>;
const enquiryUpdateSchema = patchOf(enquirySchema).extend({ status: z.enum(['Open', 'Follow Up', 'Closed']).optional() });
type EnquiryUpdate = z.infer<typeof enquiryUpdateSchema>;

const enquiryListSchema = listQueryWith({
  status: z.enum(STATUSES).optional(),
  classId: uuid.optional(),
  counselorId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  due: z.stringbool().optional(),
});
type EnquiryListQuery = z.infer<typeof enquiryListSchema>;

const followUpSchema = z
  .strictObject({
    followUpDate: isoDate,
    note: z.string().trim().min(2).max(1000),
    outcome: z.enum(FOLLOW_UP_OUTCOMES),
    nextFollowUp: isoDate.optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.outcome === 'Follow Up' && !v.nextFollowUp) ctx.addIssue({ code: 'custom', path: ['nextFollowUp'], message: 'When should they be called next?' });
    if (v.outcome === 'Closed' && v.nextFollowUp) ctx.addIssue({ code: 'custom', path: ['nextFollowUp'], message: 'A closed enquiry has no next follow-up' });
    if (v.nextFollowUp && v.nextFollowUp < v.followUpDate) ctx.addIssue({ code: 'custom', path: ['nextFollowUp'], message: 'Must be on or after the follow-up date' });
  });
type FollowUpInput = z.infer<typeof followUpSchema>;

const visualsSchema = z.object({ date: isoDate.optional() });

// ---- service ----------------------------------------------------------------------------------

const OPEN: EnquiryStatus[] = ['Open', 'Follow Up'];

interface Names {
  classes: Map<string, string>;
  counselors: Map<string, { name: string; staffId: string }>;
  schools: Map<string, string>;
  followUps: Map<string, number>;
}

const toEnquiry = (e: Enquiry, n?: Partial<Names>) => ({
  id: e.id,
  enquiryNo: e.enquiryNo,
  enquiryDate: e.enquiryDate,
  classId: e.classId,
  classLabel: n?.classes?.get(e.classId ?? '') ?? '',
  formNumber: e.formNumber,
  source: e.source,
  nextFollowUp: e.nextFollowUp,
  firstName: e.firstName,
  middleName: e.middleName,
  lastName: e.lastName,
  name: fullName(e.firstName, e.middleName, e.lastName),
  gender: e.gender,
  community: e.community,
  category: e.category,
  mobile: e.mobile,
  email: e.email,
  fatherName: e.fatherName,
  motherName: e.motherName,
  details: e.details,
  probability: e.probability,
  status: e.status,
  remarks: e.remarks,
  studentId: e.studentId,
  convertedOn: e.convertedOn,
  counselorId: e.counselorId,
  counselor: e.counselorId ? (n?.counselors?.get(e.counselorId)?.name ?? null) : null,
  previousSchoolId: e.previousSchoolId,
  previousSchool: e.previousSchoolId ? (n?.schools?.get(e.previousSchoolId) ?? null) : null,
  previousClassId: e.previousClassId,
  previousClass: e.previousClassId ? (n?.classes?.get(e.previousClassId) ?? null) : null,
  followUps: n?.followUps?.get(e.id) ?? 0,
  createdAt: e.createdAt,
});

@Injectable()
export class EnquiriesService {
  constructor(
    @InjectScoped(Enquiry) private readonly enquiries: ScopedRepository<Enquiry>,
    @InjectScoped(EnquiryFollowUp) private readonly followUps: ScopedRepository<EnquiryFollowUp>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectScoped(Counselor) private readonly counselors: ScopedRepository<Counselor>,
    @InjectScoped(PreviousSchool) private readonly schools: ScopedRepository<PreviousSchool>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    private readonly masters: AdmissionMastersService,
    private readonly sequences: SequenceService,
    private readonly tx: TransactionService,
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  /** Labels for classes, counselors and previous schools, plus follow-up counts for some enquiries. */
  private async names(enquiryIds: string[] = []): Promise<Names> {
    const [classes, counselors, schools] = await Promise.all([
      this.classes.find({ withDeleted: true }),
      this.counselors.find({ withDeleted: true }),
      this.schools.find({ withDeleted: true }),
    ]);
    const staff = new Map((await this.staff.find({ where: { id: In(counselors.map((c) => c.staffId)) }, withDeleted: true })).map((s) => [s.id, s]));
    const counts: Array<{ id: string; n: number }> = enquiryIds.length
      ? await this.followUps.qb('f').select('f.enquiryId', 'id').addSelect('COUNT(*)::int', 'n').andWhere('f.enquiryId IN (:...ids)', { ids: enquiryIds }).groupBy('f.enquiryId').getRawMany()
      : [];
    return {
      classes: new Map(classes.map((c) => [c.id, `${c.name}-${c.stream}`])),
      counselors: new Map(
        counselors.map((c) => {
          const s = staff.get(c.staffId);
          return [c.id, { name: s ? fullName(s.firstName, s.middleName, s.lastName) : '—', staffId: c.staffId }];
        }),
      ),
      schools: new Map(schools.map((s) => [s.id, s.name])),
      followUps: new Map(counts.map((c) => [c.id, c.n])),
    };
  }

  /** Checks the ids an enquiry points at belong to this school. */
  private async checkLinks(input: Partial<EnquiryInput>) {
    const bad = (path: string, message: string) => RuleViolation(message, [{ path, message }]);
    if (input.classId && !(await this.classes.exists({ id: input.classId }))) throw bad('classId', 'Pick a class of this school');
    if (input.previousClassId && !(await this.classes.exists({ id: input.previousClassId }))) throw bad('previousClassId', 'Pick a class of this school');
    if (input.previousSchoolId && !(await this.schools.exists({ id: input.previousSchoolId }))) throw bad('previousSchoolId', 'Pick a school from the Previous School list');
    if (input.counselorId && !(await this.counselors.exists({ id: input.counselorId, active: true }))) throw bad('counselorId', 'Pick an active counselor');
  }

  async list(query: EnquiryListQuery) {
    const qb = this.enquiries.qb('e');
    if (query.status) qb.andWhere('e.status = :st', { st: query.status });
    if (query.classId) qb.andWhere('e.classId = :cid', { cid: query.classId });
    if (query.counselorId) qb.andWhere('e.counselorId = :coid', { coid: query.counselorId });
    if (query.from) qb.andWhere('e.enquiryDate >= :from', { from: query.from });
    if (query.to) qb.andWhere('e.enquiryDate <= :to', { to: query.to });
    if (query.due) qb.andWhere("e.nextFollowUp <= :today AND e.status IN ('Open', 'Follow Up')", { today: localToday() });
    const page = await paginate(
      qb,
      query,
      {
        search: ['e.first_name', 'e.last_name', 'e.mobile', 'e.enquiry_no', 'e.father_name'],
        sortable: { date: 'e.enquiryDate', followUp: 'e.nextFollowUp', name: 'e.firstName' },
        defaultSort: 'e.enquiryDate',
      },
      (e) => e,
    );
    const n = await this.names(page.items.map((e) => e.id));
    return { ...page, items: page.items.map((e) => toEnquiry(e, n)) };
  }

  async get(id: string) {
    const e = await this.enquiries.get(id);
    const n = await this.names([id]);
    const history = await this.followUps.find({ where: { enquiryId: id }, order: { followUpDate: 'DESC', createdAt: 'DESC' } });
    const users: Array<{ id: string; name: string }> = history.length
      ? await this.db.query(`SELECT id, name FROM users WHERE id = ANY($1::uuid[])`, [[...new Set(history.map((h) => h.createdBy))]])
      : [];
    const by = new Map(users.map((u) => [u.id, u.name]));
    return {
      ...toEnquiry(e, n),
      history: history.map((h) => ({ id: h.id, followUpDate: h.followUpDate, note: h.note, outcome: h.outcome, nextFollowUp: h.nextFollowUp, by: by.get(h.createdBy) ?? null, createdAt: h.createdAt })),
    };
  }

  async create(input: EnquiryInput) {
    await this.checkLinks(input);
    if (input.nextFollowUp && input.nextFollowUp < input.enquiryDate) throw RuleViolation('Next follow-up cannot be before the enquiry date', [{ path: 'nextFollowUp', message: 'On or after the enquiry date' }]);
    const counselorId = input.counselorId === undefined ? await this.masters.pickCounselor(input.classId ?? null) : input.counselorId;
    const enquiryNo = await this.sequences.format(RequestContext.schoolId(), `enq:${RequestContext.sessionId()}`, 'ENQ-', 4);
    const row = await this.enquiries.save(
      this.enquiries.create({ ...input, counselorId, id: newId(), enquiryNo, status: 'Open', studentId: null, convertedOn: null }),
    );
    await this.audit.record('create', 'Enquiry', row.id, { enquiryNo, counselorId });
    return this.get(row.id);
  }

  async update(id: string, input: EnquiryUpdate) {
    const row = await this.enquiries.get(id);
    if (row.status === 'Converted') throw RuleViolation('A converted enquiry cannot be changed: the student record holds the details now');
    await this.checkLinks(input);
    Object.assign(row, input);
    await this.enquiries.save(row);
    await this.audit.record('update', 'Enquiry', id, input);
    return this.get(id);
  }

  /** Logs a call or visit and moves the enquiry on: Follow Up with the next date, or Closed. */
  async addFollowUp(id: string, input: FollowUpInput) {
    if (input.followUpDate > localToday()) throw RuleViolation('A follow-up cannot be logged for a future date', [{ path: 'followUpDate', message: 'Today or earlier' }]);
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`enquiry:${id}`]);
      const row = await this.enquiries.get(id);
      if (!OPEN.includes(row.status)) throw RuleViolation(`This enquiry is ${row.status}; follow-ups are only for open enquiries`);
      if (input.followUpDate < row.enquiryDate) throw RuleViolation('A follow-up cannot be before the enquiry date', [{ path: 'followUpDate', message: 'On or after the enquiry date' }]);
      await this.followUps.save(this.followUps.create({ id: newId(), enquiryId: id, ...input, nextFollowUp: input.nextFollowUp ?? null, createdBy: RequestContext.actor().userId }));
      row.status = input.outcome;
      row.nextFollowUp = input.nextFollowUp ?? null;
      await this.enquiries.save(row);
    });
    await this.audit.record('followup', 'Enquiry', id, input);
    return this.get(id);
  }

  /** Marks converted once the student is admitted, linking the two. */
  async convert(id: string, studentId: string) {
    const row = await this.enquiries.get(id);
    if (row.status === 'Converted') throw RuleViolation('This enquiry is already converted');
    const student = await this.db.query(`SELECT 1 FROM students WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL`, [studentId, RequestContext.schoolId()]);
    if (!student.length) throw RuleViolation('Student not found in this school', [{ path: 'studentId', message: 'Unknown student' }]);
    row.status = 'Converted' satisfies EnquiryStatus;
    row.studentId = studentId;
    row.convertedOn = localToday();
    row.nextFollowUp = null;
    await this.enquiries.save(row);
    await this.audit.record('enquiry.converted', 'Enquiry', id, { studentId });
    return this.get(id);
  }

  async stats() {
    const today = localToday();
    const rows = await this.enquiries.qb('e').select(['e.status AS status', 'COUNT(*)::int AS count']).groupBy('e.status').getRawMany<{ status: string; count: number }>();
    const due = await this.enquiries
      .qb('e')
      .andWhere("e.nextFollowUp <= :today AND e.status IN ('Open', 'Follow Up')", { today })
      .getCount();
    const week = await this.enquiries.qb('e').andWhere('e.enquiryDate >= :from', { from: addDays(today, -6) }).getCount();
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, rows.find((r) => r.status === s)?.count ?? 0]));
    return { total: rows.reduce((a, r) => a + r.count, 0), byStatus, followUpsDue: due, thisWeek: week };
  }

  /**
   * Admission Visuals for one day, three lenses:
   * counselor = follow-ups due that day (only the signed-in counselor's, when they are one),
   * principal = new enquiries received that day,
   * management = everything that happened that day (new, follow-ups logged, converted).
   */
  async visuals(date = localToday()) {
    const me = RequestContext.actor().staffId;
    const mine = me ? await this.counselors.findOne({ staffId: me }) : null;
    const month = date.slice(0, 7);
    const [newRows, dueRows, convertedRows, logged, stats] = await Promise.all([
      this.enquiries.find({ where: { enquiryDate: date }, order: { createdAt: 'ASC' } }),
      this.enquiries.qb('e').andWhere("e.nextFollowUp <= :date AND e.status IN ('Open', 'Follow Up')", { date }).orderBy('e.nextFollowUp', 'ASC').getMany(),
      this.enquiries.find({ where: { convertedOn: date } }),
      this.followUps.find({ where: { followUpDate: date }, order: { createdAt: 'ASC' } }),
      this.enquiries
        .qb('e')
        .select('COUNT(*)::int', 'total')
        .addSelect("COUNT(*) FILTER (WHERE e.status = 'Converted')::int", 'converted')
        .addSelect("COUNT(*) FILTER (WHERE to_char(e.convertedOn, 'YYYY-MM') = :month)::int", 'convertedMonth')
        .setParameter('month', month)
        .getRawOne<{ total: number; converted: number; convertedMonth: number }>(),
    ]);
    const loggedEnquiries = await this.enquiries.find({ where: { id: In([...new Set(logged.map((l) => l.enquiryId))]) } });
    const all = [...newRows, ...dueRows, ...convertedRows, ...loggedEnquiries];
    const n = await this.names();
    const byId = new Map(all.map((e) => [e.id, e]));
    const time = (d: Date) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
    const row = (e: Enquiry, what: string, at: string) => ({
      id: e.id,
      enquiryNo: e.enquiryNo,
      studentName: fullName(e.firstName, e.middleName, e.lastName),
      className: n.classes.get(e.classId ?? '') ?? '—',
      counselorId: e.counselorId,
      counselor: e.counselorId ? (n.counselors.get(e.counselorId)?.name ?? '—') : 'Not assigned',
      time: at,
      what,
      mobile: e.mobile,
      status: e.status,
    });

    const counselorView = dueRows
      .filter((e) => !mine || e.counselorId === mine.id)
      .map((e) => row(e, e.nextFollowUp! < date ? `Follow-up overdue since ${e.nextFollowUp}` : 'Follow-up due', e.nextFollowUp === date ? 'Today' : 'Overdue'));
    const principalView = newRows.map((e) => row(e, `New enquiry${e.source ? ` · ${e.source}` : ''}`, time(e.createdAt)));
    const managementView = [
      ...newRows.map((e) => ({ at: e.createdAt, r: row(e, 'New enquiry', time(e.createdAt)) })),
      ...logged.map((l) => ({ at: l.createdAt, r: row(byId.get(l.enquiryId)!, l.outcome === 'Closed' ? 'Follow-up · closed' : 'Follow-up logged', time(l.createdAt)) })),
      ...convertedRows.map((e) => ({ at: e.updatedAt, r: row(e, 'Converted to admission', time(e.updatedAt)) })),
    ]
      .filter((x) => x.r.studentName)
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map((x) => x.r);

    return {
      date,
      counselorScope: mine ? 'mine' : 'all',
      stats: {
        enquiries: newRows.length,
        followUpsDue: dueRows.length,
        convertedThisMonth: stats?.convertedMonth ?? 0,
        conversionRate: stats?.total ? Math.round((stats.converted / stats.total) * 100) : 0,
      },
      counselorView,
      principalView,
      managementView,
    };
  }
}

// ---- controller -------------------------------------------------------------------------------

@RequirePermissions('admission.view')
@Controller('enquiries')
export class EnquiriesController {
  constructor(private readonly enquiries: EnquiriesService) {}

  @Get()
  list(@Query({ schema: enquiryListSchema }) q: EnquiryListQuery) {
    return this.enquiries.list(q);
  }

  @Get('stats')
  stats() {
    return this.enquiries.stats();
  }

  @Get('visuals')
  visuals(@Query({ schema: visualsSchema }) q: { date?: string }) {
    return this.enquiries.visuals(q.date);
  }

  @Get(':id')
  get(@Param('id', idParam) id: string) {
    return this.enquiries.get(id);
  }

  @RequirePermissions('admission.manage')
  @Post()
  create(@Body({ schema: enquirySchema }) body: EnquiryInput) {
    return this.enquiries.create(body);
  }

  @RequirePermissions('admission.manage')
  @Patch(':id')
  update(@Param('id', idParam) id: string, @Body({ schema: enquiryUpdateSchema }) body: EnquiryUpdate) {
    return this.enquiries.update(id, body);
  }

  @RequirePermissions('admission.manage')
  @Post(':id/followups')
  addFollowUp(@Param('id', idParam) id: string, @Body({ schema: followUpSchema }) body: FollowUpInput) {
    return this.enquiries.addFollowUp(id, body);
  }

  @RequirePermissions('admission.manage', 'students.edit')
  @Post(':id/convert')
  convert(@Param('id', idParam) id: string, @Body({ schema: z.strictObject({ studentId: uuid }) }) body: { studentId: string }) {
    return this.enquiries.convert(id, body.studentId);
  }
}

@Module({
  controllers: [EnquiriesController, PreviousSchoolsController, CounselorsController, FormFeesController],
  providers: [
    scopedRepository(Enquiry, { session: true }),
    scopedRepository(EnquiryFollowUp, { session: true, label: 'Follow-up' }),
    scopedRepository(AdmissionFormFee, { session: true, label: 'Form fee' }),
    scopedRepository(PreviousSchool, { label: 'Previous school' }),
    scopedRepository(Counselor, { label: 'Counselor' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    scopedRepository(Staff, { label: 'Staff' }),
    AdmissionMastersService,
    EnquiriesService,
  ],
  exports: [EnquiriesService],
})
export class AdmissionsModule {}
