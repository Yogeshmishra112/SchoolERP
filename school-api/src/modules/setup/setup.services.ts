import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { fullName } from '../../common/utils/strings.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { AttendanceRegister } from '../attendance/entities/attendance-register.entity.js';
import { ClassTeacher } from '../attendance/entities/class-teacher.entity.js';
import { FeeStructure } from '../fees/entities/fee-structure.entity.js';
import { Staff } from '../staff/entities/staff.entity.js';
import { Enrolment } from '../students/entities/enrolment.entity.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { MasterService } from '../../core/crud/master.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { RuleViolation } from '../../common/errors/app-error.js';
import { Department } from './entities/department.entity.js';
import { SchoolClass } from './entities/school-class.entity.js';
import { Subject } from './entities/subject.entity.js';
import type { ClassInput, DepartmentInput, SubjectInput } from './setup.schemas.js';
import type { ListQuery } from '../../common/http/pagination.js';

const STANDARD_ORDER = ['Nursery', 'LKG', 'UKG', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];

export const toDepartment = (d: Department) => ({ id: d.id, name: d.name, hodId: d.hodId });
export const toClass = (c: SchoolClass) => ({ id: c.id, name: c.name, stream: c.stream, sections: c.sections, label: `${c.name}-${c.stream}`, sortOrder: c.sortOrder });
export const toSubject = (s: Subject) => ({ id: s.id, name: s.name, code: s.code, type: s.type, classIds: s.classIds });

@Injectable()
export class DepartmentsService extends MasterService<Department, ReturnType<typeof toDepartment>, DepartmentInput> {
  protected readonly entityName = 'Department';
  protected readonly listOptions = { search: ['e.name'], sortable: { name: 'e.name' }, defaultSort: 'e.name' };
  protected override readonly uniqueField = 'name' as const;
  constructor(@InjectScoped(Department) repo: ScopedRepository<Department>, audit: AuditService) {
    super(repo, audit);
  }
  protected toOutput = toDepartment;
}

@Injectable()
export class ClassesService extends MasterService<SchoolClass, ReturnType<typeof toClass>, ClassInput> {
  protected readonly entityName = 'Class';
  protected readonly listOptions = { search: ['e.name', 'e.stream'], sortable: { name: 'e.sortOrder' }, defaultSort: 'e.sortOrder' };
  constructor(
    @InjectScoped(SchoolClass) repo: ScopedRepository<SchoolClass>,
    audit: AuditService,
    private readonly ds: DataSource,
  ) {
    super(repo, audit);
  }
  protected toOutput = toClass;

  /**
   * Every class with its sections for the selected session: active students and class teacher per
   * section, and how many fee structures bill the class. Feeds School Management › Classes.
   */
  async overview() {
    const schoolId = RequestContext.schoolId();
    const sessionId = RequestContext.sessionId();
    const [classes, counts, teachers, structures] = await Promise.all([
      this.repo.find({ order: { sortOrder: 'ASC', name: 'ASC' } as never }),
      this.ds
        .getRepository(Enrolment)
        .createQueryBuilder('e')
        .innerJoin('e.student', 's')
        .where('e.schoolId = :schoolId AND e.sessionId = :sessionId', { schoolId, sessionId })
        .andWhere("s.status = 'Active' AND s.deletedAt IS NULL")
        .select(['e.classId AS "classId"', 'e.section AS "section"', 'COUNT(*)::int AS "count"'])
        .groupBy('e.classId')
        .addGroupBy('e.section')
        .getRawMany<{ classId: string; section: string; count: number }>(),
      this.ds.getRepository(ClassTeacher).find({ where: { schoolId, sessionId } }),
      this.ds.getRepository(FeeStructure).find({ where: { schoolId, sessionId } }),
    ]);
    const staff = teachers.length ? await this.ds.getRepository(Staff).find({ where: { schoolId, id: In([...new Set(teachers.map((t) => t.staffId))]) } }) : [];
    const names = new Map(staff.map((x) => [x.id, fullName(x.firstName, x.middleName, x.lastName)]));
    const key = (c: string, sec: string) => `${c}:${sec}`;
    const enrolled = new Map(counts.map((r) => [key(r.classId, r.section), r.count]));
    const teacherOf = new Map(teachers.map((t) => [key(t.classId, t.section), t.staffId]));
    return {
      items: classes.map((c) => {
        const sections = c.sections.map((name) => {
          const staffId = teacherOf.get(key(c.id, name)) ?? null;
          return { name, students: enrolled.get(key(c.id, name)) ?? 0, classTeacher: staffId ? { staffId, name: names.get(staffId) ?? '—' } : null };
        });
        // Students left in a section that is no longer listed (should not happen; shown so nothing hides).
        const orphans = counts.filter((r) => r.classId === c.id && !c.sections.includes(r.section)).reduce((n, r) => n + r.count, 0);
        return {
          ...toClass(c),
          sections,
          students: sections.reduce((n, x) => n + x.students, 0) + orphans,
          feeStructures: structures.filter((f) => f.classIds.includes(c.id)).length,
          feeHeads: structures
            .filter((f) => f.classIds.includes(c.id))
            .map((f) => ({
              id: f.id,
              name: f.name,
              amount: Number(f.finalAmount),
              months: f.months,
              optional: f.optional,
              active: f.active,
              /** What a General-category student pays in a full session for this head. */
              sessionTotal: f.optional || !f.active ? 0 : Number(f.finalAmount) * Math.max(f.months.length, 1),
            }))
            .sort((x, y) => y.sessionTotal - x.sessionTotal),
        };
      }),
    };
  }

