/**
 * Demo seed. Idempotent: does nothing when the platform admin already exists.
 *   npm run seed              first run
 *   npm run seed -- --reset   wipe every table and seed again
 * Refuses to run in production.
 */
import 'reflect-metadata';
import type { EntityManager } from 'typeorm';
import { env, isProd } from '../../../config/env.js';
import { ROLE_DEFAULTS, type Role } from '../../../common/auth/permissions.js';
import { addDays, addMonths, monthsBetween } from '../../../common/utils/dates.js';
import { hashPassword } from '../../../common/utils/crypto.js';
import { newId } from '../../../common/utils/id.js';
import { money } from '../../../common/utils/money.js';
import { Membership } from '../../../modules/auth/entities/membership.entity.js';
import { User } from '../../../modules/auth/entities/user.entity.js';
import { Enquiry, type EnquiryStatus } from '../../../modules/admissions/entities/enquiry.entity.js';
import { AdmissionFormFee, Counselor, EnquiryFollowUp, PreviousSchool } from '../../../modules/admissions/entities/admission-masters.entities.js';
import { FeeReceipt, type ReceiptLine } from '../../../modules/fees/entities/fee-receipt.entity.js';
import { FeeStructure } from '../../../modules/fees/entities/fee-structure.entity.js';
import { FeeType } from '../../../modules/fees/entities/fee-type.entity.js';
import { Plan } from '../../../modules/platform/entities/plan.entity.js';
import { PlatformSetting } from '../../../modules/platform/entities/platform-setting.entity.js';
import { School, type SchoolStatus } from '../../../modules/platform/entities/school.entity.js';
import { SubscriptionPayment } from '../../../modules/platform/entities/subscription-payment.entity.js';
import { DEFAULT_DEPARTMENTS, DEFAULT_FEE_TYPES, STANDARD_CLASSES } from '../../../modules/platform/school-bootstrap.service.js';
import { VENDOR_KEY } from '../../../modules/platform/platform.service.js';
import { AcademicSession } from '../../../modules/sessions/entities/academic-session.entity.js';
import { Department } from '../../../modules/setup/entities/department.entity.js';
import { SchoolClass } from '../../../modules/setup/entities/school-class.entity.js';
import { Subject } from '../../../modules/setup/entities/subject.entity.js';
import { Staff } from '../../../modules/staff/entities/staff.entity.js';
import { Enrolment } from '../../../modules/students/entities/enrolment.entity.js';
import { Student } from '../../../modules/students/entities/student.entity.js';
import { Ticket } from '../../../modules/support/entities/ticket.entity.js';
import { AttendanceMark, type Mark } from '../../../modules/attendance/entities/attendance-mark.entity.js';
import { AttendanceRegister } from '../../../modules/attendance/entities/attendance-register.entity.js';
import { ClassTeacher } from '../../../modules/attendance/entities/class-teacher.entity.js';
import { localToday, tally } from '../../../modules/attendance/attendance.rules.js';
import { TicketMessage } from '../../../modules/support/entities/ticket-message.entity.js';
import { Payslip, SalaryAdvance, SalaryHead, SalaryStructure, SalaryTransaction, SecurityDeposit } from '../../../modules/payroll/entities/payroll.entities.js';
import { computeSlip, type HeadDef, type StructureLine } from '../../../modules/payroll/payroll-calculator.js';
import { DEFAULT_HEADS } from '../../../modules/payroll/payroll.service.js';
import dataSource from '../data-source.js';
import {
  ADULT_FEMALE,
  ADULT_MALE,
  BLOOD_GROUPS,
  createRng,
  DISTRICTS,
  FEMALE,
  fakeMobile,
  levelOf,
  MALE,
  OCCUPATIONS,
  pad,
  ROUTES,
  STAFF_PLAN,
  SUBJECTS_BY_LEVEL,
  SURNAMES,
  VEHICLES,
  VILLAGES,
  type Rng,
} from './fake.js';

/** The day the demo is set on (matches the UI's demo date). */
const TODAY = process.env.SEED_TODAY ?? new Date().toISOString().slice(0, 10);
const CHUNK = 500;

// ---- demo logins (documented in docs/system-design.md and the login page) ------------------

export const DEMO_LOGINS = {
  superAdmin: { email: 'superadmin@schoolerp.test', password: 'SuperAdmin@123', name: 'Platform Admin' },
  greenfieldAdmin: { email: 'admin@greenfield.test', password: 'Admin@123', name: 'Demo Administrator' },
  sunrisePrincipal: { email: 'principal@sunrise.test', password: 'Principal@123', name: 'Kavita Rao' },
  greenfieldAccounts: { email: 'accounts@greenfield.test', password: 'Accounts@123', name: 'Rekha Gupta' },
  greenfieldTeacher: { email: 'teacher@greenfield.test', password: 'Teacher@123', name: 'Anil Verma' },
} as const;
const OTHER_ADMIN_PASSWORD = 'Admin@123';

/**
 * On a demo server (deploy/setup.sh --demo) the super admin must not use the fixed demo password, which the login page
 * shows: SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD replace it, and that account must change it at first sign-in.
 */
const SUPER_ADMIN = {
  name: DEMO_LOGINS.superAdmin.name,
  email: process.env.SEED_SUPER_ADMIN_EMAIL?.trim() || DEMO_LOGINS.superAdmin.email,
  password: process.env.SEED_SUPER_ADMIN_PASSWORD || DEMO_LOGINS.superAdmin.password,
  custom: Boolean(process.env.SEED_SUPER_ADMIN_PASSWORD),
};

// ---- platform rows --------------------------------------------------------------------------

const ALL_MODULES = [
  'Admission Process', 'Student Management', 'Transportation', 'Fee Management', 'Ledger / Accounts', 'Academics', 'Examinations',
  'Design Studio', 'Reception', 'Human Resources', 'Communication', 'School Management', 'Access Control', 'Bio-Metric',
  'Website Builder', 'Payment Gateway',
];
const CORE = ALL_MODULES.slice(0, 7).concat(['Reception', 'School Management', 'Access Control']);
const PLANS = [
  { code: 'STARTER', name: 'Starter', pricePerStudent: 120, defaultLimit: 300, modules: CORE, description: 'Admissions, students, fees, accounts, academics and exams.' },
  { code: 'STANDARD', name: 'Standard', pricePerStudent: 180, defaultLimit: 600, modules: [...CORE, 'Design Studio', 'Human Resources', 'Communication'], description: 'Everything in Starter plus HR & payroll, SMS/WhatsApp and Design Studio.' },
  { code: 'PREMIUM', name: 'Premium', pricePerStudent: 250, defaultLimit: 1000, modules: ALL_MODULES, description: 'Every module, including Bio-Metric, Website Builder and Payment Gateway.' },
];

