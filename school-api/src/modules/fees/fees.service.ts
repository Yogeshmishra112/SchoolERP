import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppError, Conflict, RuleViolation } from '../../common/errors/app-error.js';
import { paginate } from '../../common/http/pagination.js';
import { monthsBetween, todayIso } from '../../common/utils/dates.js';
import { newId } from '../../common/utils/id.js';
import { money, percentOf } from '../../common/utils/money.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { Enrolment } from '../students/entities/enrolment.entity.js';
import { Student } from '../students/entities/student.entity.js';
import { FeeReceipt, type ReceiptLine, type ReceiptStatus, type ReceiptSummary } from './entities/fee-receipt.entity.js';
import { StudentCharge } from './entities/student-charge.entity.js';
import { StudentCredit } from './entities/student-credit.entity.js';
import { ADVANCE_DISCOUNT_OFF, School, type AdvanceDiscountRule } from '../platform/entities/school.entity.js';
import { FeeStructure } from './entities/fee-structure.entity.js';
import { FeeType } from './entities/fee-type.entity.js';
import { TRANSPORT_STRUCTURE, advanceDiscounts, applyReceipt, duesPicture, fineCollected, settleKey, type Applied } from './fee-calculator.js';
import { FeeLedgerService } from './fee-ledger.service.js';
import type { BounceInput, CollectInput, FeeStructureInput, ReceiptListQuery, RefundInput } from './fees.schemas.js';

interface ReceiptStudent {
  name: string;
  admissionNo: string;
  classLabel?: string;
}

export const classLabel = (e: Pick<Enrolment, 'section'> & { schoolClass: Pick<SchoolClass, 'name' | 'stream'> }) =>
  `${e.schoolClass.name}-${e.schoolClass.stream} ${e.section}`;

/** "2026-04" → "Apr 2026", for messages. */
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export const toStructure = (s: FeeStructure) => ({
  id: s.id,
  name: s.name,
  feeTypeId: s.feeTypeId,
  classIds: s.classIds,
  optional: s.optional,
  generalAmount: s.generalAmount,
  taxPercent: s.taxPercent,
  finalAmount: s.finalAmount,
  relaxations: s.relaxations,
  months: s.months,
  fine: s.fine,
  active: s.active,
});

export const toReceipt = (r: FeeReceipt, student?: ReceiptStudent) => ({
  id: r.id,
  receiptNo: r.receiptNo,
  studentId: r.studentId,
  studentName: student?.name,
  admissionNo: student?.admissionNo,
  classLabel: student?.classLabel,
  paidOn: r.paidOn,
  mode: r.mode,
  reference: r.reference,
  lines: r.lines,
  gross: r.gross,
  discount: r.discount,
  fine: r.fine,
  total: r.total,
  status: r.status,
  creditUsed: r.creditUsed,
  creditAdded: r.creditAdded,
  summary: r.summary ?? {},
  remarks: r.remarks,
  createdAt: r.createdAt.toISOString(),
});

const sum = <T>(rows: T[], pick: (row: T) => number) => money(rows.reduce((a, r) => a + pick(r), 0));

@Injectable()
export class FeesService {
  constructor(
    @InjectScoped(FeeStructure) private readonly structures: ScopedRepository<FeeStructure>,
    @InjectScoped(FeeReceipt) private readonly receipts: ScopedRepository<FeeReceipt>,
    @InjectScoped(FeeType) private readonly types: ScopedRepository<FeeType>,
    @InjectScoped(Student) private readonly students: ScopedRepository<Student>,
    @InjectScoped(Enrolment) private readonly enrolments: ScopedRepository<Enrolment>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    @InjectScoped(StudentCredit) private readonly credits: ScopedRepository<StudentCredit>,
    @InjectScoped(StudentCharge) private readonly charges: ScopedRepository<StudentCharge>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    @InjectRepository(School) private readonly schools: Repository<School>,
    private readonly ledger: FeeLedgerService,
    private readonly tx: TransactionService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
  ) {}

  /** The school's advance-payment discount (off unless set in Settings › Fee Rules). */
  async advanceRule(): Promise<AdvanceDiscountRule> {
    const school = await this.schools.findOneByOrFail({ id: RequestContext.schoolId() });
    return { ...ADVANCE_DISCOUNT_OFF, ...(school.advanceDiscount ?? {}) };
  }