  /** Rename, re-stream or change sections. A section with students this session cannot be dropped. */
  override async update(id: string, input: Partial<ClassInput>) {
    const current = await this.repo.get(id);
    const name = input.name ?? current.name;
    const stream = input.stream ?? current.stream;
    if ((name !== current.name || stream !== current.stream) && (await this.repo.findOne({ name, stream }))) {
      throw RuleViolation(`${name}-${stream} already exists`, [{ path: 'name', message: 'Another class has this name and stream' }]);
    }
    const removed = input.sections ? current.sections.filter((x) => !input.sections!.includes(x)) : [];
    if (removed.length) {
      const schoolId = RequestContext.schoolId();
      const sessionId = RequestContext.sessionId();
      const busy = await this.ds
        .getRepository(Enrolment)
        .createQueryBuilder('e')
        .where('e.schoolId = :schoolId AND e.sessionId = :sessionId AND e.classId = :id AND e.section IN (:...removed)', { schoolId, sessionId, id, removed })
        .select(['e.section AS "section"', 'COUNT(*)::int AS "count"'])
        .groupBy('e.section')
        .getRawMany<{ section: string; count: number }>();
      if (busy.length) {
        const what = busy.map((b) => `${b.section} (${b.count} student${b.count === 1 ? '' : 's'})`).join(', ');
        throw RuleViolation(`Move the students out of section ${what} of ${current.name}-${current.stream} before removing it`, [
          { path: 'sections', message: `Section ${busy.map((b) => b.section).join(', ')} has students this session` },
        ]);
      }
      await this.ds.getRepository(ClassTeacher).softDelete({ schoolId, sessionId, classId: id, section: In(removed) });
    }
    return super.update(id, input);
  }

  /** Delete only a class nothing points to: no students, registers or fee structures in any session. */
  override async remove(id: string) {
    const c = await this.repo.get(id);
    const schoolId = RequestContext.schoolId();
    const [students, registers, structures] = await Promise.all([
      this.ds.getRepository(Enrolment).count({ where: { schoolId, classId: id } }),
      this.ds.getRepository(AttendanceRegister).count({ where: { schoolId, classId: id } }),
      this.ds
        .getRepository(FeeStructure)
        .createQueryBuilder('f')
        .where('f.schoolId = :schoolId AND f.classIds @> :cls::jsonb', { schoolId, cls: JSON.stringify([id]) })
        .getCount(),
    ]);
    const uses = [
      students && `${students} student enrolment${students === 1 ? '' : 's'}`,
      registers && `${registers} attendance register${registers === 1 ? '' : 's'}`,
      structures && `${structures} fee structure${structures === 1 ? '' : 's'}`,
    ].filter(Boolean);
    if (uses.length) throw RuleViolation(`${c.name}-${c.stream} cannot be deleted: it has ${uses.join(', ')} (all sessions). Rename it instead if the name is wrong.`);
    await this.ds.getRepository(ClassTeacher).softDelete({ schoolId, classId: id });
    await super.remove(id);
  }

  override async list(query: ListQuery) {
    return super.list({ ...query, order: query.sort ? query.order : 'asc' });
  }

  /** Class + stream is the identity; standard classes sort in school order. */
  override async create(input: ClassInput) {
    if (await this.repo.exists({ name: input.name, stream: input.stream })) throw RuleViolation(`${input.name}-${input.stream} already exists`);
    const order = STANDARD_ORDER.indexOf(input.name);
    return super.create({ ...input, sortOrder: input.sortOrder ?? (order >= 0 ? order : 100) });
  }
}

@Injectable()
export class SubjectsService extends MasterService<Subject, ReturnType<typeof toSubject>, SubjectInput> {
  protected readonly entityName = 'Subject';
  protected readonly listOptions = { search: ['e.name', 'e.code'], sortable: { name: 'e.name' }, defaultSort: 'e.name' };
  protected override readonly uniqueField = 'name' as const;
  constructor(
    @InjectScoped(Subject) repo: ScopedRepository<Subject>,
    audit: AuditService,
    private readonly tx: TransactionService,
  ) {
    super(repo, audit);
  }
  protected toOutput = toSubject;

  /** Classes of this subject that have a syllabus or a subject teacher in any session. */
  private async classesInUse(id: string): Promise<string[]> {
    const rows: Array<{ class_id: string }> = await this.tx.manager().query(
      `SELECT class_id FROM syllabus_chapters WHERE school_id = $1 AND subject_id = $2 AND deleted_at IS NULL
       UNION SELECT class_id FROM subject_teachers WHERE school_id = $1 AND subject_id = $2 AND deleted_at IS NULL`,
      [RequestContext.schoolId(), id],
    );
    return rows.map((r) => r.class_id);
  }

  override async update(id: string, input: Partial<SubjectInput>) {
    // An empty class list means every class, so only a non-empty list can drop a class in use.
    if (input.classIds?.length) {
      const keep = new Set(input.classIds);
      if ((await this.classesInUse(id)).some((c) => !keep.has(c))) {
        throw RuleViolation('A class you removed already has a syllabus or a subject teacher for this subject. Clear those first.');
      }
    }
    return super.update(id, input);
  }

  override async remove(id: string) {
    if ((await this.classesInUse(id)).length) throw RuleViolation('This subject has a syllabus or subject teachers. It cannot be deleted.');
    return super.remove(id);
  }

  protected override filter(qb: ReturnType<ScopedRepository<Subject>['qb']>, query: ListQuery & { classId?: string }) {
    if (query.classId) qb.andWhere('e.classIds @> :cls::jsonb', { cls: JSON.stringify([query.classId]) });
  }
}
