import { Injectable } from '@nestjs/common';
import { RuleViolation } from '../../common/errors/app-error.js';
import { todayIso } from '../../common/utils/dates.js';
import { newId } from '../../common/utils/id.js';
import { money } from '../../common/utils/money.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { MessagingService } from '../communication/messaging.service.js';
import { FeeConcession } from '../fees/entities/fee-concession.entity.js';
import { FeeType } from '../fees/entities/fee-type.entity.js';
import { TRANSPORT_STRUCTURE } from '../fees/fee-calculator.js';
import { FeeLedgerService } from '../fees/fee-ledger.service.js';
import { FeesService, classLabel } from '../fees/fees.service.js';
import { Enrolment } from '../students/entities/enrolment.entity.js';
import type { ConcessionInput, DueSlipQuery, Range, ReminderInput } from './accounts.schemas.js';

const inr = (n: number) => `Rs ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The fee desk's paperwork: concessions, due slips, reports and reminders. */
@Injectable()
export class FeeDeskService {
  constructor(
    @InjectScoped(FeeConcession) private readonly concessions: ScopedRepository<FeeConcession>,
    @InjectScoped(Enrolment) private readonly enrolments: ScopedRepository<Enrolment>,
    @InjectScoped(FeeType) private readonly feeTypes: ScopedRepository<FeeType>,
    private readonly ledger: FeeLedgerService,
    private readonly fees: FeesService,
    private readonly messaging: MessagingService,
    private readonly audit: AuditService,
    private readonly tx: TransactionService,
  ) {}

  private q<T>(sql: string, params: unknown[]): Promise<T[]> {
    return this.concessions.repo.manager.query(sql, params);
  }

  private async typeNames() {
    const types = await this.feeTypes.find({ take: 500 });
    return new Map<string, string>([[TRANSPORT_STRUCTURE, 'Transport Fee'], ...types.map((t) => [t.id, t.name] as [string, string])]);
  }

  /** Active students of the session with class, optionally narrowed. */
  private async activeEnrolments(filter: { classIds?: string[]; section?: string; studentIds?: string[] } = {}) {
    const rows = await this.enrolments.find({ relations: { student: true, schoolClass: true }, take: 5000 });
    return rows
      .filter((e) => e.student?.status === 'Active')
      .filter((e) => !filter.classIds?.length || filter.classIds.includes(e.classId))
      .filter((e) => !filter.section || e.section === filter.section)
      .filter((e) => !filter.studentIds?.length || filter.studentIds.includes(e.studentId))
      .sort((a, b) => classLabel(a).localeCompare(classLabel(b), 'en', { numeric: true }) || (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.firstName.localeCompare(b.student.firstName));
  }

  // ---- concessions ----------------------------------------------------------------------------------

  async listConcessions(filter: { studentId?: string; classId?: string }) {
    const [rows, names, enrolled] = await Promise.all([
      this.concessions.find({ where: filter.studentId ? { studentId: filter.studentId } : {}, order: { createdAt: 'DESC' }, take: 2000 }),
      this.typeNames(),
      this.activeEnrolments(),
    ]);
    const byStudent = new Map(enrolled.map((e) => [e.studentId, e]));
    // What each concession saves over the session, from the calculator (months already paid are not lowered).
    const ids = [...new Set(rows.map((r) => r.studentId))].filter((id) => byStudent.has(id));
    const ctx = await this.ledger.context();
    const lines = await this.ledger.linesForMany(
      ids.map((id) => ({ student: byStudent.get(id)!.student, classId: byStudent.get(id)!.classId, feeStartMonth: byStudent.get(id)!.feeStartMonth })),
      ctx.sessionMonths.at(-1)!,
    );
    return rows
      .filter((r) => !filter.classId || byStudent.get(r.studentId)?.classId === filter.classId)
      .map((r) => {
        const e = byStudent.get(r.studentId);
        const saved = money(
          (lines.get(r.studentId) ?? [])
            .filter((l) => l.feeTypeId === r.feeTypeId && l.month && l.month >= r.fromMonth && (!r.untilMonth || l.month <= r.untilMonth))
            .reduce((a, l) => a + (l.concession ?? 0), 0),
        );
        return {
          id: r.id,
          studentId: r.studentId,
          studentName: e ? fullName(e.student.firstName, e.student.middleName, e.student.lastName) : 'Left school',
          admissionNo: e?.student.admissionNo ?? null,
          classLabel: e ? classLabel(e) : null,
          feeTypeId: r.feeTypeId,
          feeType: names.get(r.feeTypeId) ?? 'Fee',
          kind: r.kind,
          value: r.value,
          fromMonth: r.fromMonth,
          untilMonth: r.untilMonth,
          reason: r.reason,
          approvedByName: r.approvedByName,
          note: r.note,
          saving: saved,
          createdAt: r.createdAt.toISOString(),
        };
      });
  }

  async addConcession(input: ConcessionInput) {
    const [ctx, names, enrolled] = await Promise.all([this.ledger.context(), this.typeNames(), this.activeEnrolments({ studentIds: [input.studentId] })]);
    if (!enrolled.length) throw RuleViolation('This student is not active in this session', [{ path: 'studentId', message: 'Not in this session' }]);
    if (!names.has(input.feeTypeId)) throw RuleViolation('Pick a fee type', [{ path: 'feeTypeId', message: 'Unknown fee type' }]);
    const first = ctx.sessionMonths[0]!;
    const last = ctx.sessionMonths.at(-1)!;
    if (input.fromMonth < first || input.fromMonth > last) throw RuleViolation('From must be a month of this session', [{ path: 'fromMonth', message: 'Outside the session' }]);
    if (input.untilMonth && input.untilMonth > last) throw RuleViolation('Until must be a month of this session', [{ path: 'untilMonth', message: 'Outside the session' }]);
    const overlapping = (await this.concessions.find({ where: { studentId: input.studentId, feeTypeId: input.feeTypeId } })).filter(
      (c) => c.fromMonth <= (input.untilMonth ?? '9999-12') && input.fromMonth <= (c.untilMonth ?? '9999-12'),
    );
    if (overlapping.length) throw RuleViolation('This student already has a concession on this fee for some of these months; end or remove it first');
    const id = newId();
    await this.tx.run(async () => {
      await this.concessions.save(this.concessions.create({ id, ...input }));
      await this.audit.record('create', 'FeeConcession', id, input);
    });
    return (await this.listConcessions({ studentId: input.studentId })).find((c) => c.id === id);
  }

  /** Ends a concession: from `untilMonth` on the student pays in full. No month given removes it. */
  async endConcession(id: string, untilMonth: string | null) {
    const c = await this.concessions.get(id);
    await this.tx.run(async () => {
      if (!untilMonth || untilMonth < c.fromMonth) {
        await this.concessions.softRemove(id);
        await this.audit.record('delete', 'FeeConcession', id, { studentId: c.studentId });
      } else {
        c.untilMonth = untilMonth;
        await this.concessions.save(c);
        await this.audit.record('update', 'FeeConcession', id, { untilMonth });
      }
    });
  }

  // ---- due slips ------------------------------------------------------------------------------------

  async dueSlips(query: DueSlipQuery) {
    const ctx = await this.ledger.context();
    const upto = query.upto ?? ctx.uptoMonth;
    const enrolled = await this.activeEnrolments({ classIds: query.classId ? [query.classId] : undefined, section: query.section, studentIds: query.studentIds });
    const lines = await this.ledger.linesForMany(
      enrolled.map((e) => ({ student: e.student, classId: e.classId, feeStartMonth: e.feeStartMonth })),
      upto,
    );
    const credits = await this.q<{ student_id: string; balance: string }>(
      'SELECT student_id, sum(amount) AS balance FROM student_credits WHERE school_id = $1 AND deleted_at IS NULL GROUP BY student_id',
      [RequestContext.schoolId()],
    );
    const credit = new Map(credits.map((c) => [c.student_id, money(Number(c.balance))]));
    const slips = enrolled
      .map((e) => {
        const due = (lines.get(e.studentId) ?? []).filter((l) => l.due > 0);
        const total = money(due.reduce((a, l) => a + l.due, 0));
        const held = Math.max(0, credit.get(e.studentId) ?? 0);
        return {
          studentId: e.studentId,
          name: fullName(e.student.firstName, e.student.middleName, e.student.lastName),
          admissionNo: e.student.admissionNo,
          rollNo: e.rollNo,
          classLabel: classLabel(e),
          fatherName: e.student.fatherName,
          mobile: e.student.mobile,
          lines: due.map((l) => ({
            label: l.label,
            month: l.month,
            monthLabel: l.month ? monthName(l.month) : null,
            amount: l.amount,
            concession: l.concession ?? 0,
            paid: l.paid,
            discount: l.discount,
            fine: l.fine,
            due: l.due,
          })),
          fine: money(due.reduce((a, l) => a + l.fine, 0)),
          total,
          credit: held,
          payable: money(Math.max(0, total - held)),
        };
      })
      .filter((s) => s.total >= query.minDue);
    return { upto, uptoLabel: monthName(upto), issuedOn: todayIso(), count: slips.length, total: money(slips.reduce((a, s) => a + s.total, 0)), slips };
  }

  // ---- reports --------------------------------------------------------------------------------------

  /** Collection for a date range plus where every class stands for the session. */
  async report(range: Range) {
    const schoolId = RequestContext.schoolId();
    const sessionId = RequestContext.sessionId();
    const [collection, enrolled, perClass, perCollector] = await Promise.all([
      this.fees.report(range.from, range.to),
      this.activeEnrolments(),
      this.q<{ class_id: string; total: string; receipts: number }>(
        `SELECT e.class_id, sum(r.total) AS total, count(*)::int AS receipts
           FROM fee_receipts r JOIN enrolments e ON e.student_id = r.student_id AND e.session_id = r.session_id AND e.deleted_at IS NULL
          WHERE r.school_id = $1 AND r.session_id = $2 AND r.deleted_at IS NULL AND r.status = 'Paid' AND r.paid_on BETWEEN $3 AND $4
          GROUP BY e.class_id`,
        [schoolId, sessionId, range.from, range.to],
      ),
      this.q<{ name: string | null; total: string; receipts: number }>(
        `SELECT u.name, sum(r.total) AS total, count(*)::int AS receipts
           FROM fee_receipts r LEFT JOIN users u ON u.id = r.collected_by
          WHERE r.school_id = $1 AND r.session_id = $2 AND r.deleted_at IS NULL AND r.status = 'Paid' AND r.paid_on BETWEEN $3 AND $4
          GROUP BY u.name ORDER BY sum(r.total) DESC`,
        [schoolId, sessionId, range.from, range.to],
      ),
    ]);
    const sums = await this.ledger.summaries(enrolled.map((e) => ({ student: e.student, classId: e.classId, feeStartMonth: e.feeStartMonth })));
    const collected = new Map(perClass.map((r) => [r.class_id, { total: money(Number(r.total)), receipts: r.receipts }]));
    const classes = new Map<string, { classId: string; classLabel: string; students: number; annual: number; paid: number; dues: number; defaulters: number }>();
    for (const e of enrolled) {
      const label = `${e.schoolClass.name}-${e.schoolClass.stream}`;
      const row = classes.get(e.classId) ?? { classId: e.classId, classLabel: label, students: 0, annual: 0, paid: 0, dues: 0, defaulters: 0 };
      const s = sums.get(e.studentId)!;
      row.students++;
      row.annual = money(row.annual + s.annualFee);
      row.paid = money(row.paid + s.paid);
      row.dues = money(row.dues + s.dues);
      if (s.dues > 0) row.defaulters++;
      classes.set(e.classId, row);
    }
    const byClass = [...classes.values()]
      .map((c) => ({ ...c, collected: collected.get(c.classId)?.total ?? 0, receipts: collected.get(c.classId)?.receipts ?? 0 }))
      .sort((a, b) => a.classLabel.localeCompare(b.classLabel, 'en', { numeric: true }));
    const totals = byClass.reduce((t, c) => ({ annual: money(t.annual + c.annual), paid: money(t.paid + c.paid), dues: money(t.dues + c.dues) }), { annual: 0, paid: 0, dues: 0 });
    return {
      ...collection,
      session: totals,
      byClass,
      byCollector: perCollector.map((r) => ({ name: r.name ?? 'Unknown', total: money(Number(r.total)), receipts: r.receipts })),
    };
  }

  /** Every rupee let off in a date range: discounts at the counter, advance discounts and waived fines. */
  async discounts(range: Range) {
    const rows = await this.q<{ id: string; receipt_no: string; paid_on: string; student_id: string; lines: Array<{ label: string; month: string | null; discount: number; autoDiscount?: number; fineWaived?: number }>; summary: { waiverReason?: string | null }; remarks: string | null; collector: string | null }>(
      `SELECT r.id, r.receipt_no, to_char(r.paid_on, 'YYYY-MM-DD') AS paid_on, r.student_id, r.lines, r.summary, r.remarks, u.name AS collector
         FROM fee_receipts r LEFT JOIN users u ON u.id = r.collected_by
        WHERE r.school_id = $1 AND r.session_id = $2 AND r.deleted_at IS NULL AND r.status = 'Paid' AND r.paid_on BETWEEN $3 AND $4
          AND (r.discount > 0 OR r.summary->>'fineWaived' IS NOT NULL AND (r.summary->>'fineWaived')::numeric > 0)
        ORDER BY r.paid_on DESC, r.receipt_no DESC`,
      [RequestContext.schoolId(), RequestContext.sessionId(), range.from, range.to],
    );
    const enrolled = await this.activeEnrolments();
    const who = new Map(enrolled.map((e) => [e.studentId, { name: fullName(e.student.firstName, e.student.middleName, e.student.lastName), classLabel: classLabel(e) }]));
    const items = rows
      .map((r) => {
        const auto = money(r.lines.reduce((a, l) => a + (l.autoDiscount ?? 0), 0));
        const total = money(r.lines.reduce((a, l) => a + l.discount, 0));
        const waived = money(r.lines.reduce((a, l) => a + (l.fineWaived ?? 0), 0));
        return {
          receiptId: r.id,
          receiptNo: r.receipt_no,
          paidOn: r.paid_on,
          studentId: r.student_id,
          studentName: who.get(r.student_id)?.name ?? 'Left school',
          classLabel: who.get(r.student_id)?.classLabel ?? null,
          given: money(total - auto),
          advance: auto,
          fineWaived: waived,
          reason: r.summary?.waiverReason ?? r.remarks ?? null,
          heads: [...new Set(r.lines.filter((l) => l.discount > 0 || (l.fineWaived ?? 0) > 0).map((l) => l.label))].join(', '),
          collectedBy: r.collector ?? 'Unknown',
        };
      })
      .filter((x) => x.given > 0 || x.advance > 0 || x.fineWaived > 0);
    const byPerson = new Map<string, { name: string; given: number; fineWaived: number; receipts: number }>();
    for (const x of items) {
      const p = byPerson.get(x.collectedBy) ?? { name: x.collectedBy, given: 0, fineWaived: 0, receipts: 0 };
      p.given = money(p.given + x.given);
      p.fineWaived = money(p.fineWaived + x.fineWaived);
      p.receipts++;
      byPerson.set(x.collectedBy, p);
    }
    const concessions = await this.listConcessions({});
    return {
      from: range.from,
      to: range.to,
      totals: {
        given: money(items.reduce((a, x) => a + x.given, 0)),
        advance: money(items.reduce((a, x) => a + x.advance, 0)),
        fineWaived: money(items.reduce((a, x) => a + x.fineWaived, 0)),
        concessions: money(concessions.reduce((a, c) => a + c.saving, 0)),
        concessionStudents: new Set(concessions.map((c) => c.studentId)).size,
      },
      byPerson: [...byPerson.values()].sort((a, b) => b.given - a.given),
      items,
    };
  }

  // ---- reminders ------------------------------------------------------------------------------------

  /** Who owes, with the {due} and {months} each reminder would carry. */
  private async reminderTargets(input: Pick<ReminderInput, 'classIds' | 'minDue' | 'studentIds'>) {
    const ctx = await this.ledger.context();
    const enrolled = await this.activeEnrolments({ classIds: input.classIds, studentIds: input.studentIds });
    const lines = await this.ledger.linesForMany(
      enrolled.map((e) => ({ student: e.student, classId: e.classId, feeStartMonth: e.feeStartMonth })),
      ctx.uptoMonth,
    );
    const extra = new Map<string, Record<string, string>>();
    for (const e of enrolled) {
      const due = (lines.get(e.studentId) ?? []).filter((l) => l.due > 0);
      const total = money(due.reduce((a, l) => a + l.due, 0));
      if (total < input.minDue) continue;
      const months = [...new Set(due.map((l) => l.month).filter((m): m is string => !!m))].sort();
      extra.set(e.studentId, {
        due: inr(total),
        months: months.length ? (months.length === 1 ? monthName(months[0]!) : `${monthName(months[0]!)} to ${monthName(months.at(-1)!)}`) : 'this session',
      });
    }
    return extra;
  }

  async reminderPreview(input: ReminderInput) {
    const extra = await this.reminderTargets(input);
    if (!extra.size) return { audienceLabel: 'Nobody owes fees in this selection', total: 0, students: 0, sample: [], sms: null, provider: null, tooMany: false };
    const preview = await this.messaging.preview({ channel: input.channel, audience: { type: 'selected', studentIds: [...extra.keys()] }, body: input.body }, extra);
    return { ...preview, students: extra.size, audienceLabel: `${extra.size} students with dues` };
  }

  async sendReminder(input: ReminderInput) {
    const extra = await this.reminderTargets(input);
    if (!extra.size) throw RuleViolation('Nobody owes fees in this selection');
    return this.messaging.send({ channel: input.channel, audience: { type: 'selected', studentIds: [...extra.keys()] }, body: input.body }, extra, `Fee reminder: ${extra.size} students with dues`);
  }

}
