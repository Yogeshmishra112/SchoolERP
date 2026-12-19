import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conflict, RuleViolation } from '../../common/errors/app-error.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { localToday } from '../attendance/attendance.rules.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { Enrolment } from './entities/enrolment.entity.js';
import { PHOTO_MAX_BYTES, StudentPhoto, type PhotoKind } from './entities/student-photo.entity.js';
import { Student } from './entities/student.entity.js';
import type { EnrolInput, PhotoInput } from './students.schemas.js';
import { StudentsService } from './students.service.js';

const MAGIC: Record<StudentPhoto['mime'], number[]> = { 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/jpeg': [0xff, 0xd8, 0xff] };

/** Reads a data URL and checks the bytes really are the PNG or JPG it claims, within 0.5 MB. */
export function decodePhoto(dataUrl: string): { mime: StudentPhoto['mime']; data: Buffer } {
  const [head, body] = dataUrl.split(',', 2);
  const mime = head === 'data:image/png;base64' ? 'image/png' : 'image/jpeg';
  const data = Buffer.from(body ?? '', 'base64');
  if (!data.length) throw RuleViolation('The photo is empty', [{ path: 'dataUrl', message: 'Choose a photo' }]);
  if (data.length > PHOTO_MAX_BYTES) throw RuleViolation('The photo is larger than 0.5 MB', [{ path: 'dataUrl', message: 'Up to 0.5 MB' }]);
  if (!MAGIC[mime].every((b, i) => data[i] === b)) throw RuleViolation('The file is not a PNG or JPG image', [{ path: 'dataUrl', message: 'PNG or JPG only' }]);
  return { mime, data };
}

/** Photos, the Aadhaar check, re-enrolment and the change history of a student. */
@Injectable()
export class StudentProfileService {
  constructor(
    @InjectScoped(Student) private readonly students: ScopedRepository<Student>,
    @InjectScoped(Enrolment) private readonly enrolments: ScopedRepository<Enrolment>,
    @InjectScoped(StudentPhoto) private readonly photos: ScopedRepository<StudentPhoto>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly studentsService: StudentsService,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  async getPhoto(studentId: string, kind: PhotoKind) {
    await this.students.get(studentId);
    const photo = await this.photos.qb('p').addSelect('p.data').andWhere('p.studentId = :sid AND p.kind = :kind', { sid: studentId, kind }).getOne();
    if (!photo) return null;
    return photo;
  }

  async savePhoto(studentId: string, kind: PhotoKind, input: PhotoInput) {
    await this.students.get(studentId);
    const { mime, data } = decodePhoto(input.dataUrl);
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`student-photo:${studentId}:${kind}`]);
      const existing = await this.photos.findOne({ studentId, kind });
      if (existing) await m.getRepository(StudentPhoto).update({ id: existing.id }, { mime, bytes: data.length, data });
      else await m.getRepository(StudentPhoto).insert({ id: newId(), schoolId: RequestContext.schoolId(), studentId, kind, mime, bytes: data.length, data });
      await this.audit.record('photo.saved', 'Student', studentId, { kind, bytes: data.length });
    });
    return { kind, bytes: data.length };
  }

  async removePhoto(studentId: string, kind: PhotoKind) {
    await this.students.get(studentId);
    const existing = await this.photos.findOne({ studentId, kind });
    if (!existing) return;
    await this.photos.repo.delete({ id: existing.id, schoolId: RequestContext.schoolId() });
    await this.audit.record('photo.removed', 'Student', studentId, { kind });
  }

  /** Students of this school with this Aadhaar, in any session, so a returning child is not admitted twice. */
  async aadhaarCheck(aadhaar: string) {
    const rows = await this.students.qb('s').andWhere('s.aadhaar = :a', { a: aadhaar }).getMany();
    const matches = [];
    for (const s of rows) {
      const here = await this.enrolments.findOne({ studentId: s.id }, { schoolClass: true });
      const [last]: Array<{ session: string; class: string }> = await this.sessions.manager.query(
        `SELECT a.name AS session, c.name || '-' || c.stream || ' ' || e.section AS class
           FROM enrolments e JOIN academic_sessions a ON a.id = e.session_id JOIN classes c ON c.id = e.class_id
          WHERE e.school_id = $1 AND e.student_id = $2 AND e.deleted_at IS NULL
          ORDER BY a.start_date DESC LIMIT 1`,
        [RequestContext.schoolId(), s.id],
      );
      matches.push({
        id: s.id,
        name: fullName(s.firstName, s.middleName, s.lastName),
        admissionNo: s.admissionNo,
        fatherName: s.fatherName,
        dob: s.dob,
        mobile: s.mobile,
        status: s.status,
        enrolledThisSession: !!here,
        classLabel: here?.schoolClass ? `${here.schoolClass.name}-${here.schoolClass.stream} ${here.section}` : null,
        lastSession: last?.session ?? null,
        lastClass: last?.class ?? null,
      });
    }
    return { matches };
  }

  /** Re-admits an existing student into this session: status Active, Old Student, a new enrolment. */
  async enrol(studentId: string, input: EnrolInput) {
    const student = await this.students.get(studentId);
    const current = await this.enrolments.findOne({ studentId }, { schoolClass: true });
    if (current) {
      throw Conflict(`${fullName(student.firstName, student.middleName, student.lastName)} is already in ${current.schoolClass?.name ?? 'a class'}-${current.schoolClass?.stream ?? ''} ${current.section} this session`);
    }
    await this.studentsService.checkClass(input.classId, input.section);
    const session = await this.sessions.findOneByOrFail({ id: RequestContext.sessionId() });
    const admissionDate = input.admissionDate ?? localToday();
    if (admissionDate < session.startDate || admissionDate > session.endDate) {
      throw RuleViolation(`The admission date must be inside session ${session.name}`, [{ path: 'admissionDate', message: 'Outside this session' }]);
    }
    const feeStartMonth = await this.studentsService.feeStartFor(admissionDate, session, input.feeStart);
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`student-enrol:${studentId}`]);
      await m.getRepository(Student).update({ id: studentId }, { status: 'Active', studentType: 'Old Student', admissionDate });
      await m.getRepository(Enrolment).insert({
        id: newId(),
        schoolId: RequestContext.schoolId(),
        sessionId: session.id,
        studentId,
        classId: input.classId,
        section: input.section,
        rollNo: input.rollNo ?? (await this.studentsService.nextRoll(input.classId, input.section)),
        feeStartMonth,
      });
      await this.audit.record('student.enrolled', 'Student', studentId, { sessionId: session.id, classId: input.classId, section: input.section });
    });
    return this.studentsService.get(studentId);
  }

  /** The student's change history, newest first, with who made each change. */
  async history(studentId: string) {
    await this.students.get(studentId);
    const rows: Array<{ id: string; action: string; data: Record<string, unknown>; created_at: Date; by: string | null }> = await this.sessions.manager.query(
      `SELECT l.id, l.action, l.data, l.created_at, u.name AS by
         FROM audit_logs l LEFT JOIN users u ON u.id = l.user_id
        WHERE l.school_id = $1 AND l.entity = 'Student' AND l.entity_id = $2
        ORDER BY l.created_at DESC LIMIT 50`,
      [RequestContext.schoolId(), studentId],
    );
    return {
      items: rows.map((r) => ({
        id: r.id,
        action: r.action,
        at: r.created_at,
        by: r.by,
        fields: Object.keys(r.data ?? {}).filter((k) => r.data[k] !== undefined && r.data[k] !== null),
      })),
    };
  }
}