type SchoolRow = { key: string; name: string; city: string; board: string; plan: string; limit: number; students: number; start: string; end: string; status: SchoolStatus; adminName: string; adminLogin: string; detailed: boolean };
const SCHOOLS: SchoolRow[] = [
  { key: 'greenfield', name: 'Greenfield Public School', city: 'Lucknow', board: 'CBSE', plan: 'STANDARD', limit: 600, students: 0, start: '2025-12-01', end: '2026-11-30', status: 'active', adminName: 'Demo Administrator', adminLogin: DEMO_LOGINS.greenfieldAdmin.email, detailed: true },
  { key: 'sunrise', name: 'Sunrise Convent School', city: 'Varanasi', board: 'ICSE', plan: 'STARTER', limit: 400, students: 0, start: '2026-04-01', end: '2027-03-31', status: 'active', adminName: 'Kavita Rao', adminLogin: DEMO_LOGINS.sunrisePrincipal.email, detailed: true },
  { key: 'orchid', name: 'Orchid International School', city: 'Kanpur', board: 'CBSE', plan: 'PREMIUM', limit: 1000, students: 862, start: '2026-04-01', end: '2027-03-31', status: 'active', adminName: 'Arun Mehta', adminLogin: 'admin@orchid.demo.schoolerp.test', detailed: false },
  { key: 'vidya', name: 'Vidya Niketan Inter College', city: 'Prayagraj', board: 'UP Board', plan: 'STARTER', limit: 500, students: 471, start: '2026-01-10', end: '2027-01-09', status: 'active', adminName: 'Pooja Saxena', adminLogin: 'admin@vidya.demo.schoolerp.test', detailed: false },
  { key: 'bluebell', name: 'Bluebell Kids Academy', city: 'Lucknow', board: 'CBSE', plan: 'STARTER', limit: 200, students: 164, start: '2025-12-20', end: '2026-12-19', status: 'active', adminName: 'Rakesh Tiwari', adminLogin: 'admin@bluebell.demo.schoolerp.test', detailed: false },
  { key: 'maple', name: 'Maple Leaf Senior Secondary', city: 'Ayodhya', board: 'CBSE', plan: 'STANDARD', limit: 700, students: 655, start: '2026-07-01', end: '2027-06-30', status: 'active', adminName: 'Nisha Kapoor', adminLogin: 'admin@maple.demo.schoolerp.test', detailed: false },
  { key: 'shiksha', name: 'Shiksha Bharti Vidyalaya', city: 'Sultanpur', board: 'UP Board', plan: 'STARTER', limit: 300, students: 288, start: '2025-10-01', end: '2026-09-30', status: 'active', adminName: 'Vinod Yadav', adminLogin: 'admin@shiksha.demo.schoolerp.test', detailed: false },
  { key: 'heritage', name: 'Heritage Public School', city: 'Barabanki', board: 'CBSE', plan: 'STANDARD', limit: 500, students: 0, start: '2025-04-01', end: '2026-03-31', status: 'suspended', adminName: 'Sanjay Pal', adminLogin: 'admin@heritage.demo.schoolerp.test', detailed: false },
  { key: 'cedar', name: 'Cedar Valley School', city: 'Raebareli', board: 'ICSE', plan: 'PREMIUM', limit: 800, students: 540, start: '2026-08-15', end: '2027-08-14', status: 'active', adminName: 'Meera Joshi', adminLogin: 'admin@cedar.demo.schoolerp.test', detailed: false },
];

// ---- helpers --------------------------------------------------------------------------------

async function insertMany<T extends object>(m: EntityManager, entity: new () => T, rows: T[]) {
  for (let i = 0; i < rows.length; i += CHUNK) await m.getRepository(entity).insert(rows.slice(i, i + CHUNK) as never);
}

async function setSequence(m: EntityManager, scope: string, key: string, value: number) {
  await m.query(
    `INSERT INTO document_sequences (scope, key, value) VALUES ($1, $2, $3) ON CONFLICT (scope, key) DO UPDATE SET value = EXCLUDED.value`,
    [scope, key, value],
  );
}

const hashCache = new Map<string, Promise<string>>();
const hash = (password: string) => {
  if (!hashCache.has(password)) hashCache.set(password, hashPassword(password));
  return hashCache.get(password)!;
};

async function user(m: EntityManager, name: string, email: string, mobile: string, password: string, isSuperAdmin = false, mustChangePassword = false) {
  const row = { id: newId(), name, email, mobile, passwordHash: await hash(password), isSuperAdmin, active: true, mustChangePassword, failedLogins: 0, lockedUntil: null, lastLoginAt: null };
  await m.getRepository(User).insert(row);
  return row.id;
}

async function membership(m: EntityManager, userId: string, schoolId: string, role: Role, staffId: string | null = null) {
  await m.getRepository(Membership).insert({ id: newId(), userId, schoolId, role, permissions: ROLE_DEFAULTS[role], staffId, active: true, lastUsedAt: null });
}

const sessionRow = (schoolId: string, startYear: number, active: boolean, limit: number) => ({
  id: newId(),
  schoolId,
  name: `${startYear}-${startYear + 1}`,
  startDate: `${startYear}-04-01`,
  endDate: `${startYear + 1}-03-31`,
  summerFrom: '07:30',
  summerTo: '13:30',
  winterFrom: '09:00',
  winterTo: '15:00',
  activeTiming: 'Winter' as const,
  studentLimit: limit,
  active,
});

// ---- one school's academic data -------------------------------------------------------------

interface SeededSchool {
  id: string;
  session: ReturnType<typeof sessionRow>;
  classes: Array<SchoolClass & { index: number }>;
  feeTypes: Map<string, string>;
  staffByRole: Map<string, Staff[]>;
}

