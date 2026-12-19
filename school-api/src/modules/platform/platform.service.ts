import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ROLE_DEFAULTS } from '../../common/auth/permissions.js';
import { AppError, Conflict, NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { addDays, addMonths, todayIso } from '../../common/utils/dates.js';
import { hashPassword, randomToken } from '../../common/utils/crypto.js';
import { newId } from '../../common/utils/id.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { Membership } from '../auth/entities/membership.entity.js';
import { User } from '../auth/entities/user.entity.js';
import { Student } from '../students/entities/student.entity.js';
import { Plan } from './entities/plan.entity.js';
import { PlatformSetting, type VendorProfile } from './entities/platform-setting.entity.js';
import { School } from './entities/school.entity.js';
import { SubscriptionPayment } from './entities/subscription-payment.entity.js';
import { toPayment, toPlan, toPlatformSchool } from './platform.mappers.js';
import { subscriptionState } from './platform.rules.js';
import type { ChangePlanInput, PlanInput, RegisterSchoolInput, RenewInput, SchoolListQuery, StatusInput, VendorInput } from './platform.schemas.js';
import { SchoolBootstrapService } from './school-bootstrap.service.js';
import { money } from '../../common/utils/money.js';

export const VENDOR_KEY = 'vendor';
export const DEFAULT_VENDOR: VendorProfile = {
  legalName: 'Ribhava Technologies (demo)',
  gstin: '',
  address: 'Demo address, India',
  supportEmail: 'support@schoolerp.test',
  supportPhone: '9000000000',
  invoicePrefix: 'RBV/SE/',
};

/** The vendor side: schools, plans, subscriptions, settings. Super admin only. */
@Injectable()
export class PlatformService {
  constructor(
    @InjectRepository(School) private readonly schools: Repository<School>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(SubscriptionPayment) private readonly payments: Repository<SubscriptionPayment>,
    @InjectRepository(PlatformSetting) private readonly settings: Repository<PlatformSetting>,
    @InjectRepository(Student) private readonly students: Repository<Student>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly tx: TransactionService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
    private readonly bootstrapper: SchoolBootstrapService,
  ) {}

  /** Active students per school, in one grouped query. */
  private async usage(schoolIds: string[]): Promise<Map<string, number>> {
    if (!schoolIds.length) return new Map();
    const rows = await this.students
      .createQueryBuilder('s')
      .select('s.schoolId', 'schoolId')
      .addSelect('COUNT(*)::int', 'count')
      .where('s.schoolId IN (:...ids)', { ids: schoolIds })
      .andWhere("s.status = 'Active'")
      .groupBy('s.schoolId')
      .getRawMany<{ schoolId: string; count: number }>();
    return new Map(rows.map((r) => [r.schoolId, Number(r.count)]));
  }

  async listSchools(query: SchoolListQuery) {
    const qb = this.schools.createQueryBuilder('s');
    if (query.q) qb.andWhere('(s.name ILIKE :q OR s.code ILIKE :q OR s.city ILIKE :q OR s.adminLogin ILIKE :q)', { q: `%${query.q.replace(/[%_\\]/g, '\\$&')}%` });
    if (query.status) qb.andWhere('s.status = :status', { status: query.status });
    if (query.planId) qb.andWhere('s.planId = :planId', { planId: query.planId });
    const today = todayIso();
    if (query.subscription === 'expired') qb.andWhere('s.subscriptionEnd < :today', { today });
    if (query.subscription === 'expiring') qb.andWhere('s.subscriptionEnd BETWEEN :today AND :soon', { today, soon: addDays(today, 30) });
    if (query.subscription === 'active') qb.andWhere('s.subscriptionEnd > :soon', { soon: addDays(today, 30) });
    const sortable: Record<string, string> = { name: 's.name', end: 's.subscriptionEnd', created: 's.createdAt' };
    qb.orderBy(sortable[query.sort ?? ''] ?? 's.name', query.sort ? (query.order === 'asc' ? 'ASC' : 'DESC') : 'ASC');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    const used = await this.usage(rows.map((s) => s.id));
    return { items: rows.map((s) => toPlatformSchool(s, used.get(s.id) ?? 0)), total, page: query.page, pageSize: query.pageSize };
  }

  /** The whole platform in one call (dashboard + lists are small: one row per school). */
  async state() {
    const [schools, plans, payments, vendor] = await Promise.all([
      this.schools.find({ order: { name: 'ASC' } }),
      this.plans.find({ order: { sortOrder: 'ASC' } }),
      this.payments.find({ order: { paidOn: 'DESC' } }),
      this.vendor(),
    ]);
    const used = await this.usage(schools.map((s) => s.id));
    return {
      schools: schools.map((s) => toPlatformSchool(s, used.get(s.id) ?? 0, payments.filter((p) => p.schoolId === s.id))),
      plans: plans.map(toPlan),
      vendor,
    };
  }

  async getSchool(id: string) {
    const school = await this.schools.findOne({ where: { id } });
    if (!school) throw NotFound('School');
    const [payments, used] = await Promise.all([this.payments.find({ where: { schoolId: id }, order: { paidOn: 'DESC' } }), this.usage([id])]);
    return toPlatformSchool(school, used.get(id) ?? 0, payments);
  }

  private async requirePlan(planId: string) {
    const plan = await this.plans.findOne({ where: { id: planId } });
    if (!plan || !plan.active) throw RuleViolation('Pick an active plan');
    return plan;
  }

  private async invoiceNo(): Promise<string> {
    const vendor = await this.vendor();
    return this.sequences.format('platform', 'invoice', vendor.invoicePrefix, 4);
  }

  /**
   * Creates the school, its first payment, its admin login and starter masters in one
   * transaction. Returns a one-time temporary password when a new admin user was created.
   */
  async registerSchool(input: RegisterSchoolInput) {
    await this.requirePlan(input.planId);
    const actor = RequestContext.actor();
    return this.tx.run(async (m) => {
      const login = input.adminLogin.toLowerCase();
      const end = addDays(addMonths(input.start, input.months), -1);
      const code = await this.sequences.format('platform', 'school', 'SE-', 4);
      const school = m.getRepository(School).create({
        id: newId(),
        code,
        name: input.name,
        shortName: null,
        board: input.board,
        address: input.address,
        city: input.city,
        state: input.state,
        pincode: null,
        phone: input.adminMobile,
        email: login,
        affiliationNo: null,
        udiseCode: null,
        status: 'active',
        statusReason: null,
        planId: input.planId,
        studentLimit: input.studentLimit,
        subscriptionStart: input.start,
        subscriptionEnd: end,
        adminName: input.adminName,
        adminLogin: login,
        adminMobile: input.adminMobile,
        logoUrl: null,
      });
      await m.save(school);

      await m.getRepository(SubscriptionPayment).insert({
        id: newId(),
        schoolId: school.id,
        invoiceNo: await this.invoiceNo(),
        paidOn: todayIso(),
        periodStart: input.start,
        periodEnd: end,
        planId: input.planId,
        studentLimit: input.studentLimit,
        amount: input.amount,
        mode: input.mode,
        reference: input.reference,
        recordedBy: actor.userId,
      });

      // The admin may already have a login (a group of schools): reuse it.
      let temporaryPassword: string | null = null;
      let user = await m.getRepository(User).createQueryBuilder('u').where('lower(u.email) = :e', { e: login }).getOne();
      if (!user) {
        const mobileTaken = await m.getRepository(User).exists({ where: { mobile: input.adminMobile } });
        if (mobileTaken) throw Conflict('Another login already uses this mobile number');
        temporaryPassword = `Sch@${randomToken(6).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}1`;
        user = m.getRepository(User).create({
          id: newId(),
          name: input.adminName,
          email: login,
          mobile: input.adminMobile,
          passwordHash: await hashPassword(temporaryPassword),
          isSuperAdmin: false,
          active: true,
          mustChangePassword: true,
          failedLogins: 0,
          lockedUntil: null,
          lastLoginAt: null,
        });
        await m.save(user);
      } else if (user.isSuperAdmin) {
        throw Conflict('That login belongs to the platform admin');
      }
      await m.getRepository(Membership).insert({
        id: newId(),
        schoolId: school.id,
        userId: user.id,
        role: 'admin',
        permissions: ROLE_DEFAULTS.admin,
        staffId: null,
        active: true,
        lastUsedAt: null,
      });

      await this.bootstrapper.bootstrap(m, school.id, todayIso(), input.studentLimit);
      await this.audit.record('platform.school_registered', 'School', school.id, { name: input.name, planId: input.planId }, school.id);
      return { school: toPlatformSchool(school, 0), temporaryPassword };
    });
  }

  /** A renewal starts the day after the current end (or on the date given, if later). */
  async renew(id: string, input: RenewInput) {
    await this.requirePlan(input.planId);
    const actor = RequestContext.actor();
    const invoice = await this.tx.run(async (m) => {
      const school = await m.getRepository(School).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!school) throw NotFound('School');
      const end = addDays(addMonths(input.start, input.months), -1);
      const payment = m.getRepository(SubscriptionPayment).create({
        id: newId(),
        schoolId: id,
        invoiceNo: await this.invoiceNo(),
        paidOn: todayIso(),
        periodStart: input.start,
        periodEnd: end,
        planId: input.planId,
        studentLimit: input.studentLimit,
        amount: input.amount,
        mode: input.mode,
        reference: input.reference,
        recordedBy: actor.userId,
      });
      await m.save(payment);
      school.planId = input.planId;
      school.studentLimit = input.studentLimit;
      if (end > school.subscriptionEnd) school.subscriptionEnd = end;
      await m.save(school);
      await this.audit.record('platform.subscription_renewed', 'School', id, { invoiceNo: payment.invoiceNo, amount: input.amount, end }, id);
      return toPayment(payment);
    });
    // Read after commit so the response shows the new end date.
    return { invoice, school: await this.getSchool(id) };
  }

  async changePlan(id: string, input: ChangePlanInput) {
    await this.requirePlan(input.planId);
    const school = await this.schools.findOne({ where: { id } });
    if (!school) throw NotFound('School');
    const used = (await this.usage([id])).get(id) ?? 0;
    if (input.studentLimit < used) throw RuleViolation(`The school already has ${used} active students`);
    await this.schools.update(id, { planId: input.planId, studentLimit: input.studentLimit });
    await this.audit.record('platform.plan_changed', 'School', id, input, id);
    return this.getSchool(id);
  }

  /** Suspending revokes every session of the school's users at the next request (guard checks status). */
  async setStatus(id: string, input: StatusInput) {
    const school = await this.schools.findOne({ where: { id } });
    if (!school) throw NotFound('School');
    await this.schools.update(id, { status: input.status, statusReason: input.status === 'active' ? null : input.reason });
    await this.audit.record('platform.status_changed', 'School', id, { ...input }, id);
    return this.getSchool(id);
  }

  async listPlans() {
    return (await this.plans.find({ order: { sortOrder: 'ASC' } })).map(toPlan);
  }

  async createPlan(input: PlanInput) {
    if (await this.plans.exists({ where: { code: input.code } })) throw Conflict(`Plan code ${input.code} is taken`);
    const count = await this.plans.count();
    const plan = await this.plans.save(this.plans.create({ id: newId(), ...input, sortOrder: count }));
    await this.audit.record('platform.plan_created', 'Plan', plan.id, { code: input.code }, null);
    return toPlan(plan);
  }

  async updatePlan(id: string, input: PlanInput) {
    const plan = await this.plans.findOne({ where: { id } });
    if (!plan) throw NotFound('Plan');
    if (input.code !== plan.code && (await this.plans.exists({ where: { code: input.code } }))) throw Conflict(`Plan code ${input.code} is taken`);
    if (!input.active && (await this.schools.exists({ where: { planId: id, status: 'active' } }))) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'BUSINESS_RULE', 'Active schools use this plan. Move them before retiring it.');
    }
    Object.assign(plan, input);
    await this.audit.record('platform.plan_updated', 'Plan', id, { code: input.code }, null);
    return toPlan(await this.plans.save(plan));
  }

  async vendor(): Promise<VendorProfile> {
    const row = await this.settings.findOne({ where: { key: VENDOR_KEY } });
    return { ...DEFAULT_VENDOR, ...((row?.value as Partial<VendorProfile>) ?? {}) };
  }

  async saveVendor(input: VendorInput) {
    await this.settings.save({ key: VENDOR_KEY, value: input });
    await this.audit.record('platform.vendor_saved', 'PlatformSetting', null, {}, null);
    return this.vendor();
  }

  /** Numbers for the platform dashboard. */
  async dashboard() {
    const [schools, payments] = await Promise.all([this.schools.find(), this.payments.find({ order: { paidOn: 'ASC' } })]);
    const used = await this.usage(schools.map((s) => s.id));
    const today = todayIso();
    const byState = { active: 0, expiring: 0, expired: 0 };
    for (const s of schools) byState[subscriptionState(s.subscriptionEnd, today)]++;
    const yearAgo = addMonths(today, -11).slice(0, 7);
    const revenueByMonth = new Map<string, number>();
    for (const p of payments) {
      const month = p.paidOn.slice(0, 7);
      if (month >= yearAgo) revenueByMonth.set(month, money((revenueByMonth.get(month) ?? 0) + p.amount));
    }
    return {
      schools: schools.length,
      activeSchools: schools.filter((s) => s.status === 'active').length,
      suspendedSchools: schools.filter((s) => s.status !== 'active').length,
      students: [...used.values()].reduce((a, b) => a + b, 0),
      seats: schools.reduce((a, s) => a + s.studentLimit, 0),
      subscriptions: byState,
      revenueTotal: money(payments.reduce((a, p) => a + p.amount, 0)),
      revenueByMonth: [...revenueByMonth.entries()].map(([month, amount]) => ({ month, amount })),
      renewalsDue: schools
        .filter((s) => subscriptionState(s.subscriptionEnd, today) !== 'active')
        .sort((a, b) => a.subscriptionEnd.localeCompare(b.subscriptionEnd))
        .slice(0, 8)
        .map((s) => ({ id: s.id, name: s.name, subscriptionEnd: s.subscriptionEnd, state: subscriptionState(s.subscriptionEnd, today) })),
    };
  }

  /** For tickets: names of many schools at once. */
  async schoolNames(ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const rows = await this.schools.find({ where: { id: In(ids) }, select: { id: true, name: true } });
    return new Map(rows.map((r) => [r.id, r.name]));
  }

}