  private currentSession() {
    return this.sessions.findOneByOrFail({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
  }

  // ---- structures ---------------------------------------------------------------------------

  /** Every structure of the session, with where money was already collected against it (months and classes). */
  async listStructures() {
    const [rows, collected] = await Promise.all([this.structures.find({ order: { name: 'ASC' } }), this.collectedOn()]);
    return rows.map((r) => ({ ...toStructure(r), collectedMonths: [...(collected.get(r.id)?.months ?? [])].sort(), collectedClassIds: [...(collected.get(r.id)?.classes ?? [])] }));
  }

  /** structureId → months and classes with a paid receipt line this session. */
  private async collectedOn(manager?: { query: (sql: string, params: unknown[]) => Promise<unknown> }) {
    const sql = `SELECT DISTINCT l->>'structureId' AS sid, l->>'month' AS month, e.class_id AS class_id
      FROM fee_receipts r
      CROSS JOIN LATERAL jsonb_array_elements(r.lines) l
      LEFT JOIN enrolments e ON e.student_id = r.student_id AND e.session_id = r.session_id AND e.deleted_at IS NULL
      WHERE r.school_id = $1 AND r.session_id = $2 AND r.status = 'Paid' AND r.deleted_at IS NULL`;
    const params = [RequestContext.schoolId(), RequestContext.sessionId()];
    const rows = (await (manager ? manager.query(sql, params) : this.schools.query(sql, params))) as Array<{ sid: string; month: string | null; class_id: string | null }>;
    const out = new Map<string, { months: Set<string>; classes: Set<string> }>();
    for (const r of rows) {
      const e = out.get(r.sid) ?? { months: new Set<string>(), classes: new Set<string>() };
      if (r.month) e.months.add(r.month);
      if (r.class_id) e.classes.add(r.class_id);
      out.set(r.sid, e);
    }
    return out;
  }

  /** Months default from the fee type's frequency across the session. Final = general + tax. */
  private async shape(input: FeeStructureInput) {
    const type = await this.types.get(input.feeTypeId);
    const ids = [...new Set(input.classIds)];
    const found = await this.classes.count(ids.map((id) => ({ id })));
    if (found !== ids.length) throw RuleViolation('One of the classes does not exist');
    const session = await this.currentSession();
    const all = monthsBetween(session.startDate, session.endDate);
    const months = [
      ...new Set(input.months ?? (type.frequency === 'Monthly' ? all : type.frequency === 'Quarterly' ? all.filter((_, i) => i % 3 === 0) : [all[0]!])),
    ].sort();
    if (!months.length) throw RuleViolation('Pick at least one month');
    const outside = months.find((m) => !all.includes(m));
    if (outside) throw RuleViolation(`${outside} is outside the session`);
    const finalAmount = money(input.generalAmount + percentOf(input.generalAmount, input.taxPercent));
    return { ...input, classIds: ids, months, finalAmount };
  }

  /** A class must not be charged the same fee type twice in one month (two active structures overlapping). */
  private async checkOverlap(shaped: { feeTypeId: string; classIds: string[]; months: string[]; active: boolean }, selfId?: string) {
    if (!shaped.active) return;
    const others = (await this.structures.find({ where: { feeTypeId: shaped.feeTypeId, active: true } })).filter((o) => o.id !== selfId);
    for (const o of others) {
      const cls = o.classIds.find((c) => shaped.classIds.includes(c));
      const mon = o.months.find((m) => shaped.months.includes(m));
      if (cls && mon) {
        const c = await this.classes.findOne({ id: cls });
        throw Conflict(`${c ? `${c.name}-${c.stream}` : 'A class'} already has "${o.name}" for ${monthName(mon)}. Edit that one instead, or pick other months.`);
      }
    }
  }

  async createStructure(input: FeeStructureInput) {
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`fee-structures:${RequestContext.sessionId()}`]);
      const shaped = await this.shape(input);
      await this.checkOverlap(shaped);
      const row = await this.structures.save(this.structures.create(shaped));
      await this.audit.record('create', 'FeeStructure', row.id, { name: input.name, amount: input.generalAmount, months: shaped.months.length, classes: shaped.classIds.length });
      return toStructure(row);
    });
  }

  async updateStructure(id: string, input: FeeStructureInput) {
    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`fee-structures:${RequestContext.sessionId()}`]);
      const row = await this.structures.get(id);
      const shaped = await this.shape(input);
      await this.checkOverlap(shaped, id);
      // Money already collected for a month or a class must stay on the ledger.
      const done = (await this.collectedOn(m)).get(id);
      if (done) {
        const month = [...done.months].find((x) => !shaped.months.includes(x));
        if (month) throw RuleViolation(`Fees were already collected for ${monthName(month)}. Keep that month, or cancel those receipts first.`);
        const cls = [...done.classes].find((x) => !shaped.classIds.includes(x));
        if (cls) {
          const c = await this.classes.findOne({ id: cls });
          throw RuleViolation(`Fees were already collected from ${c ? `${c.name}-${c.stream}` : 'a class'} for this fee. Keep that class, or mark the fee inactive.`);
        }
      }
      const before = { amount: row.generalAmount, months: row.months.length, classes: row.classIds.length };
      Object.assign(row, shaped);
      await this.audit.record('update', 'FeeStructure', id, { name: input.name, before, amount: input.generalAmount, months: shaped.months.length, classes: shaped.classIds.length });
      return toStructure(await this.structures.save(row));
    });
  }

  async removeStructure(id: string) {
    if ((await this.collectedOn()).has(id)) throw RuleViolation('Fees were already collected against this structure. Mark it inactive instead.');
    await this.structures.get(id);
    await this.structures.softRemove(id);
    await this.audit.record('delete', 'FeeStructure', id);
  }

  // ---- dues and collection ------------------------------------------------------------------

  private async enrolmentOf(studentId: string) {
    const student = await this.students.get(studentId);
    const enrolment = await this.enrolments.findOne({ studentId }, { schoolClass: true });
    if (!enrolment) throw RuleViolation('The student is not enrolled in this session');
    return { student, enrolment };
  }

  async dues(studentId: string, upto?: string) {
    const { student, enrolment } = await this.enrolmentOf(studentId);
    const [lines, ctx, credit, advanceDiscount] = await Promise.all([
      this.ledger.linesFor(student, enrolment, upto),
      this.ledger.context(),
      this.ledger.creditBalance(student.id),
      this.advanceRule(),
    ]);
    const picture = duesPicture(lines, ctx.uptoMonth);
    return {
      student: {
        id: student.id,
        name: fullName(student.firstName, student.middleName, student.lastName),
        admissionNo: student.admissionNo,
        classLabel: classLabel(enrolment),
        fatherName: student.fatherName,
        mobile: student.mobile,
        relaxation: student.relaxation,
      },
      lines,
      totals: {
        amount: sum(lines, (l) => l.amount),
        paid: sum(lines, (l) => l.paid),
        discount: sum(lines, (l) => l.discount),
        fine: sum(lines, (l) => l.fine),
        due: sum(lines, (l) => l.due),
      },
      /** Dues up to this month: what the parent owes today. Later months are "pay in advance". */
      today: ctx.today,
      thisMonth: ctx.uptoMonth,
      dueTillToday: picture.dueTill,
      paidTill: picture.paidTill,
      sessionMonths: ctx.sessionMonths,
      credit,
      advanceDiscount,
      /** Fees charged more than once a session: only these get the advance-payment discount. */
      recurringStructureIds: [TRANSPORT_STRUCTURE, ...ctx.structures.filter((st) => st.months.length > 1).map((st) => st.id)],
    };
  }

  /**
   * Collects fees. The server recomputes every line's due (the client's numbers are not
   * trusted), serialises on the student so two counters cannot double-collect, and numbers
   * the receipt from an atomic per-session sequence.
   */
  async collect(input: CollectInput) {
    const actor = RequestContext.actor();
    const canDiscount = actor.permissions.has('fees.discount');
    if (input.lines.some((l) => l.discount > 0) && !canDiscount) {
      throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You cannot give discounts');
    }
    if (input.lines.some((l) => l.waiveFine)) {
      if (!canDiscount) throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You cannot waive fines');
      if (!input.waiverReason) throw RuleViolation('Say why the fine is waived', [{ path: 'waiverReason', message: 'Reason needed' }]);
    }

    return this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [input.studentId]);
      const { student, enrolment } = await this.enrolmentOf(input.studentId);
      // Advance payment is allowed: every month of the session is collectable.
      const [lines, ctx, rule, creditBefore] = await Promise.all([
        this.ledger.linesFor(student, enrolment, '9999-12'),
        this.ledger.context(),
        this.advanceRule(),
        this.ledger.creditBalance(input.studentId, m),
      ]);
      const byKey = new Map(lines.map((l) => [settleKey(l.structureId, l.month), l]));

      const wanted = new Map<string, Applied>();
      for (const want of input.lines) {
        const key = settleKey(want.structureId, want.month);
        if (wanted.has(key)) throw RuleViolation('The same fee and month appear twice');
        const line = byKey.get(key);
        if (!line) throw RuleViolation('One of the fees is not charged to this student');
        wanted.set(key, { paid: want.paid, discount: want.discount, fineWaived: want.waiveFine ? line.fine : 0 });
      }
      // The school's advance-payment discount is worked out here, never taken from the browser.
      const recurring = new Set([TRANSPORT_STRUCTURE, ...ctx.structures.filter((st) => st.months.length > 1).map((st) => st.id)]);
      const auto = advanceDiscounts(rule, lines, wanted, input.paidOn, recurring);

      const receiptLines: ReceiptLine[] = [];
      const applied = new Map<string, Applied>();
      for (const [key, want] of wanted) {
        const line = byKey.get(key)!;
        const autoDiscount = auto.get(key) ?? 0;
        const discount = money(want.discount + autoDiscount);
        if (want.paid + discount + want.fineWaived <= 0) continue;
        const label = `${line.label}${line.month ? ` (${line.month})` : ''}`;
        if (money(want.paid + discount) > money(line.due - want.fineWaived)) throw RuleViolation(`${label}: only ₹${money(line.due - want.fineWaived)} is due`);
        if (discount > money(line.due - line.fine)) throw RuleViolation(`${label}: the discount is more than the fee`);
        const a = { paid: want.paid, discount, fineWaived: want.fineWaived };
        applied.set(key, a);
        receiptLines.push({
          structureId: line.structureId,
          feeTypeId: line.feeTypeId,
          label: line.label,
          month: line.month,
          amount: line.amount,
          discount,
          ...(autoDiscount ? { autoDiscount } : {}),
          ...(want.fineWaived ? { fineWaived: want.fineWaived } : {}),
          fine: fineCollected(line, a),
          paid: want.paid,
        });
      }

      // Money: what the lines settle = cash received + credit spent − credit kept for later.
      const allocated = sum(receiptLines, (l) => l.paid);
      const fromCredit = (cash: number) => (input.useCredit ? money(Math.min(creditBefore, Math.max(0, allocated - cash))) : 0);
      const received = input.received ?? money(allocated - (input.useCredit ? Math.min(creditBefore, allocated) : 0));
      const creditUsed = fromCredit(received);
      const creditAdded = money(received + creditUsed - allocated);
      if (creditAdded < 0) {
        throw RuleViolation(`₹${-creditAdded} short: the months picked come to ₹${allocated}${creditUsed ? ` (₹${creditUsed} from advance credit)` : ''} but ₹${received} was received`, [
          { path: 'received', message: 'Less than the months picked' },
        ]);
      }
      if (!receiptLines.length && received <= 0) throw RuleViolation('Nothing to collect');

      const before = duesPicture(lines, ctx.uptoMonth);
      const after = duesPicture(applyReceipt(lines, applied), ctx.uptoMonth);
      const summary: ReceiptSummary = {
        received,
        dueBefore: before.dueTill,
        dueAfter: after.dueTill,
        creditBefore,
        creditUsed,
        creditAdded,
        creditAfter: money(creditBefore - creditUsed + creditAdded),
        paidTill: after.paidTill,
        nextDueMonth: after.nextDueMonth,
        nextDueAmount: after.nextDueAmount,
        autoDiscount: sum(receiptLines, (l) => l.autoDiscount ?? 0),
        fineWaived: sum(receiptLines, (l) => l.fineWaived ?? 0),
        waiverReason: receiptLines.some((l) => l.fineWaived) ? input.waiverReason : null,
      };

      const session = await this.currentSession();
      const short = `${session.name.slice(2, 4)}${session.name.slice(7, 9)}`;
      const receiptNo = await this.sequences.format(RequestContext.schoolId(), `receipt:${session.name}`, `R/${short}/`, 5);
      const receipt = await this.receipts.save(
        this.receipts.create({
          id: newId(),
          receiptNo,
          studentId: student.id,
          paidOn: input.paidOn,
          mode: input.mode,
          reference: input.reference,
          lines: receiptLines,
          gross: sum(receiptLines, (l) => l.paid - l.fine + l.discount),
          discount: sum(receiptLines, (l) => l.discount),
          fine: sum(receiptLines, (l) => l.fine),
          total: received,
          creditUsed,
          creditAdded,
          summary,
          status: 'Paid',
          remarks: input.remarks,
          collectedBy: actor.userId,
        }),
      );
      const entry = (kind: StudentCredit['kind'], amount: number, note: string) =>
        this.credits.repo.insert({
          id: newId(),
          schoolId: RequestContext.schoolId(),
          studentId: student.id,
          sessionId: RequestContext.sessionId(),
          kind,
          amount,
          receiptId: receipt.id,
          onDate: input.paidOn,
          mode: input.mode,
          note,
          createdBy: actor.userId,
        });
      if (creditUsed > 0) await entry('used', -creditUsed, `Used on receipt ${receiptNo}`);
      if (creditAdded > 0) await entry('advance', creditAdded, `Kept as advance from receipt ${receiptNo}`);
      await this.audit.record('fees.collected', 'FeeReceipt', receipt.id, {
        receiptNo,
        total: receipt.total,
        studentId: student.id,
        creditUsed,
        creditAdded,
        ...(summary.fineWaived ? { fineWaived: summary.fineWaived, waiverReason: summary.waiverReason } : {}),
      });
      return toReceipt(receipt, {
        name: fullName(student.firstName, student.middleName, student.lastName),
        admissionNo: student.admissionNo,
        classLabel: classLabel(enrolment),
      });
    });
  }

  /** Cancelling keeps the receipt (and its number) and only flips its status, for the audit trail. */
  cancel(id: string, reason: string) {
    return this.reverse(id, 'Cancelled', reason, 0);
  }

  /** A cheque that bounced: like a cancel, plus an optional bounce charge the student now owes. */
  async bounce(id: string, input: BounceInput) {
    const receipt = await this.receipts.get(id);
    if (receipt.mode !== 'Cheque') throw RuleViolation('Only a cheque payment can bounce. Cancel other receipts instead.');
    return this.reverse(id, 'Bounced', input.reason, input.charge);
  }

  /**
   * Takes a receipt back: its lines stop counting, credit it used is returned and credit it added is
   * removed. Refused when that credit was already spent by a later receipt (cancel that one first).
   */
  private reverse(id: string, status: Exclude<ReceiptStatus, 'Paid'>, reason: string, charge: number) {
    return this.tx.run(async (m) => {
      const receipt = await this.receipts.get(id);
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [receipt.studentId]);
      if (receipt.status !== 'Paid') throw RuleViolation(`Already ${receipt.status.toLowerCase()}`);
      const back = money(receipt.creditUsed - receipt.creditAdded);
      if (back !== 0) {
        const balance = await this.ledger.creditBalance(receipt.studentId, m);
        if (money(balance + back) < 0) {
          throw RuleViolation(`The ₹${receipt.creditAdded} advance from this receipt was already used on a later receipt. Cancel that receipt first.`);
        }
        await this.credits.repo.insert({
          id: newId(),
          schoolId: RequestContext.schoolId(),
          studentId: receipt.studentId,
          sessionId: RequestContext.sessionId(),
          kind: 'reversal',
          amount: back,
          receiptId: receipt.id,
          onDate: todayIso(),
          mode: null,
          note: `${status} receipt ${receipt.receiptNo}`,
          createdBy: RequestContext.actor().userId,
        });
      }
      receipt.status = status;
      receipt.remarks = [receipt.remarks, `${status}: ${reason}`].filter(Boolean).join(' · ');
      await this.receipts.save(receipt);
      if (charge > 0) {
        await this.charges.save(
          this.charges.create({
            id: newId(),
            schoolId: RequestContext.schoolId(),
            sessionId: RequestContext.sessionId(),
            studentId: receipt.studentId,
            label: 'Cheque bounce charge',
            amount: charge,
            reason: `Receipt ${receipt.receiptNo}: ${reason}`,
            receiptId: receipt.id,
            createdBy: RequestContext.actor().userId,
          }),
        );
      }
      await this.audit.record(status === 'Bounced' ? 'fees.receipt_bounced' : 'fees.receipt_cancelled', 'FeeReceipt', id, { reason, ...(charge ? { charge } : {}), ...(back ? { credit: back } : {}) });
      return toReceipt(receipt);
    });
  }

  /** A student's advance credit: balance and every entry, newest first. */
  async credit(studentId: string) {
    await this.students.get(studentId);
    const [balance, entries] = await Promise.all([
      this.ledger.creditBalance(studentId),
      this.credits.qb('c').andWhere('c.studentId = :sid', { sid: studentId }).orderBy('c.createdAt', 'DESC').limit(100).getMany(),
    ]);
    const receiptIds = [...new Set(entries.map((e) => e.receiptId).filter((x): x is string => !!x))];
    const numbers = receiptIds.length
      ? new Map((await this.receipts.repo.createQueryBuilder('r').select(['r.id', 'r.receiptNo']).where('r.id IN (:...ids)', { ids: receiptIds }).getMany()).map((r) => [r.id, r.receiptNo]))
      : new Map<string, string>();
    return {
      balance,
      entries: entries.map((e) => ({ id: e.id, kind: e.kind, amount: e.amount, onDate: e.onDate, mode: e.mode, note: e.note, receiptId: e.receiptId, receiptNo: e.receiptId ? numbers.get(e.receiptId) ?? null : null })),
    };
  }

  /** Pays back advance credit (a student leaves, or paid twice). Never more than the balance. */
  async refund(studentId: string, input: RefundInput) {
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [studentId]);
      await this.students.get(studentId);
      const balance = await this.ledger.creditBalance(studentId, m);
      if (input.amount > balance) throw RuleViolation(`Only ₹${balance} advance credit is left`, [{ path: 'amount', message: `Up to ₹${balance}` }]);
      const id = newId();
      await this.credits.repo.insert({
        id,
        schoolId: RequestContext.schoolId(),
        studentId,
        sessionId: RequestContext.sessionId(),
        kind: 'refund',
        amount: -input.amount,
        receiptId: null,
        onDate: input.onDate,
        mode: input.mode,
        note: input.reason,
        createdBy: RequestContext.actor().userId,
      });
      await this.audit.record('fees.credit_refunded', 'Student', studentId, { amount: input.amount, mode: input.mode, reason: input.reason });
    });
    // Read after commit, so the balance includes the refund.
    return this.credit(studentId);
  }

  private async studentNames(ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return new Map<string, ReceiptStudent>();
    const enrolments = await this.enrolments.find({ where: unique.map((studentId) => ({ studentId })), relations: { student: true, schoolClass: true } });
    const out = new Map<string, ReceiptStudent>(
      enrolments.map((e) => [
        e.studentId,
        { name: fullName(e.student.firstName, e.student.middleName, e.student.lastName), admissionNo: e.student.admissionNo, classLabel: classLabel(e) },
      ]),
    );
    const missing = unique.filter((id) => !out.has(id));
    if (missing.length) {
      for (const s of await this.students.find({ where: missing.map((id) => ({ id })) })) {
        out.set(s.id, { name: fullName(s.firstName, s.middleName, s.lastName), admissionNo: s.admissionNo });
      }
    }
    return out;
  }

  async listReceipts(query: ReceiptListQuery) {
    const qb = this.receipts.qb('r');
    if (query.from) qb.andWhere('r.paidOn >= :from', { from: query.from });
    if (query.to) qb.andWhere('r.paidOn <= :to', { to: query.to });
    if (query.studentId) qb.andWhere('r.studentId = :sid', { sid: query.studentId });
    if (query.mode) qb.andWhere('r.mode = :mode', { mode: query.mode });
    if (query.q) {
      qb.andWhere(
        `(r.receiptNo ILIKE :rq OR r.studentId IN (SELECT s.id FROM students s WHERE s.school_id = r.school_id AND (s.first_name ILIKE :rq OR s.last_name ILIKE :rq OR s.admission_no ILIKE :rq)))`,
        { rq: `%${query.q.replace(/[%_\\]/g, '\\$&')}%` },
      );
    }
    const page = await paginate(qb, { ...query, q: undefined }, { sortable: { date: 'r.paidOn', total: 'r.total' }, defaultSort: 'r.createdAt' }, (r) => r);
    const names = await this.studentNames(page.items.map((r) => r.studentId));
    return { ...page, items: page.items.map((r) => toReceipt(r, names.get(r.studentId))) };
  }

  async getReceipt(id: string) {
    const r = await this.receipts.get(id);
    return toReceipt(r, (await this.studentNames([r.studentId])).get(r.studentId));
  }

  /** Collection report: totals by day, by mode and by fee head. */
  async report(from: string, to: string) {
    if (from > to) throw RuleViolation('From must be before To');
    const rows = await this.receipts.qb('r').andWhere("r.status = 'Paid'").andWhere('r.paidOn BETWEEN :from AND :to', { from, to }).getMany();
    const add = (map: Map<string, number>, key: string, value: number) => map.set(key, money((map.get(key) ?? 0) + value));
    const byDay = new Map<string, number>();
    const byMode = new Map<string, number>();
    const byHead = new Map<string, number>();
    for (const r of rows) {
      add(byDay, r.paidOn, r.total);
      add(byMode, r.mode, r.total);
      for (const l of r.lines) add(byHead, l.label, money(l.paid));
    }
    const entries = (map: Map<string, number>) => [...map.entries()].map(([key, amount]) => ({ key, amount }));
    return {
      from,
      to,
      receipts: rows.length,
      total: sum(rows, (r) => r.total),
      discount: sum(rows, (r) => r.discount),
      fine: sum(rows, (r) => r.fine),
      byDay: entries(byDay).sort((a, b) => a.key.localeCompare(b.key)),
      byMode: entries(byMode),
      byHead: entries(byHead).sort((a, b) => b.amount - a.amount),
    };
  }

  /** Where the session's fees stand across active students: billed, paid, due now, and who has paid how much. */
  async position() {
    const enrolments = await this.enrolments.find({ relations: { student: true }, take: 5000 });
    const active = enrolments.filter((e) => e.student?.status === 'Active');
    const sums = await this.ledger.summaries(active.map((e) => ({ student: e.student, classId: e.classId, feeStartMonth: e.feeStartMonth })));
    let annual = 0;
    let paid = 0;
    let dues = 0;
    const students = { paid: 0, partial: 0, unpaid: 0 };
    for (const s of sums.values()) {
      annual += s.annualFee;
      paid += s.paid;
      dues += s.dues;
      if (s.dues <= 0) students.paid++;
      else if (s.paid > 0) students.partial++;
      else students.unpaid++;
    }
    return { annual: money(annual), paid: money(paid), dues: money(dues), students };
  }

  /** Students with dues, biggest first (the defaulter list). */
  async defaulters(limit = 50) {
    const enrolments = await this.enrolments.find({ relations: { student: true, schoolClass: true }, take: 5000 });
    const active = enrolments.filter((e) => e.student?.status === 'Active');
    const sums = await this.ledger.summaries(active.map((e) => ({ student: e.student, classId: e.classId, feeStartMonth: e.feeStartMonth })));
    return active
      .map((e) => ({
        studentId: e.studentId,
        name: fullName(e.student.firstName, e.student.middleName, e.student.lastName),
        admissionNo: e.student.admissionNo,
        classLabel: classLabel(e),
        mobile: e.student.mobile,
        fatherName: e.student.fatherName,
        ...sums.get(e.studentId)!,
      }))
      .filter((r) => r.dues > 0)
      .sort((a, b) => b.dues - a.dues)
      .slice(0, limit);
  }
}