async function seedMasters(m: EntityManager, schoolId: string, limit: number, detailed: boolean): Promise<SeededSchool> {
  const current = sessionRow(schoolId, 2026, true, limit);
  await m.getRepository(AcademicSession).insert([sessionRow(schoolId, 2025, false, limit), current]);

  const classes = STANDARD_CLASSES.map((name, index) => ({
    id: newId(),
    schoolId,
    name,
    stream: index >= 13 ? 'Science' : 'ALL',
    sections: detailed && index < 6 ? ['A', 'B'] : ['A'],
    sortOrder: index,
    index,
  }));
  await m.getRepository(SchoolClass).insert(classes.map(({ index: _i, ...c }) => c));

  const departments = DEFAULT_DEPARTMENTS.map((name) => ({ id: newId(), schoolId, name, hodId: null }));
  await m.getRepository(Department).insert(departments);

  const subjects = new Map<string, string[]>();
  for (const c of classes) for (const s of SUBJECTS_BY_LEVEL[levelOf(c.index)]) subjects.set(s, [...(subjects.get(s) ?? []), c.id]);
  await m.getRepository(Subject).insert([...subjects.entries()].map(([name, classIds]) => ({ id: newId(), schoolId, name, code: null, type: 'Theory' as const, classIds })));

  const feeTypes = new Map<string, string>();
  const typeRows = DEFAULT_FEE_TYPES.map(([name, frequency]) => {
    const id = newId();
    feeTypes.set(name, id);
    return { id, schoolId, name, frequency, active: true };
  });
  await m.getRepository(FeeType).insert(typeRows);

  return { id: schoolId, session: current, classes: classes as never, feeTypes, staffByRole: new Map() };
}

/** Tuition per class (₹750 Nursery … ₹2,500 12th a month), quarterly exam fee and annual charges. */
async function seedFeeStructures(m: EntityManager, s: SeededSchool) {
  const months = monthsBetween(s.session.startDate, s.session.endDate);
  const relax = (general: number) => [
    { category: 'Staff Ward', general, discount: 50, final: money(general / 2) },
    { category: 'EWS', general, discount: 25, final: money(general * 0.75) },
  ];
  const rows: Array<Partial<FeeStructure>> = s.classes.map((c) => {
    const amount = 750 + c.index * 125;
    return {
      id: newId(), schoolId: s.id, sessionId: s.session.id, name: `Tuition Fee — ${c.name}`, feeTypeId: s.feeTypes.get('Tuition Fee')!,
      classIds: [c.id], optional: false, generalAmount: amount, taxPercent: 0, finalAmount: amount, relaxations: relax(amount), months,
      fine: { dueDay: 10, type: 'Fixed', amount: 50, maxAmount: 50 }, active: true,
    };
  });
  const all = s.classes.map((c) => c.id);
  rows.push(
    { id: newId(), schoolId: s.id, sessionId: s.session.id, name: 'Exam Fee', feeTypeId: s.feeTypes.get('Exam Fee')!, classIds: all, optional: false, generalAmount: 300, taxPercent: 0, finalAmount: 300, relaxations: [], months: months.filter((_, i) => i % 3 === 0), fine: { dueDay: 10, type: 'None', amount: 0, maxAmount: 0 }, active: true },
    { id: newId(), schoolId: s.id, sessionId: s.session.id, name: 'Annual Charges', feeTypeId: s.feeTypes.get('Annual Charges')!, classIds: all, optional: false, generalAmount: 1500, taxPercent: 0, finalAmount: 1500, relaxations: relax(1500), months: [months[0]!], fine: { dueDay: 10, type: 'None', amount: 0, maxAmount: 0 }, active: true },
  );
  await m.getRepository(FeeStructure).insert(rows as never);
  return rows as FeeStructure[];
}

