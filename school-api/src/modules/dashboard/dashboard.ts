import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { addDays, todayIso } from '../../common/utils/dates.js';
import { money } from '../../common/utils/money.js';
import { InjectScoped, ScopedRepository, scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AdmissionsModule, EnquiriesService } from '../admissions/admissions.js';
import { FeeReceipt } from '../fees/entities/fee-receipt.entity.js';
import { FeesModule } from '../fees/fees.module.js';
import { FeesService } from '../fees/fees.service.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { StudentsModule } from '../students/students.module.js';
import { StudentsService } from '../students/students.service.js';
import { Student } from '../students/entities/student.entity.js';
import { RequestContext } from '../../core/context/request-context.js';

/** The school home screen, in one call. Sections the user cannot see come back as null. */
@Injectable()
export class DashboardService {
  constructor(
    @InjectScoped(FeeReceipt) private readonly receipts: ScopedRepository<FeeReceipt>,
    @InjectScoped(Staff) private readonly staff: ScopedRepository<Staff>,
    @InjectScoped(Student) private readonly studentRows: ScopedRepository<Student>,
    private readonly students: StudentsService,
    private readonly enquiries: EnquiriesService,
    private readonly fees: FeesService,
  ) {}

  async summary() {
    const can = (p: Parameters<ReturnType<typeof RequestContext.actor>['permissions']['has']>[0]) => RequestContext.actor().permissions.has(p);
    const today = todayIso();
    const weekAgo = addDays(today, -6);
    const monthStart = `${today.slice(0, 7)}-01`;

    const [students, staffCount, enquiries, collection, recent, birthdays, feePosition, admissions] = await Promise.all([
      can('students.view') ? this.students.stats() : null,
      Promise.all([this.staff.count({ active: true }), this.staff.count({ active: true, primaryRole: 'Teacher' })]),
      can('admission.view') ? this.enquiries.stats() : null,
      can('fees.view') ? this.fees.report(weekAgo < monthStart ? weekAgo : monthStart, today) : null,
      can('fees.view') ? this.receipts.qb('r').andWhere("r.status = 'Paid'").orderBy('r.createdAt', 'DESC').take(6).getMany() : null,
      can('students.view')
        ? this.studentRows
            .qb('s')
            .andWhere("to_char(s.dob, 'MM-DD') = :md", { md: today.slice(5) })
            .andWhere("s.status = 'Active'")
            .take(10)
            .getMany()
        : null,
      can('fees.view') ? this.fees.position() : null,
      can('students.view') ? this.admissions() : null,
    ]);

    const days: Array<{ date: string; amount: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const date = addDays(today, -i);
      days.push({ date, amount: collection?.byDay.find((d) => d.key === date)?.amount ?? 0 });
    }
    return {
      today,
      students,
      staff: { active: staffCount[0], teachers: staffCount[1] },
      enquiries,
      fees: collection
        ? {
            today: days.at(-1)!.amount,
            week: money(days.reduce((a, d) => a + d.amount, 0)),
            month: money((collection.byDay ?? []).filter((d) => d.key >= monthStart).reduce((a, d) => a + d.amount, 0)),
            last7Days: days,
            byMode: collection.byMode,
            recent: (recent ?? []).map((r) => ({ id: r.id, receiptNo: r.receiptNo, studentId: r.studentId, paidOn: r.paidOn, total: r.total, mode: r.mode })),
          }
        : null,
      feePosition,
      admissions,
      birthdays: birthdays?.map((s) => ({ id: s.id, name: [s.firstName, s.lastName].filter(Boolean).join(' '), dob: s.dob })) ?? null,
    };
  }

  /** New admissions per month of this session, unverified active profiles, and students who left. */
  private async admissions() {
    const inSession = 's.admissionDate BETWEEN (SELECT start_date FROM academic_sessions WHERE id = :sid) AND (SELECT end_date FROM academic_sessions WHERE id = :sid)';
    const [byMonth, flags] = await Promise.all([
      this.studentRows
        .qb('s')
        .andWhere("s.studentType = 'New Student'")
        .andWhere(inSession, { sid: RequestContext.sessionId() })
        .select("to_char(s.admissionDate, 'YYYY-MM')", 'month')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('month')
        .orderBy('month')
        .getRawMany<{ month: string; count: number }>(),
      this.studentRows
        .qb('s')
        .select("COUNT(*) FILTER (WHERE s.verified = false AND s.status = 'Active')::int", 'unverified')
        .addSelect("COUNT(*) FILTER (WHERE s.status <> 'Active')::int", 'left')
        .getRawOne<{ unverified: number; left: number }>(),
    ]);
    return { byMonth, unverified: flags?.unverified ?? 0, left: flags?.left ?? 0 };
  }
}

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  summary() {
    return this.dashboard.summary();
  }
}

@Module({
  imports: [StudentsModule, AdmissionsModule, FeesModule],
  controllers: [DashboardController],
  providers: [scopedRepository(FeeReceipt, { session: true }), scopedRepository(Staff), scopedRepository(Student), DashboardService],
})
export class DashboardModule {}
