import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Conflict, Forbidden, RuleViolation } from '../../common/errors/app-error.js';
import { paginate } from '../../common/http/pagination.js';
import { todayIso } from '../../common/utils/dates.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { FeesService } from '../fees/fees.service.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { StudentsService } from '../students/students.service.js';
import { ExamsService } from '../exams/exams.service.js';
import { Certificate, type CertificateDetails, type CertificateType } from './entities/certificate.entity.js';
import type { CertificateListQuery, IssueCertificateInput, OfflineCertificateInput } from './certificates.schemas.js';

/** Number prefixes per certificate type: TC/2627/0001, BC/2627/0001… */
const PREFIX: Record<CertificateType, string> = { TC: 'TC', Bonafide: 'BC', Character: 'CC', Fee: 'FC' };

const isUniqueViolation = (err: unknown) => err instanceof QueryFailedError && (err.driverError as { code?: string } | undefined)?.code === '23505';

@Injectable()
export class CertificatesService {
  constructor(
    @InjectScoped(Certificate) private readonly certs: ScopedRepository<Certificate>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly students: StudentsService,
    private readonly fees: FeesService,
    private readonly exams: ExamsService,
    private readonly tx: TransactionService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
  ) {}

  async list(q: CertificateListQuery) {
    const qb = this.certs.qb('c');
    if (q.type) qb.andWhere('c.type = :type', { type: q.type });
    if (q.source) qb.andWhere('c.source = :source', { source: q.source });
    if (q.status) qb.andWhere('c.status = :status', { status: q.status });
    if (q.studentId) qb.andWhere('c.studentId = :sid', { sid: q.studentId });
    const names = await this.sessionNames();
    return paginate(
      qb,
      q,
      { search: ['c.student_name', 'c.cert_no', 'c.admission_no'], sortable: { issueDate: 'c.issueDate', certNo: 'c.certNo' }, defaultSort: 'c.createdAt' },
      (c) => this.toOutput(c, names),
    );
  }

  async get(id: string) {
    return this.toOutput(await this.certs.get(id), await this.sessionNames());
  }

  /**
   * Issues a certificate from the student's record. The printed details are frozen on the row.
   * A TC also marks the student as Left and is refused while fees are due, unless allowDues.
   */
  async issue(input: IssueCertificateInput) {
    this.need(input.type);
    const s = await this.students.get(input.studentId);
    const session = await this.currentSession();
    const base: CertificateDetails = {
      fatherName: s.fatherName || null,
      motherName: s.motherName || null,
      dob: s.dob || null,
      gender: s.gender ?? null,
      category: s.category || null,
      srNo: s.srNo || null,
      admissionDate: s.firstAdmissionDate || s.admissionDate || null,
      session: session.name,
    };
    let duesAtIssue = 0;
    if (input.type === 'TC') {
      const d = await this.fees.dues(s.id);
      duesAtIssue = d.dueTillToday;
      if (duesAtIssue > 0 && !input.allowDues) {
        throw RuleViolation(`₹${duesAtIssue} is due till today. Collect it first, or tick "Issue with dues" to issue anyway.`, [{ path: 'allowDues', message: 'Fees are due' }]);
      }
      base.duesAtIssue = duesAtIssue;
      // The TC states the session's result once it is published (else the office types it in).
      if (s.classId) {
        const r = (await this.exams.finalResults(s.classId, [s.id])).get(s.id);
        if (r && r.result !== 'Pending' && r.result !== 'NotSet') base.lastResult = `${r.result}${r.percent != null ? ` (${r.percent}%)` : ''}`;
      }
    }
    if (input.type === 'Fee') base.paidThisSession = s.paid ?? 0;
    return this.tx.run(async () => {
      const certNo = await this.sequences.format(RequestContext.schoolId(), `cert:${input.type}:${session.name}`, `${PREFIX[input.type]}/${this.short(session.name)}/`, 4);
      const row = this.certs.create({
        sessionId: session.id,
        studentId: s.id,
        type: input.type,
        source: 'Issued',
        certNo,
        issueDate: input.issueDate ?? todayIso(),
        status: 'Issued',
        studentName: s.name,
        admissionNo: s.admissionNo,
        classLabel: s.classLabel || null,
        details: { ...base, ...input.details },
      });
      try {
        await this.certs.save(row);
      } catch (err) {
        if (isUniqueViolation(err)) throw Conflict(`${s.name} already has a Transfer Certificate. Cancel it first to issue a new one.`);
        throw err;
      }
      if (input.type === 'TC' && s.status !== 'Left') await this.students.update(s.id, { status: 'Left' });
      await this.audit.record('certificate.issued', 'Certificate', row.id, { type: input.type, certNo, studentId: s.id, duesAtIssue });
      return this.get(row.id);
    });
  }

