import { Body, Controller, Delete, Get, HttpCode, Injectable, Param, Patch, Post } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { RuleViolation } from '../../common/errors/app-error.js';
import { amount, idParam, uuid, patchOf } from '../../common/http/schemas.js';
import { newId } from '../../common/utils/id.js';
import { money } from '../../common/utils/money.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { AdmissionFormFee, Counselor, PreviousSchool } from './entities/admission-masters.entities.js';

// ---- schemas ----------------------------------------------------------------------------------

const previousSchoolSchema = z.strictObject({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(2).max(240),
  state: z.string().trim().min(2).max(60),
  district: z.string().trim().min(2).max(60),
  pin: z
    .union([z.string().trim().regex(/^[1-9]\d{5}$/, 'PIN is 6 digits'), z.literal('')])
    .optional()
    .transform((v) => v || null),
});
type PreviousSchoolInput = z.infer<typeof previousSchoolSchema>;

const counselorSchema = z.strictObject({
  staffId: uuid,
  classIds: z.array(uuid).max(60).default([]),
  expense: amount.default(0),
  active: z.boolean().default(true),
});
type CounselorInput = z.infer<typeof counselorSchema>;
const counselorUpdateSchema = patchOf(counselorSchema.omit({ staffId: true }));
type CounselorUpdate = z.infer<typeof counselorUpdateSchema>;

const formFeeSchema = z
  .strictObject({ classId: uuid, amount: amount.refine((n) => n > 0, 'Must be more than zero'), commission: amount })
  .refine((v) => v.commission <= v.amount, { path: ['commission'], message: 'Commission cannot be more than the form amount' });
type FormFeeInput = z.infer<typeof formFeeSchema>;

const unique = (message: string, path = 'name') => RuleViolation(message, [{ path, message }]);
const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === '23505';
const classLabel = (c: SchoolClass) => `${c.name}-${c.stream}`;

// ---- service ----------------------------------------------------------------------------------

