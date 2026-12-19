import { Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { Forbidden, NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { localToday } from '../attendance/attendance.rules.js';
import { Complaint, ComplaintNote, type ComplaintStatus } from './entities/complaints.entities.js';
import type { ComplaintActionInput, ComplaintInput, ComplaintListQuery } from './complaints.schemas.js';

/**
 * Complaints about students and behaviour records. The office (reception), the admin and the principal handle them;
 * anyone who can see students can raise one and follows the ones they raised or were given.
 */
@Injectable()
export class ComplaintsService {
  constructor(
    @InjectScoped(Complaint) private readonly complaints: ScopedRepository<Complaint>,
    @InjectScoped(ComplaintNote) private readonly notes: ScopedRepository<ComplaintNote>,
    private readonly sequences: SequenceService,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  private q<T = Record<string, unknown>>(sql: string, params: unknown[]): Promise<T[]> {
    return this.complaints.repo.manager.query(sql, params);
  }

  private handler() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.role === 'admin' || a.role === 'principal' || a.permissions.has('reception.view');
  }

  private canRaise() {
    const a = RequestContext.actor();
    return this.handler() || a.permissions.has('students.view');
  }

  private mine(c: Complaint) {
    const a = RequestContext.actor();
    return c.raisedByUserId === a.userId || (!!a.staffId && c.assignedToStaffId === a.staffId);
  }

  private isAssignee(c: Complaint) {
    const a = RequestContext.actor();
    return !!a.staffId && c.assignedToStaffId === a.staffId;
  }

  /** Handlers see all; others their own, and on a student's profile the ones that are not confidential. */
  private canSee(c: Complaint, onProfile = false) {
    return this.handler() || this.mine(c) || (onProfile && !c.confidential && RequestContext.actor().permissions.has('students.view'));
  }

  private async views(rows: Complaint[]) {
    const students = [...new Set(rows.map((r) => r.studentId))];
    const staffIds = [...new Set(rows.flatMap((r) => (r.assignedToStaffId ? [r.assignedToStaffId] : [])))];
    const [st, sf] = await Promise.all([
      students.length
        ? this.q<{ id: string; first_name: string; middle_name: string | null; last_name: string | null; admission_no: string; father_name: string | null; mobile: string; cname: string | null; stream: string | null; section: string | null }>(
            `SELECT s.id, s.first_name, s.middle_name, s.last_name, s.admission_no, s.father_name, s.mobile, c.name cname, c.stream, e.section
               FROM students s LEFT JOIN enrolments e ON e.student_id = s.id AND e.session_id = $2 AND e.deleted_at IS NULL LEFT JOIN classes c ON c.id = e.class_id
              WHERE s.id = ANY($1::uuid[])`,
            [students, RequestContext.sessionId()],
          )
        : [],
      staffIds.length ? this.q<{ id: string; first_name: string; middle_name: string | null; last_name: string | null }>('SELECT id, first_name, middle_name, last_name FROM staff WHERE id = ANY($1::uuid[])', [staffIds]) : [],
    ]);
    const sMap = new Map(st.map((s) => [s.id, s]));
    const fMap = new Map(sf.map((s) => [s.id, fullName(s.first_name, s.middle_name, s.last_name)]));
    const today = localToday();
    return rows.map((c) => {
      const s = sMap.get(c.studentId);
      const open = c.status === 'Open' || c.status === 'In Progress';
      return {
        id: c.id,
        complaintNo: c.complaintNo,
        studentId: c.studentId,
        studentName: s ? fullName(s.first_name, s.middle_name, s.last_name) : '?',
        admissionNo: s?.admission_no ?? null,
        classLabel: s?.cname ? `${s.cname}-${s.stream} ${s.section}` : null,
        fatherName: s?.father_name ?? null,
        mobile: this.handler() ? (s?.mobile ?? null) : null,
        category: c.category,
        source: c.source,
        severity: c.severity,
        incidentDate: c.incidentDate,
        title: c.title,
        description: c.description,
        confidential: c.confidential,
        status: c.status,
        assignedToStaffId: c.assignedToStaffId,
        assignedTo: c.assignedToStaffId ? (fMap.get(c.assignedToStaffId) ?? null) : null,
        dueOn: c.dueOn,
        overdue: open && !!c.dueOn && c.dueOn < today,
        raisedByName: c.raisedByName,
        resolution: c.resolution,
        createdAt: c.createdAt,
        closedAt: c.closedAt,
        canHandle: this.handler(),
        canEdit: (this.handler() || c.raisedByUserId === RequestContext.actor().userId) && c.status === 'Open',
        canAct: this.handler() || this.isAssignee(c),
      };
    });
  }

  async list(q: ComplaintListQuery) {
    if (!this.canRaise()) throw Forbidden();
    const where: Record<string, unknown> = {};
    if (q.status) where.status = q.status;
    if (q.severity) where.severity = q.severity;
    if (q.category) where.category = q.category;
    if (q.studentId) where.studentId = q.studentId;
    let rows = await this.complaints.find({ where, order: { createdAt: 'DESC' }, take: 1000 });
    rows = rows.filter((c) => this.canSee(c, !!q.studentId));
    let items = await this.views(rows);
    if (q.search) {
      const s = q.search.toLowerCase();
      items = items.filter((i) => [i.complaintNo, i.studentName, i.admissionNo ?? '', i.title].some((v) => v.toLowerCase().includes(s)));
    }
    const all = await this.views((await this.complaints.find({ take: 5000 })).filter((c) => this.canSee(c, !!q.studentId) && (!q.studentId || c.studentId === q.studentId)));
    const counts = {
      open: all.filter((c) => c.status === 'Open').length,
      inProgress: all.filter((c) => c.status === 'In Progress').length,
      resolved: all.filter((c) => c.status === 'Resolved').length,
      closed: all.filter((c) => c.status === 'Closed').length,
      highOpen: all.filter((c) => c.severity === 'High' && (c.status === 'Open' || c.status === 'In Progress')).length,
      overdue: all.filter((c) => c.overdue).length,
    };
    return { canHandle: this.handler(), canRaise: this.canRaise(), counts, items };
  }

  async get(id: string) {
    const c = await this.complaints.findOne({ id });
    if (!c || !this.canSee(c, true)) throw NotFound('Complaint');
    const [view] = await this.views([c]);
    const notes = await this.notes.find({ where: { complaintId: id }, order: { createdAt: 'ASC' } });
    return { ...view!, notes: notes.map((n) => ({ id: n.id, note: n.note, statusFrom: n.statusFrom, statusTo: n.statusTo, byName: n.byName, at: n.createdAt })) };
  }

  private async checkRefs(input: ComplaintInput) {
    const [s] = await this.q<{ id: string }>('SELECT id FROM students WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL', [input.studentId, RequestContext.schoolId()]);
    if (!s) throw RuleViolation('The student was not found');
    if (input.incidentDate > localToday()) throw RuleViolation('The incident date cannot be in the future', [{ path: 'incidentDate', message: 'Not in the future' }]);
    if (input.assignedToStaffId) await this.checkStaff(input.assignedToStaffId);
  }

  private async checkStaff(staffId: string) {
    const [f] = await this.q<{ id: string }>('SELECT id FROM staff WHERE id = $1 AND school_id = $2 AND deleted_at IS NULL AND active = true', [staffId, RequestContext.schoolId()]);
    if (!f) throw RuleViolation('That staff member was not found or is inactive');
  }

  private addNote(complaintId: string, note: string, from: ComplaintStatus | null, to: ComplaintStatus | null) {
    return this.notes.save(this.notes.create({ id: newId(), complaintId, note, statusFrom: from, statusTo: to, byName: RequestContext.actor().name }));
  }

  async create(input: ComplaintInput) {
    if (!this.canRaise()) throw Forbidden('You cannot raise complaints');
    await this.checkRefs(input);
    if (!this.handler() && input.assignedToStaffId) throw Forbidden('Only the office, admin or principal can assign a complaint');
    const a = RequestContext.actor();
    const id = newId();
    await this.tx.run(async () => {
      const complaintNo = await this.sequences.format(RequestContext.schoolId(), 'complaint', 'CMP-', 4);
      await this.complaints.save(this.complaints.create({ ...input, id, complaintNo, status: 'Open', raisedByUserId: a.userId, raisedByStaffId: a.staffId ?? null, raisedByName: a.name, resolution: null, closedAt: null }));
      await this.addNote(id, 'Complaint raised', null, 'Open');
      await this.audit.record('create', 'Complaint', id, { complaintNo, severity: input.severity });
    });
    return this.get(id);
  }

  async update(id: string, input: ComplaintInput) {
    const c = await this.complaints.get(id);
    if (!this.canSee(c)) throw NotFound('Complaint');
    if (!(this.handler() || c.raisedByUserId === RequestContext.actor().userId)) throw Forbidden('Only the person who raised it or the office can edit this complaint');
    if (c.status !== 'Open') throw RuleViolation(`This complaint is ${c.status.toLowerCase()}; add a note instead`);
    if (input.studentId !== c.studentId) throw RuleViolation('The student of a complaint cannot change; raise a new one');
    await this.checkRefs(input);
    if (!this.handler() && input.assignedToStaffId !== c.assignedToStaffId) throw Forbidden('Only the office, admin or principal can assign a complaint');
    await this.tx.run(async () => {
      Object.assign(c, input);
      await this.complaints.save(c);
      await this.addNote(id, 'Details edited', null, null);
      await this.audit.record('update', 'Complaint', id, {});
    });
    return this.get(id);
  }

  async act(id: string, input: ComplaintActionInput) {
    const c = await this.complaints.get(id);
    if (!this.canSee(c)) throw NotFound('Complaint');
    const from = c.status;
    const handler = this.handler();
    const allowed = (ok: boolean, msg: string) => {
      if (!ok) throw Forbidden(msg);
    };
    const need = (states: ComplaintStatus[], verb: string) => {
      if (!states.includes(from)) throw RuleViolation(`A complaint that is ${from.toLowerCase()} cannot be ${verb}`);
    };
    let to: ComplaintStatus | null = null;
    let text = input.note ?? '';
    switch (input.action) {
      case 'note':
        break;
      case 'start':
        allowed(handler || this.isAssignee(c), 'Only the office or the person it is assigned to can take this up');
        need(['Open'], 'started');
        to = 'In Progress';
        text ||= 'Taken up';
        break;
      case 'resolve':
        allowed(handler || this.isAssignee(c), 'Only the office or the person it is assigned to can resolve this');
        need(['Open', 'In Progress'], 'resolved');
        to = 'Resolved';
        c.resolution = input.note;
        break;
      case 'close':
        allowed(handler, 'Only the office, admin or principal can close a complaint');
        need(['Open', 'In Progress', 'Resolved'], 'closed');
        to = 'Closed';
        c.closedAt = new Date();
        text ||= 'Closed';
        break;
      case 'reopen':
        allowed(handler, 'Only the office, admin or principal can reopen a complaint');
        need(['Resolved', 'Closed'], 'reopened');
        to = 'Open';
        c.closedAt = null;
        text ||= 'Reopened';
        break;
      case 'assign': {
        allowed(handler, 'Only the office, admin or principal can assign a complaint');
        need(['Open', 'In Progress'], 'assigned');
        if (input.assignedToStaffId) await this.checkStaff(input.assignedToStaffId);
        c.assignedToStaffId = input.assignedToStaffId ?? null;
        if (input.dueOn !== undefined) c.dueOn = input.dueOn ?? null;
        const names = c.assignedToStaffId ? await this.q<{ first_name: string; last_name: string | null }>('SELECT first_name, last_name FROM staff WHERE id = $1', [c.assignedToStaffId]) : [];
        text = [names[0] ? `Assigned to ${fullName(names[0].first_name, null, names[0].last_name)}` : 'Unassigned', c.dueOn ? `follow up by ${new Date(`${c.dueOn}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}` : null, input.note].filter(Boolean).join(' · ');
        break;
      }
    }
    await this.tx.run(async () => {
      if (to) c.status = to;
      await this.complaints.save(c);
      await this.addNote(id, text, to ? from : null, to);
      await this.audit.record(`complaint.${input.action}`, 'Complaint', id, { from, to });
    });
    return this.get(id);
  }

  /** Open complaints given to me, for My day. */
  async assignedToMe() {
    const staffId = RequestContext.actor().staffId;
    if (!staffId) return 0;
    return this.complaints.count({ assignedToStaffId: staffId, status: In(['Open', 'In Progress']) });
  }
}
