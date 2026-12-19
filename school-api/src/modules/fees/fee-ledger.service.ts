import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { monthsBetween, todayIso } from '../../common/utils/dates.js';
import { money } from '../../common/utils/money.js';
import { RequestContext } from '../../core/context/request-context.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import type { Student } from '../students/entities/student.entity.js';
import { FeeConcession } from './entities/fee-concession.entity.js';
import { FeeReceipt } from './entities/fee-receipt.entity.js';
import { FeeStructure } from './entities/fee-structure.entity.js';
import { StudentCharge } from './entities/student-charge.entity.js';
import { StudentCredit } from './entities/student-credit.entity.js';
import { annualTotal, chargesFor, settleKey, type ChargeLine, type Concession, type ExtraCharge, type Settled, type StudentFeeProfile } from './fee-calculator.js';
import { periodsOf } from './transport-periods.js';

export interface StudentFeeSummary {
  annualFee: number;
  paid: number;
  dues: number;
}

type FeeStudent = Pick<Student, 'id' | 'relaxation' | 'transport' | 'extra'>;
/** The session-specific part of the fee profile: class and the first billed month. */
export interface FeePlacement {
  classId: string;
  feeStartMonth?: string | null;
}

/**
 * Loads what the pure calculator needs (structures, settled amounts) for the current session.
 * Batch methods take many students at once, so a list page costs a fixed number of queries.
 */
@Injectable()
export class FeeLedgerService {
  constructor(
    @InjectRepository(FeeStructure) private readonly structures: Repository<FeeStructure>,
    @InjectRepository(FeeReceipt) private readonly receipts: Repository<FeeReceipt>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    @InjectRepository(StudentCharge) private readonly charges: Repository<StudentCharge>,
    @InjectRepository(StudentCredit) private readonly credits: Repository<StudentCredit>,
    @InjectRepository(FeeConcession) private readonly concessionRepo: Repository<FeeConcession>,
  ) {}

  /** Standing scholarships/concessions of this session, per student. */
  async concessions(studentIds: string[]): Promise<Map<string, Concession[]>> {
    const out = new Map<string, Concession[]>();
    if (!studentIds.length) return out;
    const rows = await this.concessionRepo
      .createQueryBuilder('c')
      .where('c.schoolId = :sch AND c.sessionId = :ses AND c.studentId IN (:...ids)', { sch: RequestContext.schoolId(), ses: RequestContext.sessionId(), ids: studentIds })
      .getMany();
    for (const c of rows) out.set(c.studentId, [...(out.get(c.studentId) ?? []), { feeTypeId: c.feeTypeId, kind: c.kind, value: c.value, fromMonth: c.fromMonth, untilMonth: c.untilMonth }]);
    return out;
  }

  /** Advance credit a student holds (all sessions). Read inside the collecting transaction when given a manager. */
  async creditBalance(studentId: string, manager?: { query: (sql: string, params: unknown[]) => Promise<Array<{ balance: string }>> }): Promise<number> {
    const sql = 'SELECT coalesce(sum(amount), 0) AS balance FROM student_credits WHERE school_id = $1 AND student_id = $2 AND deleted_at IS NULL';
    const params = [RequestContext.schoolId(), studentId];
    const rows = manager ? await manager.query(sql, params) : await this.credits.query(sql, params);
    return money(Number(rows[0]?.balance ?? 0));
  }

  /** One-off charges (cheque bounce…) of this session, per student. */
  async extraCharges(studentIds: string[]): Promise<Map<string, ExtraCharge[]>> {
    const out = new Map<string, ExtraCharge[]>();
    if (!studentIds.length) return out;
    const rows = await this.charges
      .createQueryBuilder('c')
      .where('c.schoolId = :sch AND c.sessionId = :ses AND c.studentId IN (:...ids)', { sch: RequestContext.schoolId(), ses: RequestContext.sessionId(), ids: studentIds })
      .getMany();
    for (const c of rows) out.set(c.studentId, [...(out.get(c.studentId) ?? []), { id: c.id, label: c.label, amount: c.amount }]);
    return out;
  }

  async context() {
    const schoolId = RequestContext.schoolId();
    const sessionId = RequestContext.sessionId();
    const [session, structures] = await Promise.all([
      this.sessions.findOneByOrFail({ id: sessionId, schoolId }),
      this.structures.find({ where: { schoolId, sessionId, active: true } }),
    ]);
    const sessionMonths = monthsBetween(session.startDate, session.endDate);
    const today = todayIso();
    const last = sessionMonths.at(-1)!;
    // Within the session, dues run to this month; for a past session, to its last month.
    const thisMonth = today.slice(0, 7);
    const uptoMonth = thisMonth > last ? last : thisMonth;
    return { schoolId, sessionId, session, structures, sessionMonths, today, uptoMonth };
  }