@Injectable()
export class AdmissionMastersService {
  constructor(
    @InjectScoped(PreviousSchool) private readonly schools: ScopedRepository<PreviousSchool>,
    @InjectScoped(Counselor) private readonly counselors: ScopedRepository<Counselor>,
    @InjectScoped(AdmissionFormFee) private readonly formFees: ScopedRepository<AdmissionFormFee>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  private async classMap() {
    return new Map((await this.classes.find({ withDeleted: true })).map((c) => [c.id, c]));
  }

  private async checkClasses(ids: string[], path = 'classIds') {
    if (!ids.length) return;
    const found = await this.classes.count({ id: In([...new Set(ids)]) });
    if (found !== new Set(ids).size) throw RuleViolation('One of the classes does not exist', [{ path, message: 'Pick classes of this school' }]);
  }

  // ---- previous schools ----

  async listSchools() {
    const rows = await this.schools.find({ order: { name: 'ASC' } });
    const usage: Array<{ id: string; count: number; classes: string[] | null }> = await this.db.query(
      `SELECT e.previous_school_id AS id, COUNT(*)::int AS count, array_agg(DISTINCT e.previous_class_id) FILTER (WHERE e.previous_class_id IS NOT NULL) AS classes
         FROM enquiries e WHERE e.school_id = $1 AND e.deleted_at IS NULL AND e.previous_school_id IS NOT NULL GROUP BY 1`,
      [RequestContext.schoolId()],
    );
    const byId = new Map(usage.map((u) => [u.id, u]));
    const classes = await this.classMap();
    return {
      items: rows.map((s) => {
        const u = byId.get(s.id);
        return {
          id: s.id,
          name: s.name,
          address: s.address,
          state: s.state,
          district: s.district,
          pin: s.pin,
          enquiryCount: u?.count ?? 0,
          classes: (u?.classes ?? [])
            .map((id) => classes.get(id))
            .filter((c): c is SchoolClass => !!c)
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map(classLabel),
        };
      }),
    };
  }

  async saveSchool(id: string | null, input: PreviousSchoolInput) {
    const row = id ? await this.schools.get(id) : this.schools.create({ id: newId() });
    Object.assign(row, input);
    try {
      await this.schools.save(row);
    } catch (err) {
      if (isUniqueViolation(err)) throw unique(`${input.name} is already in the list`);
      throw err;
    }
    await this.audit.record(id ? 'update' : 'create', 'PreviousSchool', row.id, input);
    return row;
  }

  async removeSchool(id: string) {
    const row = await this.schools.get(id);
    const used = await this.db.query(`SELECT COUNT(*)::int AS n FROM enquiries WHERE school_id = $1 AND previous_school_id = $2 AND deleted_at IS NULL`, [RequestContext.schoolId(), id]);
    if (used[0].n) throw RuleViolation(`${row.name} is on ${used[0].n} enquir${used[0].n === 1 ? 'y' : 'ies'} and cannot be deleted. Edit it instead.`);
    await this.schools.softRemove(id);
    await this.audit.record('delete', 'PreviousSchool', id);
  }

  // ---- counselors ----

  async listCounselors() {
    const rows = await this.counselors.find({ order: { createdAt: 'ASC' } });
    const staff = new Map((await this.staff.find({ where: { id: In(rows.map((r) => r.staffId)) }, withDeleted: true })).map((s) => [s.id, s]));
    const assigned: Array<{ id: string; total: number; open: number }> = await this.db.query(
      `SELECT counselor_id AS id, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status IN ('Open', 'Follow Up'))::int AS open
         FROM enquiries WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL AND counselor_id IS NOT NULL GROUP BY 1`,
      [RequestContext.schoolId(), RequestContext.sessionId()],
    );
    const counts = new Map(assigned.map((a) => [a.id, a]));
    const classes = await this.classMap();
    return {
      items: rows.map((c) => {
        const s = staff.get(c.staffId);
        return {
          id: c.id,
          staffId: c.staffId,
          name: s ? fullName(s.firstName, s.middleName, s.lastName) : '—',
          empCode: s?.empCode ?? null,
          designation: s?.designation ?? null,
          mobile: s?.mobile ?? null,
          classIds: c.classIds,
          classes: c.classIds.map((id) => classes.get(id)).filter((x): x is SchoolClass => !!x).sort((a, b) => a.sortOrder - b.sortOrder).map(classLabel),
          expense: c.expense,
          active: c.active,
          assigned: counts.get(c.id)?.total ?? 0,
          open: counts.get(c.id)?.open ?? 0,
        };
      }),
    };
  }

  async createCounselor(input: CounselorInput) {
    const member = await this.staff.get(input.staffId);
    if (!member.active) throw RuleViolation(`${fullName(member.firstName, member.middleName, member.lastName)} is de-activated`, [{ path: 'staffId', message: 'Pick an active staff member' }]);
    await this.checkClasses(input.classIds);
    const row = this.counselors.create({ id: newId(), ...input, classIds: [...new Set(input.classIds)], expense: money(input.expense) });
    try {
      await this.counselors.save(row);
    } catch (err) {
      if (isUniqueViolation(err)) throw unique('This staff member is already a counselor', 'staffId');
      throw err;
    }
    await this.audit.record('create', 'Counselor', row.id, { staffId: input.staffId });
    return row;
  }

  async updateCounselor(id: string, input: CounselorUpdate) {
    const row = await this.counselors.get(id);
    if (input.classIds) await this.checkClasses(input.classIds);
    Object.assign(row, input, input.classIds ? { classIds: [...new Set(input.classIds)] } : {});
    await this.counselors.save(row);
    await this.audit.record('update', 'Counselor', id, input);
    return row;
  }

  async removeCounselor(id: string) {
    await this.counselors.get(id);
    const open = await this.db.query(
      `SELECT COUNT(*)::int AS n FROM enquiries WHERE school_id = $1 AND counselor_id = $2 AND deleted_at IS NULL`,
      [RequestContext.schoolId(), id],
    );
    if (open[0].n) throw RuleViolation(`This counselor has ${open[0].n} enquir${open[0].n === 1 ? 'y' : 'ies'}. Mark them inactive instead, so new enquiries go to others.`);
    await this.counselors.softRemove(id);
    await this.audit.record('delete', 'Counselor', id);
  }

  /**
   * The counselor a new enquiry goes to: active, covering the class (or every class),
   * with the fewest open enquiries this session. Null when there is none.
   */
  async pickCounselor(classId: string | null): Promise<string | null> {
    const rows: Array<{ id: string }> = await this.db.query(
      `SELECT c.id FROM counselors c
         LEFT JOIN enquiries e ON e.counselor_id = c.id AND e.session_id = $2 AND e.deleted_at IS NULL AND e.status IN ('Open', 'Follow Up')
        WHERE c.school_id = $1 AND c.deleted_at IS NULL AND c.active
          AND (jsonb_array_length(c.class_ids) = 0 OR ($3::text IS NOT NULL AND c.class_ids ? $3::text))
        GROUP BY c.id, c.created_at
        ORDER BY (jsonb_array_length(c.class_ids) = 0), COUNT(e.id), c.created_at
        LIMIT 1`,
      [RequestContext.schoolId(), RequestContext.sessionId(), classId],
    );
    return rows[0]?.id ?? null;
  }

  // ---- form fees ----

  async listFormFees() {
    const rows = await this.formFees.find();
    const classes = await this.classMap();
    return {
      items: rows
        .map((f) => ({ f, c: classes.get(f.classId) }))
        .sort((a, b) => (a.c?.sortOrder ?? 0) - (b.c?.sortOrder ?? 0))
        .map(({ f, c }) => ({ id: f.id, classId: f.classId, className: c ? classLabel(c) : '—', amount: f.amount, commission: f.commission })),
    };
  }

  async saveFormFee(id: string | null, input: FormFeeInput) {
    await this.checkClasses([input.classId], 'classId');
    const row = id ? await this.formFees.get(id) : this.formFees.create({ id: newId() });
    Object.assign(row, { classId: input.classId, amount: money(input.amount), commission: money(input.commission) });
    try {
      await this.formFees.save(row);
    } catch (err) {
      if (isUniqueViolation(err)) throw unique('This class already has a form fee. Edit that one.', 'classId');
      throw err;
    }
    await this.audit.record(id ? 'update' : 'create', 'AdmissionFormFee', row.id, input);
    return row;
  }

  async removeFormFee(id: string) {
    await this.formFees.softRemove(id);
    await this.audit.record('delete', 'AdmissionFormFee', id);
  }

  /** Staff who are not counselors yet, for "Link Existing Staff". */
  async staffChoices() {
    const taken = new Set((await this.counselors.find()).map((c) => c.staffId));
    const rows = await this.staff.find({ where: { active: true }, order: { firstName: 'ASC' } });
    return {
      items: rows
        .filter((s) => !taken.has(s.id))
        .map((s) => ({ id: s.id, name: fullName(s.firstName, s.middleName, s.lastName), empCode: s.empCode, designation: s.designation })),
    };
  }
}

// ---- controllers ------------------------------------------------------------------------------

@RequirePermissions('admission.view')
@Controller('previous-schools')
export class PreviousSchoolsController {
  constructor(private readonly service: AdmissionMastersService) {}

