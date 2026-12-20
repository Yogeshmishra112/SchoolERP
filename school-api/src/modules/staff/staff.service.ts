import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { isPermission, PERMISSION_GROUPS, PRIMARY_ROLE_TO_ROLE, ROLE_DEFAULTS, type Role } from '../../common/auth/permissions.js';
import { AppError, Conflict, Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { paginate } from '../../common/http/pagination.js';
import { hashPassword } from '../../common/utils/crypto.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { Membership } from '../auth/entities/membership.entity.js';
import { User } from '../auth/entities/user.entity.js';
import { Department } from '../setup/entities/department.entity.js';
import { decodePhoto } from '../students/student-profile.service.js';
import { StaffPhoto } from './entities/staff-photo.entity.js';
import { Staff } from './entities/staff.entity.js';
import { staffSchema, type AccessInput, type StaffBulkInput, type StaffInput, type StaffListQuery, type StaffUpdate } from './staff.schemas.js';

/** Matches the UI's DemoStaff (plus detail fields). PAN and bank account are masked in lists. */
/** photoVersion: when the photo last changed (null: no photo), so the UI fetches a new one only after a change. */
export function toStaff(s: Staff, department?: string, detail = false, photoVersion: string | null = null) {
  return {
    id: s.id,
    photoVersion,
    empCode: s.empCode,
    name: fullName(s.firstName, s.middleName, s.lastName),
    firstName: s.firstName,
    middleName: s.middleName,
    lastName: s.lastName,
    gender: s.gender,
    primaryRole: s.primaryRole ?? '',
    designation: s.designation ?? '',
    departmentId: s.departmentId,
    department: department ?? '',
    mobile: s.mobile,
    email: s.email,
    joiningDate: s.joiningDate,
    employmentType: s.employmentType,
    paymentMode: s.paymentMode,
    biometricId: s.biometricId ?? '',
    salary: s.salary,
    active: s.active,
    hasLogin: Boolean(s.userId),
    ...(detail
      ? {
          maritalStatus: s.maritalStatus,
          dob: s.dob,
          altMobile: s.altMobile,
          pan: s.pan,
          address: s.address,
          parents: s.parents,
          bank: s.bank,
          leaveBalance: s.leaveBalance,
        }
      : {}),
  };
}

@Injectable()
export class StaffService {
  constructor(
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    @InjectScoped(Department) private readonly departments: ScopedRepository<Department>,
    @InjectScoped(StaffPhoto) private readonly photos: ScopedRepository<StaffPhoto>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Membership) private readonly memberships: Repository<Membership>,
    private readonly tx: TransactionService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
  ) {}

  private async departmentNames() {
    return new Map((await this.departments.find()).map((d) => [d.id, d.name]));
  }

  async list(query: StaffListQuery) {
    const qb = this.staff.qb('s');
    if (query.primaryRole) qb.andWhere('s.primaryRole = :r', { r: query.primaryRole });
    if (query.departmentId) qb.andWhere('s.departmentId = :d', { d: query.departmentId });
    if (query.active !== undefined) qb.andWhere('s.active = :a', { a: query.active });
    const page = await paginate(
      qb,
      query,
      {
        search: ['s.first_name', 's.last_name', 's.emp_code', 's.mobile', 's.email', 's.designation'],
        sortable: { name: 's.firstName', empCode: 's.empCode', joiningDate: 's.joiningDate' },
        defaultSort: 's.empCode',
      },
      (s) => s,
    );
    const [names, versions] = await Promise.all([this.departmentNames(), this.photoVersions(page.items.map((s) => s.id))]);
    return { ...page, items: page.items.map((s) => toStaff(s, names.get(s.departmentId ?? ''), false, versions.get(s.id) ?? null)) };
  }

  /** HR sees everyone; anyone else only their own profile. */
  private requireSelfOrHr(id: string) {
    const a = RequestContext.actor();
    if (a.isSuperAdmin || a.permissions.has('hr.view') || a.staffId === id) return;
    throw Forbidden('You can see only your own staff profile');
  }

  async get(id: string) {
    this.requireSelfOrHr(id);
    const s = await this.staff.get(id);
    const [dept, versions] = await Promise.all([
      s.departmentId ? this.departments.findOne({ id: s.departmentId }).then((d) => d?.name) : undefined,
      this.photoVersions([id]),
    ]);
    return toStaff(s, dept, true, versions.get(id) ?? null);
  }

  // ---- profile photo ----------------------------------------------------------------------------------------------

  /** When each staff member's photo last changed. */
  private async photoVersions(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const rows: Array<{ staff_id: string; updated_at: Date }> = await this.tx
      .manager()
      .query('SELECT staff_id, updated_at FROM staff_photos WHERE school_id = $1 AND staff_id = ANY($2::uuid[]) AND deleted_at IS NULL', [RequestContext.schoolId(), ids]);
    return new Map(rows.map((r) => [r.staff_id, new Date(r.updated_at).toISOString()]));
  }

  /** Colleagues' photos show in lists and pickers, so any staff login of the school may see one. */
  async getPhoto(id: string) {
    await this.staff.get(id);
    return this.photos.qb('p').addSelect('p.data').andWhere('p.staffId = :id', { id }).getOne();
  }

  /** HR, or the staff member themself. */
  async savePhoto(id: string, dataUrl: string) {
    this.requireSelfOrHr(id);
    await this.staff.get(id);
    const { mime, data } = decodePhoto(dataUrl);
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`staff-photo:${id}`]);
      const existing = await this.photos.findOne({ staffId: id });
      if (existing) await m.getRepository(StaffPhoto).update({ id: existing.id }, { mime, bytes: data.length, data });
      else await m.getRepository(StaffPhoto).insert({ id: newId(), schoolId: RequestContext.schoolId(), staffId: id, mime, bytes: data.length, data });
      await this.audit.record('staff.photo-saved', 'Staff', id, { bytes: data.length });
    });
    return { photoVersion: (await this.photoVersions([id])).get(id) ?? null };
  }

  async removePhoto(id: string) {
    this.requireSelfOrHr(id);
    await this.staff.get(id);
    const existing = await this.photos.findOne({ staffId: id });
    if (!existing) return { photoVersion: null };
    await this.photos.repo.delete({ id: existing.id, schoolId: RequestContext.schoolId() });
    await this.audit.record('staff.photo-removed', 'Staff', id, {});
    return { photoVersion: null };
  }

  private async checkRefs(input: { departmentId?: string | null; email?: string; mobile?: string }, exceptId?: string) {
    if (input.departmentId) await this.departments.get(input.departmentId);
    for (const field of ['email', 'mobile'] as const) {
      if (!input[field]) continue;
      const clash = await this.staff.findOne({ [field]: input[field] });
      if (clash && clash.id !== exceptId) throw Conflict(`Another staff member already uses this ${field}`);
    }
  }

  /** "Same as current" copies the current address into the permanent one. */
  private address(input: StaffInput['address']) {
    return input.sameAddress ? { ...input, permanent: { ...input.current } } : input;
  }

  async create(input: StaffInput) {
    await this.checkRefs(input);
    const empCode = await this.sequences.format(RequestContext.schoolId(), 'staff', 'EMP-', 4);
    const row = await this.staff.save(
      this.staff.create({ ...input, id: newId(), empCode, address: this.address(input.address), active: true, userId: null }),
    );
    await this.audit.record('create', 'Staff', row.id, { empCode, role: input.primaryRole });
    return this.get(row.id);
  }

  /**
   * Staff import from a spreadsheet. Every row is checked first (fields, the same mobile or email twice in the file or
   * already on another staff member); nothing is saved unless all rows pass, and then all are saved in one transaction.
   */
  async bulkCreate(input: StaffBulkInput) {
    const parsed = input.rows.map((row) => staffSchema.safeParse(row));
    const errors: Array<{ row: number; path: string; message: string }> = parsed.flatMap((p, i) =>
      p.success ? [] : p.error.issues.slice(0, 3).map((issue) => ({ row: i + 1, path: issue.path.join('.'), message: issue.message })),
    );
    const rows = parsed.map((p) => (p.success ? p.data : null));
    for (const field of ['mobile', 'email'] as const) {
      const seen = new Map<string, number>();
      for (const [i, r] of rows.entries()) {
        const v = r?.[field]?.toLowerCase();
        if (!v) continue;
        if (seen.has(v)) errors.push({ row: i + 1, path: field, message: `Same ${field} as row ${seen.get(v)}` });
        else seen.set(v, i + 1);
      }
      const values = [...seen.keys()];
      if (values.length) {
        const taken = await this.staff.qb('s').select(`lower(s.${field})`, 'v').where(`lower(s.${field}) IN (:...values)`, { values }).getRawMany<{ v: string }>();
        for (const t of taken) errors.push({ row: seen.get(t.v)!, path: field, message: `Another staff member already uses this ${field}` });
      }
    }
    for (const [i, r] of rows.entries()) {
      if (r?.departmentId && !(await this.departments.exists({ id: r.departmentId }))) errors.push({ row: i + 1, path: 'departmentId', message: 'Department not found' });
    }
    if (errors.length) {
      errors.sort((a, b) => a.row - b.row);
      throw RuleViolation(`${new Set(errors.map((e) => e.row)).size} row(s) have problems. Fix them and upload again.`, errors.slice(0, 50));
    }
    const valid = rows as StaffInput[];
    if (input.dryRun) return { ok: valid.length, created: 0, items: [] };
    return this.tx.run(async () => {
      const created: Array<{ row: number; id: string; empCode: string; name: string }> = [];
      for (const [i, row] of valid.entries()) {
        try {
          const s = await this.create(row);
          created.push({ row: i + 1, id: s.id, empCode: s.empCode, name: s.name });
        } catch (err) {
          if (err instanceof AppError) throw new AppError(err.getStatus(), err.code, `Row ${i + 1} (${row.firstName}): ${err.message}`, err.details);
          throw err;
        }
      }
      await this.audit.record('staff.bulk-created', 'Staff', created[0]?.id ?? null, { count: created.length });
      return { ok: valid.length, created: created.length, items: created };
    });
  }

  async update(id: string, input: StaffUpdate) {
    const row = await this.staff.get(id);
    await this.checkRefs(input, id);
    const { address, ...rest } = input;
    Object.assign(row, rest);
    if (address) row.address = this.address(address);
    await this.staff.save(row);
    // Leaving staff lose access at once.
    if (input.active === false && row.userId) {
      await this.memberships.update({ userId: row.userId, schoolId: row.schoolId }, { active: false });
    }
    await this.audit.record('update', 'Staff', id, { ...rest, bank: undefined, pan: undefined });
    return this.get(id);
  }

  // ---- access control -----------------------------------------------------------------------

  /**
   * Access Control in one call: the catalogue, role defaults, and every active staff member with
   * their login state and permissions (role defaults until a login exists).
   */
  async accessOverview() {
    const schoolId = RequestContext.schoolId();
    const rows = await this.staff.find({ where: { active: true }, order: { firstName: 'ASC', lastName: 'ASC' } });
    const userIds = rows.map((r) => r.userId).filter((u): u is string => !!u);
    const seats = userIds.length ? await this.memberships.find({ where: { schoolId, userId: In(userIds) } }) : [];
    const seatOf = new Map(seats.map((m) => [m.userId, m]));
    const self = RequestContext.actor().userId;
    return {
      groups: PERMISSION_GROUPS,
      roleDefaults: ROLE_DEFAULTS,
      staff: rows.map((r) => {
        const role = this.roleOf(r);
        const seat = r.userId ? seatOf.get(r.userId) : undefined;
        return {
          id: r.id,
          empCode: r.empCode,
          name: fullName(r.firstName, r.middleName, r.lastName),
          designation: r.designation,
          primaryRole: r.primaryRole,
          role,
          login: r.email,
          hasLogin: Boolean(r.userId),
          enabled: Boolean(seat?.active),
          self: !!r.userId && r.userId === self,
          permissions: seat?.permissions ?? ROLE_DEFAULTS[role],
        };
      }),
    };
  }

  async access(id: string) {
    const s = await this.staff.get(id);
    const role = this.roleOf(s);
    const seat = s.userId ? await this.memberships.findOneBy({ userId: s.userId, schoolId: s.schoolId }) : null;
    return {
      staffId: s.id,
      name: fullName(s.firstName, s.middleName, s.lastName),
      login: s.email,
      role,
      enabled: Boolean(seat?.active),
      hasLogin: Boolean(s.userId),
      permissions: seat?.permissions ?? ROLE_DEFAULTS[role],
      defaults: ROLE_DEFAULTS[role],
    };
  }

  private roleOf(s: Staff): Role {
    return PRIMARY_ROLE_TO_ROLE[s.primaryRole ?? ''] ?? 'other_staff';
  }

  /**
   * Grants, changes or revokes a staff member's login for this school. The login is the
   * staff email; a user who already exists (another school) is linked, not duplicated.
   */
  async setAccess(id: string, input: AccessInput) {
    const s = await this.staff.get(id);
    const permissions = [...new Set(input.permissions.filter(isPermission))];
    const actor = RequestContext.actor();
    if (s.userId === actor.userId) throw RuleViolation('You cannot change your own access');

    await this.tx.run(async (m) => {
      let userId = s.userId;
      if (!userId && input.enabled) {
        const existing = await m.getRepository(User).createQueryBuilder('u').where('lower(u.email) = :e', { e: s.email.toLowerCase() }).getOne();
        if (existing?.isSuperAdmin) throw Conflict('That email belongs to the platform admin');
        if (existing) userId = existing.id;
        else {
          if (!input.password) throw RuleViolation('Set a first password for the new login');
          if (await m.getRepository(User).existsBy({ mobile: s.mobile })) throw Conflict('Another login already uses this mobile number');
          userId = newId();
          await m.getRepository(User).insert({
            id: userId,
            name: fullName(s.firstName, s.middleName, s.lastName),
            email: s.email.toLowerCase(),
            mobile: s.mobile,
            passwordHash: await hashPassword(input.password),
            isSuperAdmin: false,
            active: true,
            mustChangePassword: true,
            failedLogins: 0,
            lockedUntil: null,
            lastLoginAt: null,
          });
        }
        await m.getRepository(Staff).update(s.id, { userId });
      }
      if (userId) {
        const seats = m.getRepository(Membership);
        const seat = await seats.findOneBy({ userId, schoolId: s.schoolId });
        if (seat) await seats.update(seat.id, { active: input.enabled, permissions, role: this.roleOf(s), staffId: s.id });
        else if (input.enabled) {
          await seats.insert({ id: newId(), userId, schoolId: s.schoolId, role: this.roleOf(s), permissions, staffId: s.id, active: true, lastUsedAt: null });
        }
      }
      await this.audit.record('access.changed', 'Staff', s.id, { enabled: input.enabled, permissions });
    });
    return this.access(id);
  }
}