  /** Settled base/discount/fine per student per `structure|month`, from receipts not cancelled. */
  async settled(studentIds: string[]): Promise<Map<string, Settled>> {
    const out = new Map<string, Settled>(studentIds.map((id) => [id, new Map()]));
    if (!studentIds.length) return out;
    const rows = await this.receipts
      .createQueryBuilder('r')
      .select(['r.id', 'r.studentId', 'r.lines'])
      .where('r.schoolId = :sch AND r.sessionId = :ses', { sch: RequestContext.schoolId(), ses: RequestContext.sessionId() })
      .andWhere("r.status = 'Paid'")
      .andWhere('r.studentId IN (:...ids)', { ids: studentIds })
      .getMany();
    for (const r of rows) {
      const map = out.get(r.studentId)!;
      for (const l of r.lines) {
        const key = settleKey(l.structureId, l.month);
        const s = map.get(key) ?? { paid: 0, discount: 0, fine: 0 };
        s.paid = money(s.paid + l.paid - l.fine);
        s.discount = money(s.discount + l.discount);
        // A waived fine counts as settled: it is not charged again.
        s.fine = money(s.fine + l.fine + (l.fineWaived ?? 0));
        map.set(key, s);
      }
    }
    return out;
  }

  static profile(student: FeeStudent, placement: FeePlacement): StudentFeeProfile {
    return {
      classId: placement.classId,
      feeStartMonth: placement.feeStartMonth ?? null,
      relaxation: student.relaxation,
      transportPeriods: periodsOf(student.transport, student.extra),
      optionalStructureIds: (student.extra?.optionalFees as string[] | undefined) ?? [],
    };
  }

  /** Line-by-line dues for one student. */
  async linesFor(student: FeeStudent, placement: FeePlacement, upto?: string): Promise<ChargeLine[]> {
    const ctx = await this.context();
    const [settled, extra, conc] = await Promise.all([this.settled([student.id]), this.extraCharges([student.id]), this.concessions([student.id])]);
    return chargesFor(FeeLedgerService.profile(student, placement), ctx.structures, settled.get(student.id)!, {
      uptoMonth: upto ?? ctx.uptoMonth,
      today: ctx.today,
      sessionMonths: ctx.sessionMonths,
      extraCharges: extra.get(student.id) ?? [],
      concessions: conc.get(student.id) ?? [],
    });
  }

  /** Line-by-line charges for many students up to a month, in a fixed number of queries (due slips). */
  async linesForMany(students: Array<{ student: FeeStudent } & FeePlacement>, upto: string): Promise<Map<string, ChargeLine[]>> {
    const out = new Map<string, ChargeLine[]>();
    if (!students.length) return out;
    const ctx = await this.context();
    const ids = students.map((s) => s.student.id);
    const [settled, extra, conc] = await Promise.all([this.settled(ids), this.extraCharges(ids), this.concessions(ids)]);
    for (const { student, ...placement } of students) {
      out.set(
        student.id,
        chargesFor(FeeLedgerService.profile(student, placement), ctx.structures, settled.get(student.id) ?? new Map(), {
          uptoMonth: upto,
          today: ctx.today,
          sessionMonths: ctx.sessionMonths,
          extraCharges: extra.get(student.id) ?? [],
          concessions: conc.get(student.id) ?? [],
        }),
      );
    }
    return out;
  }

  /** Annual fee, paid and dues-to-date for many students. */
  async summaries(students: Array<{ student: FeeStudent } & FeePlacement>): Promise<Map<string, StudentFeeSummary>> {
    const out = new Map<string, StudentFeeSummary>();
    if (!students.length) return out;
    const ctx = await this.context();
    const ids = students.map((s) => s.student.id);
    const [settled, extra, conc] = await Promise.all([this.settled(ids), this.extraCharges(ids), this.concessions(ids)]);
    const yearEnd = ctx.sessionMonths.at(-1)!;
    for (const { student, ...placement } of students) {
      const profile = FeeLedgerService.profile(student, placement);
      const done = settled.get(student.id) ?? new Map();
      const base = { today: ctx.today, sessionMonths: ctx.sessionMonths, extraCharges: extra.get(student.id) ?? [], concessions: conc.get(student.id) ?? [] };
      const year = chargesFor(profile, ctx.structures, done, { ...base, uptoMonth: yearEnd });
      const toDate = chargesFor(profile, ctx.structures, done, { ...base, uptoMonth: ctx.uptoMonth });
      out.set(student.id, {
        annualFee: annualTotal(year),
        paid: money(year.reduce((a, l) => a + l.paid, 0)),
        dues: money(toDate.reduce((a, l) => a + l.due, 0)),
      });
    }
    return out;
  }
}