  @Get() list() { return this.service.listSchools(); }
  @RequirePermissions('admission.manage') @Post() create(@Body({ schema: previousSchoolSchema }) b: PreviousSchoolInput) { return this.service.saveSchool(null, b); }
  @RequirePermissions('admission.manage') @Patch(':id') update(@Param('id', idParam) id: string, @Body({ schema: previousSchoolSchema }) b: PreviousSchoolInput) { return this.service.saveSchool(id, b); }
  @RequirePermissions('admission.manage') @Delete(':id') @HttpCode(204) remove(@Param('id', idParam) id: string) { return this.service.removeSchool(id); }
}

@RequirePermissions('admission.view')
@Controller('counselors')
export class CounselorsController {
  constructor(private readonly service: AdmissionMastersService) {}

  @Get() list() { return this.service.listCounselors(); }
  @RequirePermissions('admission.manage') @Get('staff-choices') staffChoices() { return this.service.staffChoices(); }
  @RequirePermissions('admission.manage') @Post() create(@Body({ schema: counselorSchema }) b: CounselorInput) { return this.service.createCounselor(b); }
  @RequirePermissions('admission.manage') @Patch(':id') update(@Param('id', idParam) id: string, @Body({ schema: counselorUpdateSchema }) b: CounselorUpdate) { return this.service.updateCounselor(id, b); }
  @RequirePermissions('admission.manage') @Delete(':id') @HttpCode(204) remove(@Param('id', idParam) id: string) { return this.service.removeCounselor(id); }
}

@RequirePermissions('admission.view')
@Controller('admission-form-fees')
export class FormFeesController {
  constructor(private readonly service: AdmissionMastersService) {}

  @Get() list() { return this.service.listFormFees(); }
  @RequirePermissions('admission.manage') @Post() create(@Body({ schema: formFeeSchema }) b: FormFeeInput) { return this.service.saveFormFee(null, b); }
  @RequirePermissions('admission.manage') @Patch(':id') update(@Param('id', idParam) id: string, @Body({ schema: formFeeSchema }) b: FormFeeInput) { return this.service.saveFormFee(id, b); }
  @RequirePermissions('admission.manage') @Delete(':id') @HttpCode(204) remove(@Param('id', idParam) id: string) { return this.service.removeFormFee(id); }
}