async function seedStaff(m: EntityManager, s: SeededSchool, rng: Rng, domain: string) {
  const departments = new Map((await m.getRepository(Department).findBy({ schoolId: s.id })).map((d) => [d.name, d.id]));
  const rows = STAFF_PLAN.map(([primaryRole, designation, department], i) => {
    const gender = primaryRole === 'Other-Staff' ? 'Male' : rng.chance(0.55) ? 'Female' : 'Male';
    const first = gender === 'Male' ? rng.pick(ADULT_MALE) : rng.pick(ADULT_FEMALE);
    const last = rng.pick(SURNAMES);
    const pin = `2260${pad(rng.int(10, 99), 2)}`;
    return {
      id: newId(), schoolId: s.id, empCode: `EMP-${pad(i + 1, 4)}`, firstName: first, middleName: null, lastName: last, gender,
      maritalStatus: rng.pick(['Married', 'Unmarried']), dob: rng.date('1972-01-01', '2000-12-31'),
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i + 1}@${domain}`, mobile: fakeMobile(rng), altMobile: null, pan: null,
      primaryRole, designation, departmentId: departments.get(department) ?? null, joiningDate: rng.date('2012-04-01', '2026-07-01'),
      employmentType: rng.chance(0.85) ? 'Full Time' : 'Part Time', paymentMode: rng.pick(['Bank Transfer', 'Bank Transfer', 'Cash', 'Cheque']),
      salary: primaryRole === 'Principal' ? 55000 : primaryRole === 'Teacher' ? rng.pick([18000, 22000, 26000, 30000]) : rng.pick([9000, 12000, 15000, 20000]),
      biometricId: String(100 + i), parents: {},
      address: { current: { line: `${rng.int(1, 200)}, ${rng.pick(VILLAGES)}`, city: 'Lucknow', state: 'Uttar Pradesh', pin }, sameAddress: true, permanent: { line: null, city: 'Lucknow', state: 'Uttar Pradesh', pin } },
      bank: {}, leaveBalance: { pl: 12, sl: 8, cl: 10 }, active: i !== STAFF_PLAN.length - 1, userId: null,
    };
  });
  await m.getRepository(Staff).insert(rows as never);
  for (const r of rows) s.staffByRole.set(r.primaryRole, [...(s.staffByRole.get(r.primaryRole) ?? []), r as unknown as Staff]);
  await setSequence(m, s.id, 'staff', rows.length);
}

/**
 * Payroll history: a salary for every staff member, payslips from April to last month (paid,
 * except some of last month still waiting), one advance being recovered and one security deposit.
 */
async function seedPayroll(m: EntityManager, s: SeededSchool, rng: Rng, creator: string, approver: string) {
  const heads = DEFAULT_HEADS.map((h) => ({ id: newId(), schoolId: s.id, ...h, active: true }));
  await m.getRepository(SalaryHead).insert(heads as never);
  const defs: HeadDef[] = heads.map((h) => ({ ...h, rate: Number(h.rate) }));
  const head = (name: string) => heads.find((h) => h.name === name)!.id;

  const staff = await m.getRepository(Staff).findBy({ schoolId: s.id });
  const structures = staff.map((st) => {
    const basic = Math.round(st.salary * 0.6);
    const hra = Math.round(st.salary * 0.3);
    const lines: StructureLine[] = [
      { headId: head('Basic'), amount: basic },
      { headId: head('HRA'), amount: hra },
      { headId: head('Conveyance'), amount: st.salary - basic - hra },
    ];
    if (st.employmentType === 'Full Time' && st.salary >= 15000) lines.push({ headId: head('Provident Fund'), amount: 0 });
    return { id: newId(), schoolId: s.id, staffId: st.id, lines, effectiveFrom: s.session.startDate };
  });
  await m.getRepository(SalaryStructure).insert(structures as never);
  const structureOf = new Map(structures.map((x) => [x.staffId, x.lines]));

  // An advance to a teacher and security money from the driver.
  const active = staff.filter((x) => x.active).sort((a, b) => a.empCode.localeCompare(b.empCode));
  const teacher = active.find((x) => x.primaryRole === 'Teacher' && x.joiningDate < '2026-04-01')!;
  const driver = active.find((x) => x.designation === 'Driver' && x.joiningDate < '2026-04-01') ?? active.find((x) => x.primaryRole === 'Other-Staff')!;
  const advance = { id: newId(), schoolId: s.id, staffId: teacher.id, amount: 12000, monthlyRecovery: 3000, recovered: 0, givenOn: '2026-09-10', status: 'Open' as const, remarks: 'Medical expenses' };
  const deposit = { id: newId(), schoolId: s.id, staffId: driver.id, target: 6000, monthlyDeduction: 1000, held: 0, since: '2026-07-01', status: 'Collecting' as const, refundedOn: null };

  const lastMonth = addMonths(`${TODAY.slice(0, 7)}-01`, -1).slice(0, 7);
  const months = monthsBetween(s.session.startDate, s.session.endDate).filter((mo) => mo <= lastMonth);
  const short = `${s.session.name.slice(2, 4)}${s.session.name.slice(7, 9)}`;
  const slips: Array<Record<string, unknown>> = [];
  const txns: Array<Record<string, unknown>> = [];
  const txn = (row: Record<string, unknown>) => txns.push({ id: newId(), schoolId: s.id, sessionId: s.session.id, txnNo: '', paidBy: approver, remarks: null, payslipId: null, advanceId: null, securityId: null, ...row });
  txn({ staffId: teacher.id, kind: 'Advance', advanceId: advance.id, paidOn: advance.givenOn, amount: advance.amount, mode: 'Cash', reference: null, remarks: advance.remarks });

  for (const month of months) {
    const isLast = month === lastMonth;
    for (const st of active) {
      if (st.joiningDate > `${month}-28`) continue;
      const unpaidDays = rng.chance(0.12) ? rng.pick([0.5, 1, 2]) : 0;
      const takesAdvance = st.id === teacher.id && month >= advance.givenOn.slice(0, 7);
      const takesSecurity = st.id === driver.id && month >= deposit.since.slice(0, 7);
      const slip = computeSlip({
        heads: defs,
        structure: structureOf.get(st.id)!,
        month,
        joiningDate: st.joiningDate,
        unpaidDays,
        advance: takesAdvance ? { monthly: advance.monthlyRecovery, remaining: advance.amount - advance.recovered } : null,
        security: takesSecurity ? { monthly: deposit.monthlyDeduction, remaining: deposit.target - deposit.held } : null,
      });
      const status = !isLast ? 'Paid' : rng.chance(0.5) ? 'Paid' : rng.chance(0.5) ? 'Approved' : 'Requested';
      const take = (name: string) => slip.lines.find((l) => l.headId === head(name))?.amount ?? 0;
      if (status !== 'Requested') {
        advance.recovered += take('Advance recovery');
        deposit.held += take('Security money');
      }
      const id = newId();
      slips.push({
        id, schoolId: s.id, sessionId: s.session.id, slipNo: '', staffId: st.id, month, daysInMonth: slip.daysInMonth, unpaidDays, payDays: slip.payDays,
        lines: slip.lines, earnings: slip.earnings, deductions: slip.deductions, net: slip.net, paid: status === 'Paid' ? slip.net : 0, status,
        advanceId: take('Advance recovery') ? advance.id : null, securityId: take('Security money') ? deposit.id : null,
        remarks: unpaidDays ? `${unpaidDays} day${unpaidDays === 1 ? '' : 's'} unpaid leave` : null, rejectReason: null, createdBy: creator, approvedBy: status === 'Requested' ? null : approver,
      });
      if (status === 'Paid' && slip.net > 0) {
        const paidOn = addDays(`${addMonths(`${month}-01`, 1).slice(0, 7)}-01`, rng.int(0, 4));
        const mode = st.paymentMode === 'Bank Transfer' ? 'Bank Transfer' : st.paymentMode;
        txn({ staffId: st.id, kind: 'Salary', payslipId: id, paidOn, amount: slip.net, mode, reference: mode === 'Cash' ? null : mode === 'Cheque' ? String(rng.int(100000, 999999)) : `UTR${rng.int(10_000_000, 99_999_999)}` });
      }
    }
  }
  if (advance.recovered >= advance.amount) (advance as { status: string }).status = 'Closed';
  if (deposit.held >= deposit.target) (deposit as { status: string }).status = 'Held';
  await m.getRepository(SalaryAdvance).insert(advance as never);
  await m.getRepository(SecurityDeposit).insert(deposit as never);
  slips.forEach((x, i) => (x.slipNo = `PS/${short}/${pad(i + 1, 5)}`));
  txns.sort((a, b) => String(a.paidOn).localeCompare(String(b.paidOn))).forEach((x, i) => (x.txnNo = `ST/${short}/${pad(i + 1, 5)}`));
  await insertMany(m, Payslip, slips as never);
  await insertMany(m, SalaryTransaction, txns as never);
  await setSequence(m, s.id, `payslip:${s.session.name}`, slips.length);
  await setSequence(m, s.id, `salary-txn:${s.session.name}`, txns.length);
}

/** Students for the current session (and last session's enrolment for older students). */
async function seedStudents(m: EntityManager, s: SeededSchool, rng: Rng, target: number | null) {
  const previous = await m.getRepository(AcademicSession).findOneByOrFail({ schoolId: s.id, active: false });
  const students: Array<Record<string, unknown>> = [];
  const enrolments: Array<Record<string, unknown>> = [];
  const sections = s.classes.flatMap((c) => c.sections.map((section) => ({ c, section })));
  const perSection = target ? Math.max(1, Math.floor(target / sections.length)) : 0;
  let seq = 0;
  for (const [i, { c, section }] of sections.entries()) {
    const count = target ? perSection + (i < target - perSection * sections.length ? 1 : 0) : rng.int(9, 14);
    for (let roll = 1; roll <= count; roll++) {
      seq++;
      const gender = rng.chance(0.5) ? 'Male' : 'Female';
      const firstName = gender === 'Male' ? rng.pick(MALE) : rng.pick(FEMALE);
      const lastName = rng.pick(SURNAMES);
      const isNew = c.index === 0 || rng.chance(0.2);
      const admissionDate = isNew ? rng.date('2026-03-20', '2026-08-30') : rng.date('2019-04-01', '2025-07-31');
      const baseYear = 2026 - (c.index + 3);
      const vehicle = rng.pick(VEHICLES);
      const route = rng.pick(ROUTES);
      const aadhaar = `9${pad(rng.int(0, 99_999_999_999), 11)}`;
      const district = rng.pick(DISTRICTS);
      const status = rng.chance(0.96) ? 'Active' : rng.pick(['Suspended', 'InActive']);
      const id = newId();
      students.push({
        id, schoolId: s.id, admissionNo: `ADM/2026/${pad(seq, 4)}`, regNo: `REG/${admissionDate.slice(0, 4)}/${pad(seq, 4)}`, srNo: String(1000 + seq),
        penNo: `PEN${pad(rng.int(10000000, 99999999), 8)}`, firstName, middleName: null, lastName, gender,
        dob: rng.date(`${baseYear}-04-01`, `${baseYear + 1}-03-31`), aadhaar, aadhaarLast4: aadhaar.slice(-4), email: null, mobile: fakeMobile(rng),
        community: rng.pick(['Hindu', 'Hindu', 'Hindu', 'Islam', 'Sikh', 'Christian', 'Jain']), category: rng.pick(['General', 'General', 'OBC', 'OBC', 'SC', 'ST', 'Other']),
        relaxation: rng.pick(['General', 'General', 'General', 'General', 'OBC', 'SC', 'Staff Ward', 'EWS']), caste: null, bloodGroup: rng.pick(BLOOD_GROUPS),
        fatherName: `${rng.pick(ADULT_MALE)} ${lastName}`, motherName: `${rng.pick(ADULT_FEMALE)} ${lastName}`, parents: { fatherOccupation: rng.pick(OCCUPATIONS) },
        address: { line: `${rng.int(1, 220)}, ${rng.pick(VILLAGES)}`, district, state: 'Uttar Pradesh', pin: `2260${pad(rng.int(10, 99), 2)}` },
        district, admissionDate, firstAdmissionDate: admissionDate, studentType: isNew ? 'New Student' : 'Old Student',
        admissionType: rng.chance(0.95) ? 'Regular' : 'Private',
        house: { name: rng.pick(['Tagore', 'Raman', 'Kalam', 'Bose']), color: rng.pick(['Green', 'Red', 'Blue', 'Yellow']), role: rng.chance(0.05) ? 'Captain' : 'Member' },
        transport: rng.chance(0.35) ? { vehicle: vehicle.number, route: route.name, stop: rng.pick(route.stops), fee: vehicle.fee } : null,
        previousSchool: {}, documents: [], extra: {}, verified: rng.chance(0.7), status,
      });
      enrolments.push({ id: newId(), schoolId: s.id, sessionId: s.session.id, studentId: id, classId: c.id, section, rollNo: roll });
      if (!isNew && c.index > 0) {
        enrolments.push({ id: newId(), schoolId: s.id, sessionId: previous.id, studentId: id, classId: s.classes[c.index - 1]!.id, section: 'A', rollNo: null });
      }
    }
  }
  await insertMany(m, Student, students as never);
  await insertMany(m, Enrolment, enrolments as never);
  await setSequence(m, s.id, 'admission', seq);
  return { students: students as unknown as Student[], enrolments: enrolments as unknown as Enrolment[] };
}

/**
 * Receipts month by month up to December: most families pay on time, some fall behind,
 * so dues, defaulters and the collection chart have something to show.
 */
async function seedReceipts(m: EntityManager, s: SeededSchool, rng: Rng, structures: FeeStructure[], data: { students: Student[]; enrolments: Enrolment[] }, collectorId: string) {
  const months = monthsBetween(s.session.startDate, s.session.endDate).filter((mo) => mo <= TODAY.slice(0, 7));
  const current = new Map(data.enrolments.filter((e) => e.sessionId === s.session.id).map((e) => [e.studentId, e]));
  const receipts: Array<Record<string, unknown>> = [];
  let n = 0;
  for (const st of data.students) {
    if (st.status !== 'Active') continue;
    const e = current.get(st.id)!;
    const paidUpTo = rng.pick([months.length, months.length, months.length, months.length - 1, months.length - 1, months.length - 2, months.length - 4, 0]);
    for (const [mi, month] of months.slice(0, paidUpTo).entries()) {
      const lines: ReceiptLine[] = [];
      for (const fs of structures) {
        if (!fs.classIds.includes(e.classId) || !fs.months.includes(month)) continue;
        const amount = money(fs.relaxations.find((r) => r.category === st.relaxation)?.final ?? fs.finalAmount);
        lines.push({ structureId: fs.id, feeTypeId: fs.feeTypeId, label: fs.name, month, amount, discount: 0, fine: 0, paid: amount });
      }
      const transport = st.transport as { fee: number } | null;
      if (transport?.fee) lines.push({ structureId: 'transport', feeTypeId: 'transport', label: 'Transport Fee', month, amount: transport.fee, discount: 0, fine: 0, paid: transport.fee });
      if (!lines.length) continue;
      const isLast = mi === months.length - 1;
      const paidOn = isLast ? rng.date(addDays(TODAY, -6) < `${month}-01` ? `${month}-01` : addDays(TODAY, -6), TODAY) : rng.date(`${month}-01`, `${month}-10`);
      const total = money(lines.reduce((a, l) => a + l.paid, 0));
      n++;
      receipts.push({
        id: newId(), schoolId: s.id, sessionId: s.session.id, receiptNo: `R/2627/${pad(n, 5)}`, studentId: st.id, paidOn,
        mode: rng.pick(['Cash', 'Cash', 'UPI', 'UPI', 'NEFT', 'Cheque']), reference: null, lines, gross: total, discount: 0, fine: 0, total,
        status: 'Paid', remarks: null, collectedBy: collectorId,
      });
    }
  }
  receipts.sort((a, b) => String(a.paidOn).localeCompare(String(b.paidOn)));
  receipts.forEach((r, i) => (r.receiptNo = `R/2627/${pad(i + 1, 5)}`));
  await insertMany(m, FeeReceipt, receipts as never);
  await setSequence(m, s.id, 'receipt:2026-2027', receipts.length);
}

/**
 * Admission Process: previous schools, counselors, form fees, and enquiries spread over the
 * term with follow-up history, a counselor each, and some converted or closed.
 */
async function seedEnquiries(m: EntityManager, s: SeededSchool, rng: Rng, userId: string) {
  const schools = [
    ['Little Flowers Academy', 'Aliganj'], ['Bal Vidya Mandir', 'Indira Nagar'], ['Govt. Primary School, Rampur', 'Rampur'],
    ['St. Mary Kids School', 'Gomti Nagar'], ['Saraswati Shishu Mandir', 'Chinhat'], ['Model Public School', 'Mahanagar'],
  ].map(([name, area], i) => ({ id: newId(), schoolId: s.id, name, address: `${10 + i * 7}, ${area}, Lucknow`, state: 'Uttar Pradesh', district: 'Lucknow', pin: `2260${pad(10 + i * 3, 2)}` }))
  await m.getRepository(PreviousSchool).insert(schools)

  const teachers = (s.staffByRole.get('Teacher') ?? []).filter((t) => t.active)
  const reception = (s.staffByRole.get('Receptionist') ?? [])[0]
  const junior = s.classes.filter((c) => c.index <= 7).map((c) => c.id)
  const senior = s.classes.filter((c) => c.index > 7).map((c) => c.id)
  const counselors = [
    reception && { staffId: reception.id, classIds: [] as string[], expense: 2500 },
    teachers[1] && { staffId: teachers[1].id, classIds: junior, expense: 1500 },
    teachers[2] && { staffId: teachers[2].id, classIds: senior, expense: 1800 },
  ].filter(Boolean).map((c) => ({ id: newId(), schoolId: s.id, active: true, ...c! }))
  await m.getRepository(Counselor).insert(counselors)
  const counselorFor = (classId: string) => counselors.find((c) => c.classIds.includes(classId)) ?? counselors[0]

  await m.getRepository(AdmissionFormFee).insert(
    s.classes.map((c) => ({ id: newId(), schoolId: s.id, sessionId: s.session.id, classId: c.id, amount: 300 + Math.floor(c.index / 5) * 200, commission: 50 + Math.floor(c.index / 5) * 25 })),
  )

  const followUps: Array<Record<string, unknown>> = []
  const notes = ['Called parent, will visit the school this week', 'Asked about transport and fee', 'Visited campus, wants to compare with another school', 'Parent busy, call again', 'Collected the admission form']
  const rows = Array.from({ length: 36 }, (_, i) => {
    const gender = rng.chance(0.5) ? 'Male' : 'Female'
    const lastName = rng.pick(SURNAMES)
    const enquiryDate = i < 3 ? TODAY : rng.date('2026-09-01', TODAY)
    const status: EnquiryStatus = i < 3 ? 'Open' : rng.pick(['Open', 'Open', 'Follow Up', 'Follow Up', 'Converted', 'Closed'])
    const cls = rng.pick(s.classes)
    const id = newId()
    // Follow-ups between the enquiry and today; the last one sets the status.
    const calls = status === 'Open' ? 0 : rng.int(1, 3)
    let day = enquiryDate
    for (let k = 0; k < calls && day < TODAY; k++) {
      day = rng.date(addDays(day, 1) > TODAY ? TODAY : addDays(day, 1), TODAY)
      const last = k === calls - 1
      const outcome = last && status === 'Closed' ? 'Closed' : 'Follow Up'
      followUps.push({
        id: newId(), schoolId: s.id, sessionId: s.session.id, enquiryId: id, followUpDate: day,
        note: outcome === 'Closed' ? 'Parent chose another school' : rng.pick(notes), outcome,
        nextFollowUp: outcome === 'Closed' ? null : rng.date(day, addDays(day, 7)), createdBy: userId,
        createdAt: new Date(`${day}T${pad(rng.int(9, 16), 2)}:${pad(rng.int(0, 59), 2)}:00+05:30`),
      })
    }
    const prev = rng.chance(0.7) ? rng.pick(schools) : null
    return {
      id, schoolId: s.id, sessionId: s.session.id, enquiryNo: `ENQ-${pad(i + 1, 4)}`, enquiryDate, classId: cls.id,
      formNumber: status === 'Converted' || rng.chance(0.3) ? `F-${pad(i + 1, 4)}` : null, source: rng.pick(['Walk-in', 'Phone', 'Website', 'Reference', 'Newspaper']),
      nextFollowUp: status === 'Open' || status === 'Follow Up' ? rng.date(addDays(TODAY, -5), addDays(TODAY, 10)) : null,
      firstName: gender === 'Male' ? rng.pick(MALE) : rng.pick(FEMALE), middleName: null, lastName, gender, community: null,
      category: rng.pick(['General', 'OBC', 'SC', 'EWS']), mobile: fakeMobile(rng), email: null,
      fatherName: `${rng.pick(ADULT_MALE)} ${lastName}`, motherName: `${rng.pick(ADULT_FEMALE)} ${lastName}`, details: {},
      probability: rng.pick([30, 50, 70, 90]), status, remarks: null, studentId: null,
      convertedOn: status === 'Converted' ? (day > enquiryDate ? day : enquiryDate) : null,
      counselorId: counselorFor(cls.id)?.id ?? null,
      previousSchoolId: prev?.id ?? null,
      previousClassId: prev && cls.index > 0 ? s.classes[cls.index - 1]!.id : null,
      createdAt: new Date(`${enquiryDate}T${pad(rng.int(9, 15), 2)}:${pad(rng.pick([0, 15, 30, 45]), 2)}:00+05:30`),
    }
  })
  await m.getRepository(Enquiry).insert(rows as never)
  await m.getRepository(EnquiryFollowUp).insert(followUps as never)
  await setSequence(m, s.id, `enq:${s.session.id}`, rows.length)
}

// ---- main -----------------------------------------------------------------------------------

/**
 * Class teachers and about six weeks of registers (Mon–Sat). Most students miss a day now and then,
 * a few miss often, so the dashboard, absentee list and monthly grid have something real to show.
 * Today is only partly taken, and the demo teacher's own class is left for them to mark.
 */
async function seedAttendance(m: EntityManager, s: SeededSchool, rng: Rng, data: { students: Student[]; enrolments: Enrolment[] }, takenById: string) {
  const teachers = (s.staffByRole.get('Teacher') ?? []).filter((t) => t.active);
  const sections = s.classes.flatMap((c) => c.sections.map((section) => ({ c, section })));
  const demoIndex = Math.max(0, sections.findIndex(({ c }) => c.name === '5th'));
  const ordered = [sections[demoIndex]!, ...sections.filter((_, i) => i !== demoIndex)];
  const teacherOf = new Map<string, Staff>();
  const assignments = ordered.map(({ c, section }, i) => {
    const staff = i === 0 ? teachers[0]! : teachers[1 + ((i - 1) % Math.max(1, teachers.length - 1))]!;
    teacherOf.set(`${c.id}:${section}`, staff);
    return { id: newId(), schoolId: s.id, sessionId: s.session.id, classId: c.id, section, staffId: staff.id };
  });
  await m.getRepository(ClassTeacher).insert(assignments);

  const active = new Set(data.students.filter((st) => st.status === 'Active').map((st) => st.id));
  const bySection = new Map<string, string[]>();
  for (const e of data.enrolments) {
    if (e.sessionId !== s.session.id || !active.has(e.studentId)) continue;
    const key = `${e.classId}:${e.section}`;
    bySection.set(key, [...(bySection.get(key) ?? []), e.studentId]);
  }
  // Each student's habit: most are rarely away, about one in twelve is often away.
  const absentRate = new Map([...active].map((id) => [id, rng.chance(0.08) ? 0.14 + rng.next() * 0.1 : 0.01 + rng.next() * 0.05]));

  const today = localToday();
  const demoKey = `${ordered[0]!.c.id}:${ordered[0]!.section}`;
  const registers: Array<Record<string, unknown>> = [];
  const marks: Array<Record<string, unknown>> = [];
  for (let date = addDays(today, -42); date <= today; date = addDays(date, 1)) {
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0 || date < s.session.startDate) continue;
    for (const [key, students] of bySection) {
      if (date === today && (key === demoKey || rng.chance(0.35))) continue;
      const [classId, section] = key.split(':') as [string, string];
      const registerId = newId();
      const day: Mark[] = [];
      for (const studentId of students) {
        const r = rng.next();
        const rate = absentRate.get(studentId)!;
        const status: Mark = r < rate ? 'A' : r < rate + 0.012 ? 'L' : r < rate + 0.02 ? 'H' : 'P';
        day.push(status);
        marks.push({ id: newId(), schoolId: s.id, sessionId: s.session.id, registerId, studentId, classId, section, date, status, remark: status === 'L' ? rng.pick(['Family function', 'Unwell', 'Out of station']) : null });
      }
      const staff = teacherOf.get(key);
      const takenByName = staff ? [staff.firstName, staff.lastName].filter(Boolean).join(' ') : 'Administrator';
      registers.push({ id: registerId, schoolId: s.id, sessionId: s.session.id, classId, section, date, takenById, takenByName, ...tally(day) });
    }
  }
  await insertMany(m, AttendanceRegister, registers as never);
  await insertMany(m, AttendanceMark, marks as never);
  return { registers: registers.length, marks: marks.length };
}

async function seed(m: EntityManager) {
  const superId = await user(m, SUPER_ADMIN.name, SUPER_ADMIN.email, '9000000001', SUPER_ADMIN.password, true, SUPER_ADMIN.custom);

  const plans = new Map<string, Plan>();
  for (const [i, p] of PLANS.entries()) {
    const row = { id: newId(), ...p, active: true, sortOrder: i } as Plan;
    await m.getRepository(Plan).insert(row);
    plans.set(p.code, row);
  }
  await m.getRepository(PlatformSetting).insert({
    key: VENDOR_KEY,
    value: { legalName: 'Ribhava Software Technologies (demo)', gstin: '', address: 'Lucknow, Uttar Pradesh', supportEmail: 'support@schoolerp.test', supportPhone: '9000099999', invoicePrefix: 'RBV/SE/' },
  });

  let invoice = 0;
  const schoolIds = new Map<string, string>();
  for (const [i, row] of SCHOOLS.entries()) {
    const plan = plans.get(row.plan)!;
    const id = newId();
    schoolIds.set(row.key, id);
    await m.getRepository(School).insert({
      id, code: `SE-${pad(i + 1, 4)}`, name: row.name, shortName: null, board: row.board, address: `${12 + i * 7}, Station Road`, city: row.city,
      state: 'Uttar Pradesh', pincode: `2${pad(10001 + i * 113, 5)}`, phone: `90000${pad(10001 + i * 37, 5)}`, email: row.adminLogin, affiliationNo: null, udiseCode: null,
      status: row.status, statusReason: row.status === 'suspended' ? 'Closed for the session; requested by the school.' : null, planId: plan.id,
      studentLimit: row.limit, subscriptionStart: row.start, subscriptionEnd: row.end, adminName: row.adminName, adminLogin: row.adminLogin,
      adminMobile: `90000${pad(10001 + i * 37, 5)}`, logoUrl: null,
    });
    const pay = (start: string, end: string, limit: number, mode: string) => {
      invoice++;
      return {
        id: newId(), schoolId: id, invoiceNo: `RBV/SE/${pad(invoice, 4)}`, paidOn: start, periodStart: start, periodEnd: end, planId: plan.id,
        studentLimit: limit, amount: money(plan.pricePerStudent * limit), mode, reference: mode === 'Cash' ? '' : `UTR${pad(invoice * 7919, 8)}`, recordedBy: superId,
      };
    };
    const prevStart = addMonths(row.start, -12);
    const payments = [pay(prevStart, addDays(row.start, -1), row.limit - 50, i % 2 ? 'NEFT' : 'UPI')];
    if (row.status !== 'suspended') payments.push(pay(row.start, row.end, row.limit, i % 3 ? 'NEFT' : 'Cheque'));
    await m.getRepository(SubscriptionPayment).insert(payments);
  }
  await setSequence(m, 'platform', 'invoice', invoice);
  await setSequence(m, 'platform', 'school', SCHOOLS.length);

  // Logins.
  const gfId = schoolIds.get('greenfield')!;
  const srId = schoolIds.get('sunrise')!;
  const gfAdmin = await user(m, DEMO_LOGINS.greenfieldAdmin.name, DEMO_LOGINS.greenfieldAdmin.email, '9000010001', DEMO_LOGINS.greenfieldAdmin.password);
  await membership(m, gfAdmin, gfId, 'admin');
  await membership(m, gfAdmin, srId, 'admin');
  for (const [i, row] of SCHOOLS.entries()) {
    if (row.key === 'greenfield' || row.key === 'sunrise') continue;
    const uid = await user(m, row.adminName, row.adminLogin, `90000${pad(10001 + i * 37, 5)}`, OTHER_ADMIN_PASSWORD);
    await membership(m, uid, schoolIds.get(row.key)!, 'admin');
  }

  // Academic data: full detail for the two demo schools, bulk students for the others.
  for (const [i, row] of SCHOOLS.entries()) {
    const id = schoolIds.get(row.key)!;
    const rng = createRng(2627 + i * 101);
    const s = await seedMasters(m, id, row.limit, row.detailed);
    if (!row.detailed) {
      if (row.students) await seedStudents(m, s, rng, row.students);
      continue;
    }
    await seedStaff(m, s, rng, `${row.key}.demo.schoolerp.test`);
    const structures = await seedFeeStructures(m, s);
    const data = await seedStudents(m, s, rng, null);
    await seedEnquiries(m, s, rng, gfAdmin);

    // Link demo logins to their staff records.
    const link = async (role: string, login: { email: string; password: string; name: string }, memberRole: Role) => {
      const staff = s.staffByRole.get(role)![0]!;
      const [first, ...rest] = login.name.split(' ');
      const uid = await user(m, login.name, login.email, staff.mobile, login.password);
      await m.getRepository(Staff).update(staff.id, { userId: uid, email: login.email, firstName: first!, lastName: rest.join(' ') || null });
      await membership(m, uid, id, memberRole, staff.id);
      return uid;
    };
    let collector = gfAdmin;
    if (row.key === 'greenfield') {
      collector = await link('Accountant', DEMO_LOGINS.greenfieldAccounts, 'accountant');
      await link('Teacher', DEMO_LOGINS.greenfieldTeacher, 'teacher');
    } else {
      collector = await link('Principal', DEMO_LOGINS.sunrisePrincipal, 'principal');
    }
    await seedReceipts(m, s, rng, structures, data, collector);
    await seedAttendance(m, s, rng, data, collector);
    await seedPayroll(m, s, rng, collector, gfAdmin);
  }

  // Support tickets (school side and vendor replies).
  const tickets: Array<[string, string, string, string, string, Ticket['status'], string, Array<['school' | 'vendor', string, string]>]> = [
    ['greenfield', 'Report a bug', 'Fee Management', 'Due slip prints two pages for one student', 'Medium — I can work around it', 'In Progress', '2026-12-12', [['school', 'Demo Administrator', 'When I print the due slip for class 5 A, each student takes two pages.'], ['vendor', 'SchoolERP Support', 'Thanks — we can reproduce it with A5 paper. A fix is in progress.']]],
    ['orchid', 'New requirement', 'Examinations', 'Co-scholastic grades on the report card', 'Low', 'Open', '2026-12-14', [['school', 'Arun Mehta', 'Please add art, music and sports grades to the term report card.']]],
    ['vidya', 'Raise a complaint', 'Communication', 'Absent SMS not delivered on Monday', 'High — blocks part of my work', 'Open', '2026-12-15', [['school', 'Pooja Saxena', 'Parents did not get the absent SMS on Monday morning.']]],
    ['sunrise', 'Suggestion', 'Student Management', 'Bulk photo upload for ID cards', 'Low', 'Resolved', '2026-11-28', [['school', 'Kavita Rao', 'Uploading photos one by one takes long. Can we upload a zip?'], ['vendor', 'SchoolERP Support', 'Added to Bulk Edit → Student photos. Name each file by SR number.']]],
  ];
  for (const [i, [key, kind, module, title, severity, status, date, messages]] of tickets.entries()) {
    const ticketId = newId();
    const at = new Date(`${date}T10:00:00+05:30`);
    await m.getRepository(Ticket).insert({ id: ticketId, schoolId: schoolIds.get(key)!, number: `TKT-${pad(i + 1, 4)}`, kind, module, title, severity, status, raisedBy: superId, screen: null, createdAt: at, updatedAt: at });
    await m.getRepository(TicketMessage).insert(
      messages.map(([side, authorName, text], j) => ({ id: newId(), ticketId, side, authorId: superId, authorName, text, createdAt: new Date(at.getTime() + j * 86_400_000) })),
    );
  }
  await setSequence(m, 'platform', 'ticket', tickets.length);
}

async function main() {
  // A real school's server never gets demo data. A demo server opts in with SEED_DEMO=true (deploy/setup.sh --demo), and
  // even then only an empty database is seeded and --reset is refused.
  const demoServer = process.env.SEED_DEMO === 'true';
  if (isProd && !demoServer) throw new Error('Refusing to seed demo data in production (set SEED_DEMO=true only on a demo server)');
  if (isProd && !SUPER_ADMIN.custom) throw new Error('On a server, set SEED_SUPER_ADMIN_EMAIL and SEED_SUPER_ADMIN_PASSWORD: the demo super admin password is public');
  const reset = process.argv.includes('--reset');
  if (isProd && reset) throw new Error('Refusing --reset in production');
  await dataSource.initialize();
  try {
    const users = await dataSource.getRepository(User).count();
    if (isProd && users > 0) {
      console.log(`The database already has ${users} users: demo data is not loaded on top of existing data.`);
      return;
    }
    const seeded = await dataSource.getRepository(User).existsBy({ email: DEMO_LOGINS.superAdmin.email }) || await dataSource.getRepository(User).existsBy({ email: SUPER_ADMIN.email });
    if (seeded && !reset) {
      console.log('Demo data is already there. Run `npm run seed -- --reset` to rebuild it.');
      return;
    }
    const started = Date.now();
    await dataSource.transaction(async (m) => {
      if (reset) {
        const tables: Array<{ tablename: string }> = await m.query(`SELECT tablename FROM pg_tables WHERE schemaname = $1 AND tablename <> 'schema_migrations'`, [env.DATABASE_SCHEMA]);
        await m.query(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
      }
      await seed(m);
    });
    const counts: Array<{ t: string; n: number }> = await dataSource.query(
      `SELECT 'schools' t, COUNT(*)::int n FROM schools UNION ALL SELECT 'students', COUNT(*)::int FROM students UNION ALL SELECT 'staff', COUNT(*)::int FROM staff UNION ALL SELECT 'receipts', COUNT(*)::int FROM fee_receipts UNION ALL SELECT 'attendance marks', COUNT(*)::int FROM attendance_marks UNION ALL SELECT 'payslips', COUNT(*)::int FROM payslips UNION ALL SELECT 'users', COUNT(*)::int FROM users`,
    );
    console.log(`Seeded in ${((Date.now() - started) / 1000).toFixed(1)}s: ${counts.map((c) => `${c.n} ${c.t}`).join(', ')}`);
    console.log('\nDemo logins:');
    for (const [key, l] of Object.entries(DEMO_LOGINS)) {
      if (key === 'superAdmin') console.log(`  ${SUPER_ADMIN.email.padEnd(28)} ${SUPER_ADMIN.custom ? '(super admin: password from SEED_SUPER_ADMIN_PASSWORD)' : l.password}`);
      else console.log(`  ${l.email.padEnd(28)} ${l.password}`);
    }
    console.log(`  other school admins (admin@<school>.demo.schoolerp.test) use ${OTHER_ADMIN_PASSWORD}`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
