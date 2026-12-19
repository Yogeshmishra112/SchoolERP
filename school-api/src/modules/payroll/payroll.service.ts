import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, type Repository } from 'typeorm';
import { Conflict, Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { paginate } from '../../common/http/pagination.js';
import { newId } from '../../common/utils/id.js';
import { money } from '../../common/utils/money.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { localToday } from '../attendance/attendance.rules.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { Department } from '../setup/entities/department.entity.js';
import { HrService } from '../hr/hr.service.js';
import { Staff } from '../staff/entities/staff.entity.js';
import {
  Payslip,
  SalaryAdvance,
  SalaryHead,
  SalaryStructure,
  SalaryTransaction,
  SecurityDeposit,
  type SalaryTxnKind,
} from './entities/payroll.entities.js';
import { computeSlip, monthlyPreview, PayrollRuleError, type HeadDef, type Recovery, type StructureLine } from './payroll-calculator.js';
import type { AdvanceInput, CreateSlipInput, HeadInput, HeadUpdateInput, PayInput, RefundInput, SecurityInput, StructureInput, TxnQuery } from './payroll.schemas.js';

/** Heads every school starts with. Basic, advance recovery and security money are system heads. */
export const DEFAULT_HEADS: Array<Pick<SalaryHead, 'name' | 'type' | 'calc' | 'rate' | 'prorate' | 'system' | 'sortOrder'>> = [
  { name: 'Basic', type: 'Earning', calc: 'Fixed', rate: 0, prorate: true, system: 'basic', sortOrder: 0 },
  { name: 'HRA', type: 'Earning', calc: 'Fixed', rate: 0, prorate: true, system: null, sortOrder: 10 },
  { name: 'Conveyance', type: 'Earning', calc: 'Fixed', rate: 0, prorate: false, system: null, sortOrder: 20 },
  { name: 'Provident Fund', type: 'Deduction', calc: 'PercentOfBasic', rate: 12, prorate: true, system: null, sortOrder: 100 },
  { name: 'Advance recovery', type: 'Deduction', calc: 'Fixed', rate: 0, prorate: false, system: 'advance', sortOrder: 900 },
  { name: 'Security money', type: 'Deduction', calc: 'Fixed', rate: 0, prorate: false, system: 'security', sortOrder: 910 },
];

const toHead = (h: SalaryHead): HeadDef => ({
  id: h.id,
  name: h.name,
  type: h.type,
  calc: h.calc,
  rate: Number(h.rate),
  prorate: h.prorate,
  system: h.system,
  sortOrder: h.sortOrder,
  active: h.active,
});

const monthEnd = (m: string) => {
  const [y, mo] = m.split('-').map(Number) as [number, number];
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`;
};

/** Turns calculator errors into the API's 422. */
function rule<T>(work: () => T): T {
  try {
    return work();
  } catch (err) {
    if (err instanceof PayrollRuleError) throw RuleViolation(err.message);
    throw err;
  }
}

@Injectable()
export class PayrollService {
  constructor(
    @InjectScoped(SalaryHead) private readonly heads: ScopedRepository<SalaryHead>,
    @InjectScoped(SalaryStructure) private readonly structures: ScopedRepository<SalaryStructure>,
    @InjectScoped(Payslip) private readonly slips: ScopedRepository<Payslip>,
    @InjectScoped(SalaryAdvance) private readonly advances: ScopedRepository<SalaryAdvance>,
    @InjectScoped(SecurityDeposit) private readonly deposits: ScopedRepository<SecurityDeposit>,
    @InjectScoped(SalaryTransaction) private readonly txns: ScopedRepository<SalaryTransaction>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    @InjectScoped(Department) private readonly departments: ScopedRepository<Department>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
    private readonly hr: HrService,
  ) {}

  // ---- helpers --------------------------------------------------------------------------------

  private async session() {
    return this.sessions.findOneByOrFail({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
  }

  private sessionShort(name: string) {
    return `${name.slice(2, 4)}${name.slice(7, 9)}`;
  }

  /** A month the selected session covers and that has started. */
  private async checkMonth(month: string) {
    const s = await this.session();
    if (month < s.startDate.slice(0, 7) || month > s.endDate.slice(0, 7)) throw RuleViolation(`${month} is outside session ${s.name}`);
    if (month > localToday().slice(0, 7)) throw RuleViolation('Salary cannot be created for a month that has not started');
    return s;
  }

  /** The school's heads, creating the defaults the first time payroll is opened. */
  async headDefs(): Promise<SalaryHead[]> {
    const rows = await this.heads.find({ order: { sortOrder: 'ASC', name: 'ASC' } });
    if (rows.length) return rows;
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`salary-heads:${RequestContext.schoolId()}`]);
      const again = await this.heads.find({ order: { sortOrder: 'ASC' } });
      if (again.length) return again;
      return this.heads.saveMany(DEFAULT_HEADS.map((h) => this.heads.create({ id: newId(), ...h, active: true })));
    });
  }

  private async names(ids: string[]) {
    if (!ids.length) return new Map<string, Staff>();
    const rows = await this.staff.find({ where: { id: In([...new Set(ids)]) }, withDeleted: true });
    return new Map(rows.map((s) => [s.id, s]));
  }

  private staffName = (s: Staff | undefined) => (s ? fullName(s.firstName, s.middleName, s.lastName) : '—');

  private outstandingAdvance = async (staffId: string, exceptSlipId?: string): Promise<{ advance: SalaryAdvance; rec: Recovery } | null> => {
    const advance = await this.advances.findOne({ staffId, status: 'Open' });
    if (!advance) return null;
    const pending = await this.pendingRecovery('advanceId', advance.id, 'advance', exceptSlipId);
    return { advance, rec: { monthly: advance.monthlyRecovery, remaining: money(advance.amount - advance.recovered - pending) } };
  };

  private outstandingSecurity = async (staffId: string, exceptSlipId?: string): Promise<{ deposit: SecurityDeposit; rec: Recovery } | null> => {
    const deposit = await this.deposits.findOne({ staffId, status: 'Collecting' });
    if (!deposit) return null;
    const pending = await this.pendingRecovery('securityId', deposit.id, 'security', exceptSlipId);
    return { deposit, rec: { monthly: deposit.monthlyDeduction, remaining: money(deposit.target - deposit.held - pending) } };
  };

  /** Amounts already set aside in payslips not yet approved. */
  private async pendingRecovery(column: 'advanceId' | 'securityId', id: string, system: 'advance' | 'security', exceptSlipId?: string) {
    const heads = await this.headDefs();
    const headId = heads.find((h) => h.system === system)?.id;
    const slips = await this.slips.find({ where: { [column]: id, status: 'Requested' } as never });
    return slips.filter((s) => s.id !== exceptSlipId).reduce((n, s) => n + (s.lines.find((l) => l.headId === headId)?.amount ?? 0), 0);
  }

  // ---- salary heads ---------------------------------------------------------------------------

  async listHeads() {
    const rows = await this.headDefs();
    const used = await this.structures.find();
    return { items: rows.map((h) => ({ ...toHead(h), staffCount: used.filter((s) => s.lines.some((l) => l.headId === h.id)).length })) };
  }

  async createHead(input: HeadInput) {
    await this.headDefs();
    if (await this.heads.exists({ name: input.name })) throw RuleViolation(`A head named ${input.name} already exists`, [{ path: 'name', message: 'Name is taken' }]);
    const head = await this.heads.save(this.heads.create({ id: newId(), ...input, rate: input.calc === 'Fixed' ? 0 : input.rate, system: null, sortOrder: input.sortOrder ?? (input.type === 'Earning' ? 50 : 150) }));
    await this.audit.record('create', 'SalaryHead', head.id, { name: head.name });
    return toHead(head);
  }

  async updateHead(id: string, input: HeadUpdateInput) {
    const head = await this.heads.get(id);
    if (head.system && (input.calc || input.active === false)) throw RuleViolation(`${head.name} is used by the system: only its name and order can change`);
    if (input.name && input.name !== head.name && (await this.heads.exists({ name: input.name }))) throw RuleViolation(`A head named ${input.name} already exists`, [{ path: 'name', message: 'Name is taken' }]);
    Object.assign(head, input);
    if (head.calc === 'Fixed') head.rate = 0;
    else if (!(Number(head.rate) > 0)) throw RuleViolation('Enter the percent of Basic', [{ path: 'rate', message: 'Enter the percent of Basic' }]);
    const saved = await this.heads.save(head);
    await this.audit.record('update', 'SalaryHead', id, input);
    return toHead(saved);
  }

  async removeHead(id: string) {
    const head = await this.heads.get(id);
    if (head.system) throw RuleViolation(`${head.name} is used by the system and cannot be deleted`);
    const used = (await this.structures.find()).filter((s) => s.lines.some((l) => l.headId === id)).length;
    if (used) throw RuleViolation(`${head.name} is in ${used} staff salar${used === 1 ? 'y' : 'ies'}. Remove it there first, or mark it inactive.`);
    await this.heads.softRemove(id);
    await this.audit.record('delete', 'SalaryHead', id);
  }

  // ---- salary structure (staff profile › Salary) ----------------------------------------------

  async staffSalary(staffId: string) {
    const member = await this.staff.get(staffId);
    const heads = await this.headDefs();
    const structure = await this.structures.findOne({ staffId });
    const defs = heads.map(toHead);
    const preview = structure ? rule(() => monthlyPreview(defs, structure.lines)) : null;
    const [slips, advance, security] = await Promise.all([
      this.slips.find({ where: { staffId, status: Not('Rejected') }, order: { month: 'DESC' }, take: 24 }),
      this.advances.findOne({ staffId, status: 'Open' }),
      this.deposits.findOne({ staffId, status: In(['Collecting', 'Held']) as never }),
    ]);
    return {
      staff: { id: member.id, name: this.staffName(member), empCode: member.empCode, salary: member.salary, paymentMode: member.paymentMode, bank: member.bank },
      heads: defs,
      structure: structure ? { lines: structure.lines, effectiveFrom: structure.effectiveFrom } : null,
      preview: preview && { earnings: preview.earnings, deductions: preview.deductions, net: preview.net, lines: preview.lines },
      slips: slips.map((s) => this.toSlipRow(s)),
      advance: advance && this.toAdvance(advance),
      security: security && this.toDeposit(security),
    };
  }

  async saveStructure(staffId: string, input: StructureInput) {
    const member = await this.staff.get(staffId);
    const defs = (await this.headDefs()).map(toHead);
    const byId = new Map(defs.map((h) => [h.id, h]));
    for (const l of input.lines) {
      const h = byId.get(l.headId);
      if (!h) throw RuleViolation('One of the heads does not exist');
      if (h.system === 'advance' || h.system === 'security') throw RuleViolation(`${h.name} is added automatically from Advance Salary and Security Money`);
      if (!h.active) throw RuleViolation(`${h.name} is inactive`);
    }
    const lines: StructureLine[] = input.lines.map((l) => ({ headId: l.headId, amount: byId.get(l.headId)!.calc === 'Fixed' ? money(l.amount) : 0 }));
    const preview = rule(() => monthlyPreview(defs, lines));
    const existing = await this.structures.findOne({ staffId });
    const row = existing ?? this.structures.create({ id: newId(), staffId });
    row.lines = lines;
    row.effectiveFrom = input.effectiveFrom ?? row.effectiveFrom ?? null;
    await this.tx.run(async () => {
      await this.structures.save(row);
      // Keep the staff record's monthly salary in step with the gross.
      member.salary = preview.earnings;
      await this.staff.save(member);
    });
    await this.audit.record(existing ? 'update' : 'create', 'SalaryStructure', row.id, { staffId, gross: preview.earnings });
    return this.staffSalary(staffId);
  }

  // ---- payroll month --------------------------------------------------------------------------

  /** Every staff member due a salary for the month, with their payslip or "Not Created". */
  async month(month: string) {
    const end = monthEnd(month);
    const [staffRows, slips, structures, departments, unpaid] = await Promise.all([
      this.staff.find({ order: { firstName: 'ASC' } }),
      this.slips.find({ where: { month, status: Not('Rejected') } }),
      this.structures.find(),
      this.departments.find(),
      this.hr.unpaidByStaff(month),
    ]);
    const rejected = await this.slips.find({ where: { month, status: 'Rejected' }, order: { updatedAt: 'DESC' } });
    const slipOf = new Map(slips.map((s) => [s.staffId, s]));
    const rejectedOf = new Map<string, Payslip>();
    for (const r of rejected) if (!rejectedOf.has(r.staffId)) rejectedOf.set(r.staffId, r);
    const hasStructure = new Set(structures.map((s) => s.staffId));
    const deptName = new Map(departments.map((d) => [d.id, d.name]));
    const session = await this.session();

    const due = staffRows.filter((s) => slipOf.has(s.id) || (s.active && s.joiningDate <= end));
    const items = due.map((s) => {
      const slip = slipOf.get(s.id);
      const lastRejected = rejectedOf.get(s.id);
      return {
        staffId: s.id,
        name: this.staffName(s),
        empCode: s.empCode,
        department: s.departmentId ? (deptName.get(s.departmentId) ?? null) : null,
        designation: s.designation,
        paymentMode: s.paymentMode,
        session: session.name,
        month,
        hasStructure: hasStructure.has(s.id),
        /** Absent days, half days and leave without pay from the staff register. */
        unpaidSuggested: unpaid.get(s.id) ?? 0,
        slip: slip ? this.toSlipRow(slip) : null,
        status: slip ? slip.status : lastRejected ? 'Rejected' : 'Not Created',
        rejectReason: !slip && lastRejected ? lastRejected.rejectReason : null,
      };
    });
    const count = (st: string) => items.filter((i) => i.status === st).length;
    return {
      month,
      summary: {
        totalAmount: money(items.reduce((n, i) => n + (i.slip?.net ?? 0), 0)),
        paidAmount: money(items.reduce((n, i) => n + (i.slip?.paid ?? 0), 0)),
        requested: count('Requested'),
        approved: count('Approved'),
        paid: count('Paid'),
        notCreated: count('Not Created'),
        rejected: count('Rejected'),
      },
      items,
    };
  }

  async createSlip(input: CreateSlipInput) {
    const session = await this.checkMonth(input.month);
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`payslip:${input.staffId}`]);
      const unpaid = input.unpaidDays ?? Math.min(31, (await this.hr.unpaidByStaff(input.month)).get(input.staffId) ?? 0);
      return this.buildSlip(input.staffId, input.month, unpaid, input.remarks ?? null, session);
    });
  }

  /** Creates payslips (unpaid days from the staff register) for everyone in the month who has a salary and none yet. */
  async createBulk(month: string, staffIds?: string[]) {
    const session = await this.checkMonth(month);
    const view = await this.month(month);
    const targets = view.items.filter((i) => (i.status === 'Not Created' || i.status === 'Rejected') && (!staffIds || staffIds.includes(i.staffId)));
    const created: string[] = [];
    const skipped: Array<{ name: string; reason: string }> = [];
    for (const t of targets) {
      if (!t.hasStructure) {
        skipped.push({ name: t.name, reason: 'No salary set' });
        continue;
      }
      try {
        await this.tx.run(async (m) => {
          await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`payslip:${t.staffId}`]);
          created.push((await this.buildSlip(t.staffId, month, Math.min(31, t.unpaidSuggested), null, session)).slipNo);
        });
      } catch (err) {
        skipped.push({ name: t.name, reason: err instanceof Error ? err.message : 'Could not create' });
      }
    }
    return { created: created.length, skipped };
  }

  private async buildSlip(staffId: string, month: string, unpaidDays: number, remarks: string | null, session: AcademicSession) {
    const member = await this.staff.get(staffId);
    if (!member.active) throw RuleViolation(`${this.staffName(member)} is de-activated`);
    if (await this.slips.exists({ staffId, month, status: Not('Rejected') })) throw Conflict(`A payslip for ${month} already exists for ${this.staffName(member)}`);
    const structure = await this.structures.findOne({ staffId });
    if (!structure) throw RuleViolation(`Set ${this.staffName(member)}'s salary first (staff profile › Salary)`);
    const heads = (await this.headDefs()).map(toHead);
    const advance = await this.outstandingAdvance(staffId);
    const security = await this.outstandingSecurity(staffId);
    const result = rule(() =>
      computeSlip({ heads, structure: structure.lines, month, joiningDate: member.joiningDate, unpaidDays, advance: advance?.rec, security: security?.rec }),
    );
    const slipNo = await this.sequences.format(RequestContext.schoolId(), `payslip:${session.name}`, `PS/${this.sessionShort(session.name)}/`, 5);
    const slip = await this.slips.save(
      this.slips.create({
        id: newId(),
        sessionId: session.id,
        slipNo,
        staffId,
        month,
        daysInMonth: result.daysInMonth,
        unpaidDays,
        payDays: result.payDays,
        lines: result.lines,
        earnings: result.earnings,
        deductions: result.deductions,
        net: result.net,
        paid: 0,
        status: 'Requested',
        advanceId: advance && result.lines.some((l) => l.headId === heads.find((h) => h.system === 'advance')?.id) ? advance.advance.id : null,
        securityId: security && result.lines.some((l) => l.headId === heads.find((h) => h.system === 'security')?.id) ? security.deposit.id : null,
        remarks,
        createdBy: RequestContext.actor().userId,
      }),
    );
    await this.audit.record('create', 'Payslip', slip.id, { slipNo, staffId, month, net: slip.net });
    return slip;
  }

  async getSlip(id: string) {
    const slip = await this.slips.get(id);
    const member = (await this.names([slip.staffId])).get(slip.staffId);
    const dept = member?.departmentId ? await this.departments.findOne({ id: member.departmentId }) : null;
    const [txns, session] = await Promise.all([
      this.txns.find({ where: { payslipId: id }, order: { paidOn: 'ASC' } }),
      this.sessions.findOneBy({ id: slip.sessionId }),
    ]);
    return {
      ...this.toSlipRow(slip),
      session: session?.name ?? null,
      daysInMonth: slip.daysInMonth,
      unpaidDays: Number(slip.unpaidDays),
      payDays: Number(slip.payDays),
      lines: slip.lines,
      remarks: slip.remarks,
      rejectReason: slip.rejectReason,
      staff: member && {
        id: member.id,
        name: this.staffName(member),
        empCode: member.empCode,
        designation: member.designation,
        department: dept?.name ?? null,
        joiningDate: member.joiningDate,
        pan: member.pan,
        bank: member.bank,
      },
      payments: txns.map((t) => this.toTxn(t, member)),
    };
  }

  /** Approves requested payslips. Recoveries are booked against the advance and deposit here. */
  async approve(ids: string[]) {
    const actor = RequestContext.actor();
    const approved: string[] = [];
    const skipped: Array<{ slipNo: string; reason: string }> = [];
    for (const id of ids) {
      try {
        await this.tx.run(async (m) => {
          const first = await this.slips.get(id);
          await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`payslip:${first.staffId}`]);
          const slip = await this.slips.get(id);
          if (slip.status !== 'Requested') throw RuleViolation(`${slip.slipNo} is ${slip.status}`);
          if (actor.staffId && slip.staffId === actor.staffId) throw Forbidden('You cannot approve your own payslip');
          const heads = await this.headDefs();
          const take = (system: 'advance' | 'security') => slip.lines.find((l) => l.headId === heads.find((h) => h.system === system)?.id)?.amount ?? 0;
          if (slip.advanceId) {
            const adv = await this.advances.get(slip.advanceId);
            const amount = take('advance');
            if (money(adv.recovered + amount) > adv.amount) throw RuleViolation(`${slip.slipNo}: the advance recovery is more than what is owed. Reject and create it again.`);
            adv.recovered = money(adv.recovered + amount);
            if (adv.recovered >= adv.amount) adv.status = 'Closed';
            await this.advances.save(adv);
          }
          if (slip.securityId) {
            const dep = await this.deposits.get(slip.securityId);
            const amount = take('security');
            if (money(dep.held + amount) > dep.target) throw RuleViolation(`${slip.slipNo}: security money is more than the total. Reject and create it again.`);
            dep.held = money(dep.held + amount);
            if (dep.held >= dep.target) dep.status = 'Held';
            await this.deposits.save(dep);
          }
          slip.status = 'Approved';
          slip.approvedBy = actor.userId;
          await this.slips.save(slip);
          await this.audit.record('approve', 'Payslip', slip.id, { slipNo: slip.slipNo });
          approved.push(slip.slipNo);
        });
      } catch (err) {
        const slip = await this.slips.findOne({ id });
        skipped.push({ slipNo: slip?.slipNo ?? id, reason: err instanceof Error ? err.message : 'Could not approve' });
      }
    }
    if (ids.length === 1 && skipped.length) throw RuleViolation(skipped[0]!.reason);
    return { approved: approved.length, skipped };
  }

  async reject(id: string, reason: string) {
    const slip = await this.slips.get(id);
    if (slip.status !== 'Requested') throw RuleViolation(`Only a requested payslip can be rejected; ${slip.slipNo} is ${slip.status}`);
    slip.status = 'Rejected';
    slip.rejectReason = reason;
    await this.slips.save(slip);
    await this.audit.record('reject', 'Payslip', id, { reason });
    return this.getSlip(id);
  }

  async pay(id: string, input: PayInput) {
    return this.tx.run(async (m) => {
      const slip = await this.slips.get(id);
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`payslip:${slip.staffId}`]);
      const fresh = await this.slips.get(id);
      if (fresh.status !== 'Approved') throw RuleViolation(fresh.status === 'Paid' ? `${fresh.slipNo} is already paid` : `Approve ${fresh.slipNo} before paying it`);
      const due = money(fresh.net - fresh.paid);
      const amount = money(input.amount ?? due);
      if (amount > due) throw RuleViolation(`Only ₹${due} is left to pay on ${fresh.slipNo}`, [{ path: 'amount', message: `At most ₹${due}` }]);
      if (input.paidOn > localToday()) throw RuleViolation('The payment date cannot be in the future', [{ path: 'paidOn', message: 'Not in the future' }]);
      await this.payout('Salary', fresh.staffId, amount, input, { payslipId: fresh.id }, fresh.sessionId);
      fresh.paid = money(fresh.paid + amount);
      if (fresh.paid >= fresh.net) fresh.status = 'Paid';
      await this.slips.save(fresh);
      await this.audit.record('pay', 'Payslip', fresh.id, { amount });
      return this.getSlip(id);
    });
  }

  private async payout(
    kind: SalaryTxnKind,
    staffId: string,
    amount: number,
    input: { paidOn: string; mode: string; reference: string | null; remarks?: string | null },
    link: { payslipId?: string; advanceId?: string; securityId?: string },
    sessionId = RequestContext.sessionId(),
  ) {
    const session = await this.sessions.findOneByOrFail({ id: sessionId });
    const txnNo = await this.sequences.format(RequestContext.schoolId(), `salary-txn:${session.name}`, `ST/${this.sessionShort(session.name)}/`, 5);
    return this.txns.save(
      this.txns.create({
        id: newId(),
        sessionId,
        txnNo,
        staffId,
        kind,
        payslipId: link.payslipId ?? null,
        advanceId: link.advanceId ?? null,
        securityId: link.securityId ?? null,
        paidOn: input.paidOn,
        amount,
        mode: input.mode,
        reference: input.reference,
        remarks: input.remarks ?? null,
        paidBy: RequestContext.actor().userId,
      }),
    );
  }

  // ---- advances -------------------------------------------------------------------------------

  async listAdvances() {
    const rows = await this.advances.find({ order: { givenOn: 'DESC' } });
    const names = await this.names(rows.map((r) => r.staffId));
    return { items: rows.map((r) => ({ ...this.toAdvance(r), staffName: this.staffName(names.get(r.staffId)), empCode: names.get(r.staffId)?.empCode ?? null })) };
  }

  async giveAdvance(input: AdvanceInput) {
    if (input.givenOn > localToday()) throw RuleViolation('The date cannot be in the future', [{ path: 'givenOn', message: 'Not in the future' }]);
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`payslip:${input.staffId}`]);
      const member = await this.staff.get(input.staffId);
      if (!member.active) throw RuleViolation(`${this.staffName(member)} is de-activated`);
      const open = await this.advances.findOne({ staffId: input.staffId, status: 'Open' });
      if (open) throw RuleViolation(`${this.staffName(member)} already has an advance of ₹${open.amount} with ₹${money(open.amount - open.recovered)} still to recover`);
      const adv = await this.advances.save(
        this.advances.create({ id: newId(), staffId: input.staffId, amount: input.amount, monthlyRecovery: input.monthlyRecovery, recovered: 0, givenOn: input.givenOn, status: 'Open', remarks: input.remarks }),
      );
      await this.payout('Advance', input.staffId, input.amount, { paidOn: input.givenOn, mode: input.mode, reference: input.reference, remarks: input.remarks }, { advanceId: adv.id });
      await this.audit.record('create', 'SalaryAdvance', adv.id, { staffId: input.staffId, amount: input.amount });
      return this.toAdvance(adv);
    });
  }

  // ---- security money -------------------------------------------------------------------------

  async listSecurity() {
    const rows = await this.deposits.find({ order: { since: 'DESC' } });
    const names = await this.names(rows.map((r) => r.staffId));
    return { items: rows.map((r) => ({ ...this.toDeposit(r), staffName: this.staffName(names.get(r.staffId)), empCode: names.get(r.staffId)?.empCode ?? null })) };
  }

  async startSecurity(input: SecurityInput) {
    const member = await this.staff.get(input.staffId);
    const open = await this.deposits.findOne({ staffId: input.staffId, status: In(['Collecting', 'Held']) as never });
    if (open) throw RuleViolation(`${this.staffName(member)} already has security money of ₹${open.target}`);
    const dep = await this.deposits.save(
      this.deposits.create({ id: newId(), staffId: input.staffId, target: input.target, monthlyDeduction: input.monthlyDeduction, held: 0, since: input.since, status: 'Collecting', refundedOn: null }),
    );
    await this.audit.record('create', 'SecurityDeposit', dep.id, { staffId: input.staffId, target: input.target });
    return this.toDeposit(dep);
  }

  async refundSecurity(id: string, input: RefundInput) {
    return this.tx.run(async (m) => {
      const dep = await this.deposits.get(id);
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`payslip:${dep.staffId}`]);
      if (dep.status === 'Refunded') throw RuleViolation('This security money is already refunded');
      if (await this.slips.exists({ securityId: id, status: 'Requested' })) throw RuleViolation('A payslip not yet approved still deducts security money. Approve or reject it first.');
      if (input.paidOn > localToday()) throw RuleViolation('The date cannot be in the future', [{ path: 'paidOn', message: 'Not in the future' }]);
      if (dep.held > 0) await this.payout('Security refund', dep.staffId, dep.held, input, { securityId: dep.id });
      dep.status = 'Refunded';
      dep.refundedOn = input.paidOn;
      await this.deposits.save(dep);
      await this.audit.record('refund', 'SecurityDeposit', id, { amount: dep.held });
      return this.toDeposit(dep);
    });
  }

  // ---- transactions ---------------------------------------------------------------------------

  async listTransactions(q: TxnQuery) {
    const qb = this.txns.qb('t');
    if (q.month) qb.andWhere("to_char(t.paidOn, 'YYYY-MM') = :month", { month: q.month });
    if (q.staffId) qb.andWhere('t.staffId = :staffId', { staffId: q.staffId });
    if (q.kind) qb.andWhere('t.kind = :kind', { kind: q.kind });
    const page = await paginate(qb, q, { search: ['t.txn_no', 't.reference'], sortable: { paidOn: 't.paidOn' }, defaultSort: 't.paidOn' }, (t) => t);
    const names = await this.names(page.items.map((t) => t.staffId));
    const slips = await this.slips.find({ where: { id: In(page.items.map((t) => t.payslipId).filter((x): x is string => !!x)) } });
    const slipNo = new Map(slips.map((s) => [s.id, { slipNo: s.slipNo, month: s.month }]));
    const totals = await this.txns
      .qb('t')
      .select('COALESCE(SUM(t.amount), 0)', 'total')
      .andWhere(q.month ? "to_char(t.paidOn, 'YYYY-MM') = :month" : '1=1', { month: q.month })
      .getRawOne<{ total: string }>();
    return {
      ...page,
      totalAmount: money(totals?.total),
      items: page.items.map((t) => ({ ...this.toTxn(t, names.get(t.staffId)), payslip: t.payslipId ? (slipNo.get(t.payslipId) ?? null) : null })),
    };
  }

  // ---- shapes ---------------------------------------------------------------------------------

  private toSlipRow(s: Payslip) {
    return { id: s.id, slipNo: s.slipNo, staffId: s.staffId, month: s.month, earnings: s.earnings, deductions: s.deductions, net: s.net, paid: s.paid, status: s.status, payDays: Number(s.payDays), createdAt: s.createdAt };
  }

  private toAdvance(a: SalaryAdvance) {
    return { id: a.id, staffId: a.staffId, amount: a.amount, monthlyRecovery: a.monthlyRecovery, recovered: a.recovered, outstanding: money(a.amount - a.recovered), givenOn: a.givenOn, status: a.status, remarks: a.remarks };
  }

  private toDeposit(d: SecurityDeposit) {
    return { id: d.id, staffId: d.staffId, target: d.target, monthlyDeduction: d.monthlyDeduction, held: d.held, since: d.since, status: d.status, refundedOn: d.refundedOn };
  }

  private toTxn(t: SalaryTransaction, member: Staff | undefined) {
    return { id: t.id, txnNo: t.txnNo, kind: t.kind, staffId: t.staffId, staffName: this.staffName(member), empCode: member?.empCode ?? null, paidOn: t.paidOn, amount: t.amount, mode: t.mode, reference: t.reference, remarks: t.remarks };
  }
}