  /** Registers a TC that was issued on paper earlier. Its number is the one printed on that paper. */
  async offline(input: OfflineCertificateInput) {
    this.need('TC');
    const session = await this.currentSession();
    const row = this.certs.create({
      sessionId: session.id,
      studentId: null,
      type: input.type,
      source: 'Offline',
      certNo: input.certNo,
      issueDate: input.issueDate,
      status: 'Issued',
      studentName: input.studentName,
      admissionNo: input.admissionNo,
      classLabel: input.classLabel,
      details: input.details,
    });
    try {
      await this.certs.save(row);
    } catch (err) {
      if (isUniqueViolation(err)) throw Conflict(`TC number ${input.certNo} is already in the register`);
      throw err;
    }
    await this.audit.record('certificate.offline', 'Certificate', row.id, { certNo: input.certNo });
    return this.get(row.id);
  }

  /** Cancels a certificate (the number stays used). Cancelling a TC brings a Left student back to Active. */
  async cancel(id: string, reason: string) {
    return this.tx.run(async () => {
      const row = await this.certs.get(id);
      this.need(row.type);
      if (row.status === 'Cancelled') throw RuleViolation('This certificate is already cancelled');
      row.status = 'Cancelled';
      row.cancelReason = reason;
      await this.certs.save(row);
      let reactivated = false;
      if (row.type === 'TC' && row.studentId) {
        const s = await this.students.get(row.studentId).catch(() => null);
        if (s?.status === 'Left') {
          await this.students.update(row.studentId, { status: 'Active' });
          reactivated = true;
        }
      }
      await this.audit.record('certificate.cancelled', 'Certificate', id, { reason, reactivated });
      return { ...(await this.get(id)), reactivated };
    });
  }

  /** TCs need students.tc; Bonafide, Character and Fee certificates need students.certificate. */
  private need(type: CertificateType) {
    const actor = RequestContext.actor();
    const permission = type === 'TC' ? 'students.tc' : 'students.certificate';
    if (!actor.isSuperAdmin && !actor.permissions.has(permission)) throw Forbidden(type === 'TC' ? 'You cannot issue or cancel Transfer Certificates' : 'You cannot issue or cancel certificates');
  }

  private async currentSession() {
    const s = await this.sessions.findOneBy({ id: RequestContext.sessionId(), schoolId: RequestContext.schoolId() });
    if (!s) throw RuleViolation('Pick a session first');
    return s;
  }

  private short(name: string) {
    return `${name.slice(2, 4)}${name.slice(7, 9)}`;
  }

  private async sessionNames() {
    const rows = await this.sessions.findBy({ schoolId: RequestContext.schoolId() });
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  private toOutput(c: Certificate, sessions: Map<string, string>) {
    return {
      id: c.id,
      type: c.type,
      source: c.source,
      certNo: c.certNo,
      issueDate: c.issueDate,
      status: c.status,
      studentId: c.studentId,
      studentName: c.studentName,
      admissionNo: c.admissionNo,
      classLabel: c.classLabel,
      session: sessions.get(c.sessionId) ?? '',
      details: c.details,
      cancelReason: c.cancelReason,
      createdAt: c.createdAt.toISOString(),
    };
  }
}
