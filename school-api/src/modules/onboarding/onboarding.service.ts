import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RequestContext } from '../../core/context/request-context.js';

export interface SetupStep {
  key: string;
  title: string;
  done: boolean;
  /** Later steps are worth doing but a school can start without them. */
  optional: boolean;
  detail: string;
  href: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const names = (list: string[], max = 4) => list.slice(0, max).join(', ') + (list.length > max ? ` and ${list.length - max} more` : '');

/**
 * Getting started: what a new school still has to set up before day one, worked out from its own data
 * (nothing is stored, so a step ticks itself the moment the work is done anywhere in the app).
 */
@Injectable()
export class OnboardingService {
  constructor(private readonly db: DataSource) {}

  async checklist() {
    const school = RequestContext.schoolId();
    const session = RequestContext.sessionId();
    const q = <T>(sql: string, params: unknown[] = [school]) => this.db.query(sql, params) as Promise<T[]>;

    const [profile] = await q<{ name: string; address: string | null; city: string | null; state: string | null; phone: string | null; email: string | null }>(
      `SELECT name, address, city, state, phone, email FROM schools WHERE id = $1`,
    );
    const [sess] = await q<{ name: string; start_date: string; end_date: string }>(
      `SELECT name, start_date::text, end_date::text FROM academic_sessions WHERE school_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [school, session],
    );
    const classes = await q<{ id: string; label: string; sections: string[] }>(
      `SELECT id, name || '-' || stream AS label, sections FROM classes WHERE school_id = $1 AND deleted_at IS NULL ORDER BY sort_order`,
    );
    const withSections = classes.filter((c) => c.sections.length > 0);
    const sectionCount = withSections.reduce((a, c) => a + c.sections.length, 0);

    const subjectClasses = new Set(
      (await q<{ id: string }>(`SELECT DISTINCT jsonb_array_elements_text(class_ids) AS id FROM subjects WHERE school_id = $1 AND deleted_at IS NULL`)).map((r) => r.id),
    );
    const noSubjects = withSections.filter((c) => !subjectClasses.has(c.id)).map((c) => c.label);

    const [staff] = await q<{ total: number; teachers: number; logins: number; teacherLogins: number }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE primary_role = 'Teacher')::int AS teachers, count(user_id)::int AS logins,
              count(user_id) FILTER (WHERE primary_role = 'Teacher')::int AS "teacherLogins"
       FROM staff WHERE school_id = $1 AND active AND deleted_at IS NULL`,
    );
    const classTeachers = new Set(
      (await q<{ k: string }>(`SELECT class_id || '|' || section AS k FROM class_teachers WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL`, [school, session])).map(
        (r) => r.k,
      ),
    );
    const noClassTeacher = withSections.flatMap((c) => c.sections.filter((s) => !classTeachers.has(`${c.id}|${s}`)).map((s) => `${c.label} ${s}`));

    const [feeTypes] = await q<{ n: number }>(`SELECT count(*)::int AS n FROM fee_types WHERE school_id = $1 AND active AND deleted_at IS NULL`);
    const feeClasses = new Set(
      (
        await q<{ id: string }>(
          `SELECT DISTINCT jsonb_array_elements_text(class_ids) AS id FROM fee_structures WHERE school_id = $1 AND session_id = $2 AND active AND deleted_at IS NULL`,
          [school, session],
        )
      ).map((r) => r.id),
    );
    const noFees = withSections.filter((c) => !feeClasses.has(c.id)).map((c) => c.label);

    const [students] = await q<{ n: number }>(
      `SELECT count(*)::int AS n FROM enrolments e JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL AND s.status = 'Active'
       WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL`,
      [school, session],
    );
    const [timetable] = await q<{ bell: boolean; slots: number }>(
      `SELECT EXISTS (SELECT 1 FROM bell_schedules WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL) AS bell,
              (SELECT count(*)::int FROM timetable_slots WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL) AS slots`,
      [school, session],
    );
    const [opening] = await q<{ cash: string; bank: string }>(
      `SELECT cash, bank FROM ledger_openings WHERE school_id = $1 AND session_id = $2 AND deleted_at IS NULL`,
      [school, session],
    );
    const [messaging] = await q<{ provider: string }>(`SELECT provider FROM messaging_settings WHERE school_id = $1 AND deleted_at IS NULL`);

    const missing = (['address', 'city', 'state', 'phone', 'email'] as const).filter((k) => !profile?.[k]?.trim());
    const steps: SetupStep[] = [
      {
        key: 'profile',
        title: 'School profile',
        done: missing.length === 0,
        optional: false,
        detail: missing.length ? `Add the school's ${missing.join(', ')}: they print on receipts, slips and certificates.` : `${profile?.name}, ${profile?.city}`,
        href: '/settings',
      },
      {
        key: 'session',
        title: 'Academic session',
        done: Boolean(sess),
        optional: false,
        detail: sess ? `${sess.name}: ${sess.start_date} to ${sess.end_date}` : 'Create the session and mark it active.',
        href: '/school-management/session-settings',
      },
      {
        key: 'classes',
        title: 'Classes and sections',
        done: withSections.length > 0,
        optional: false,
        detail: withSections.length ? `${plural(withSections.length, 'class', 'classes')}, ${plural(sectionCount, 'section')}` : 'Add your classes and their sections.',
        href: '/school-management/classes',
      },
      {
        key: 'subjects',
        title: 'Subjects for every class',
        done: withSections.length > 0 && noSubjects.length === 0,
        optional: false,
        detail: !withSections.length ? 'Add classes first.' : noSubjects.length ? `No subjects yet for ${names(noSubjects)}.` : 'Every class has its subjects.',
        href: '/academics/syllabus',
      },
      {
        key: 'staff',
        title: 'Staff',
        done: staff!.teachers > 0,
        optional: false,
        detail: staff!.total ? `${plural(staff!.total, 'staff member')}, ${plural(staff!.teachers, 'teacher')}` : 'Add staff one by one or import them from a spreadsheet.',
        href: '/hr/staff-management',
      },
      {
        key: 'logins',
        title: 'Staff logins',
        done: staff!.teachers > 0 && staff!.teacherLogins === staff!.teachers,
        optional: false,
        detail: !staff!.total
          ? 'Add staff first.'
          : `${staff!.logins} of ${staff!.total} staff can sign in` + (staff!.teachers > staff!.teacherLogins ? `; ${plural(staff!.teachers - staff!.teacherLogins, 'teacher')} still need a login to take attendance.` : '.'),
        href: '/access-control/permission',
      },
      {
        key: 'class-teachers',
        title: 'Class teachers',
        done: sectionCount > 0 && noClassTeacher.length === 0,
        optional: false,
        detail: !sectionCount ? 'Add classes first.' : noClassTeacher.length ? `No class teacher for ${names(noClassTeacher)}.` : 'Every section has a class teacher.',
        href: '/attendance/class-teachers',
      },
      {
        key: 'fees',
        title: 'Fee structure',
        done: feeTypes!.n > 0 && withSections.length > 0 && noFees.length === 0,
        optional: false,
        detail: !feeTypes!.n ? 'Add fee types (tuition, admission…), then the amount for each class.' : noFees.length ? `No fee set for ${names(noFees)}.` : 'Every class has its fees.',
        href: '/fee-management/fee-structure',
      },
      {
        key: 'students',
        title: 'Students',
        done: students!.n > 0,
        optional: false,
        detail: students!.n ? `${plural(students!.n, 'student')} in this session` : 'Admit students one by one or import a spreadsheet (Bulk Edit › Bulk Admission).',
        href: '/student-management/bulk-edit',
      },
      {
        key: 'opening',
        title: 'Opening cash and bank',
        done: Boolean(opening),
        optional: false,
        detail: opening ? `Cash ₹${Number(opening.cash).toLocaleString('en-IN')}, bank ₹${Number(opening.bank).toLocaleString('en-IN')}` : 'Enter the money in hand on the first day so the day book balances.',
        href: '/ledger-account/ledger-report',
      },
      {
        key: 'timetable',
        title: 'Timetable',
        done: timetable!.bell && timetable!.slots > 0,
        optional: true,
        detail: !timetable!.bell ? 'Set the bell (periods and timings), then the class timetables.' : timetable!.slots ? `${plural(timetable!.slots, 'period')} planned` : 'Bell is set; fill the class timetables.',
        href: '/academics/timetable',
      },
      {
        key: 'messaging',
        title: 'SMS / WhatsApp gateway',
        done: Boolean(messaging && messaging.provider !== 'none'),
        optional: true,
        detail: messaging && messaging.provider !== 'none' ? 'Connected' : 'Connect your own gateway to send messages; until then they are only logged.',
        href: '/communication/text-sms',
      },
    ];
    const required = steps.filter((s) => !s.optional);
    const done = required.filter((s) => s.done).length;
    return { steps, done, total: required.length, ready: done === required.length };
  }
}
