import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { env } from '../../config/env.js';
import { AppError, NotFound, RuleViolation, Unauthenticated } from '../../common/errors/app-error.js';
import { hashPassword, hashTemporaryPassword, randomToken, sha256, verifyPassword } from '../../common/utils/crypto.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { TokenService } from '../../core/security/token.service.js';
import { School } from '../platform/entities/school.entity.js';
import { SchoolImage } from '../platform/entities/school-image.entity.js';
import { ParentAccount, ParentChild, ParentRefreshToken } from './entities/parent.entities.js';
import { PARENT_REFRESH_DAYS } from './parent.cookies.js';
import { appName, groupFamilies, normalizeMobile, normalizeTemporaryPassword, temporaryPassword } from './parents.rules.js';
import type { ParentChangePasswordInput, ParentListQuery, ParentLoginInput } from './parents.schemas.js';

interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

interface SignedIn {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

interface StudentRow {
  id: string;
  mobile: string | null;
  name: string;
  father_name: string | null;
  mother_name: string | null;
  admission_no: string;
  class_label: string | null;
  section: string | null;
}

/** One family on a printed slip: who, which children, and the one-time password (shown once, never stored). */
export interface IssuedLogin {
  id: string;
  mobile: string;
  name: string;
  children: string[];
  tempPassword: string;
}

const PAGE_SIZE = 50;
const LIVE_STUDENT = `s.deleted_at IS NULL AND s.status IN ('Active', 'Suspended')`;

/** Parent app sign-in (public routes, ParentGuard) and the office's parent login tools (staff routes). */
@Injectable()
export class ParentsService {
  constructor(
    @InjectRepository(ParentAccount) private readonly parents: Repository<ParentAccount>,
    @InjectRepository(ParentRefreshToken) private readonly refreshTokens: Repository<ParentRefreshToken>,
    @InjectRepository(School) private readonly schools: Repository<School>,
    @InjectRepository(SchoolImage) private readonly images: Repository<SchoolImage>,
    private readonly tokens: TokenService,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  // ---- parent app: public --------------------------------------------------------------------

  private async schoolByCode(code: string) {
    const school = await this.schools.createQueryBuilder('s').where('lower(s.code) = lower(:code)', { code }).getOne();
    if (!school || school.status !== 'active') throw NotFound('School');
    return school;
  }

  private async hasLogo(schoolId: string): Promise<boolean> {
    return this.images.exists({ where: { schoolId, kind: 'logo' } });
  }

  /** The school logo (Settings › School Profile), for the sign-in page and the app icon. Logos are not private. */
  async logo(code: string) {
    const school = await this.schoolByCode(code);
    const img = await this.images.createQueryBuilder('i').addSelect('i.data').where('i.schoolId = :sid AND i.kind = :kind', { sid: school.id, kind: 'logo' }).getOne();
    if (!img) throw NotFound('Logo');
    return img;
  }

  /** What the sign-in page and the installed app show: the school's name, short name and logo. */
  async brand(code: string) {
    const s = await this.schoolByCode(code);
    return { code: s.code, name: s.name, shortName: appName(s.parentAppName || s.shortName, s.name), hasLogo: await this.hasLogo(s.id), city: s.city };
  }

  /** Mobile + password at one school. A wrong number and a wrong password get the same answer. */
  async login(code: string, input: ParentLoginInput, client: ClientInfo): Promise<SignedIn & { mustChangePassword: boolean }> {
    const school = await this.schoolByCode(code);
    const mobile = normalizeMobile(input.mobile);
    const parent = mobile
      ? await this.parents.createQueryBuilder('p').addSelect('p.passwordHash').where('p.schoolId = :sid AND p.mobile = :mobile', { sid: school.id, mobile }).getOne()
      : null;

    if (parent?.lockedUntil && parent.lockedUntil > new Date()) {
      throw new AppError(HttpStatus.LOCKED, 'ACCOUNT_LOCKED', 'Too many wrong tries. Try again in a few minutes.');
    }
    // A temporary password is checked as typed off the slip: case, spaces and dashes do not matter.
    const typed = parent?.mustChangePassword ? normalizeTemporaryPassword(input.password) : input.password;
    const ok = await verifyPassword(typed, parent?.passwordHash);
    if (!parent || !ok || !parent.active) {
      if (parent) await this.recordFailure(parent);
      await this.audit.record('parent.login_failed', 'parent', parent?.id ?? null, { mobile: mobile ?? 'invalid' }, school.id);
      throw Unauthenticated(parent && ok && !parent.active ? 'This sign-in is blocked. Contact the school office.' : 'Mobile number or password is incorrect', 'INVALID_CREDENTIALS');
    }
    await this.parents.update(parent.id, { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() });
    await this.audit.record('parent.login', 'parent', parent.id, {}, school.id);
    const signed = await this.issue(this.refreshTokens, parent, newId(), client);
    return { ...signed, mustChangePassword: parent.mustChangePassword };
  }

  private async recordFailure(parent: ParentAccount) {
    const failures = parent.failedLogins + 1;
    const lock = failures >= env.LOGIN_MAX_FAILURES;
    await this.parents.update(parent.id, {
      failedLogins: lock ? 0 : failures,
      lockedUntil: lock ? new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60_000) : parent.lockedUntil,
    });
  }

  private async issue(repo: Repository<ParentRefreshToken>, parent: Pick<ParentAccount, 'id' | 'schoolId'>, familyId: string, client: ClientInfo): Promise<SignedIn> {
    const refreshToken = randomToken();
    await repo.insert({
      id: newId(),
      parentId: parent.id,
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + PARENT_REFRESH_DAYS * 86_400_000),
      usedAt: null,
      revokedAt: null,
      ip: client.ip?.slice(0, 64) ?? null,
      userAgent: client.userAgent?.slice(0, 255) ?? null,
    });
    return { ...this.tokens.signParent({ sub: parent.id, tid: parent.schoolId }), refreshToken };
  }

  /** Rotates the refresh token. Reusing a spent one revokes that sign-in (someone copied it). */
  async refresh(code: string, token: string | undefined, client: ClientInfo): Promise<SignedIn & { mustChangePassword: boolean }> {
    if (!token) throw Unauthenticated();
    const school = await this.schoolByCode(code);
    let reused: string | null = null;
    const result = await this.tx.run(async (m) => {
      const repo = m.getRepository(ParentRefreshToken);
      const row = await repo.createQueryBuilder('t').setLock('pessimistic_write').where('t.tokenHash = :h', { h: sha256(token) }).getOne();
      if (!row || row.revokedAt || row.expiresAt < new Date()) throw Unauthenticated();
      if (row.usedAt) {
        reused = row.familyId;
        return null;
      }
      await repo.update(row.id, { usedAt: new Date() });
      const parent = await m.getRepository(ParentAccount).findOne({ where: { id: row.parentId, schoolId: school.id } });
      if (!parent || !parent.active) throw Unauthenticated();
      return { ...(await this.issue(repo, parent, row.familyId, client)), mustChangePassword: parent.mustChangePassword };
    });
    if (reused) {
      await this.refreshTokens.update({ familyId: reused, revokedAt: IsNull() }, { revokedAt: new Date() });
      await this.audit.record('parent.refresh_reuse', 'parent', null, { familyId: reused }, school.id);
    }
    if (!result) throw Unauthenticated();
    return result;
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const row = await this.refreshTokens.findOne({ where: { tokenHash: sha256(token) } });
    if (row) await this.refreshTokens.update({ familyId: row.familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  // ---- parent app: signed in -----------------------------------------------------------------

  private parentId(): string {
    const id = RequestContext.get()?.parentId;
    if (!id) throw Unauthenticated();
    return id;
  }

  /** The parent, their school, and the children linked to their number, with this year's class. */
  async me() {
    const schoolId = RequestContext.schoolId();
    const parent = await this.parents.findOneOrFail({ where: { id: this.parentId(), schoolId } });
    const school = await this.schools.findOneOrFail({ where: { id: schoolId } });
    const children = await this.tx.manager().query<Array<{ id: string; first_name: string; middle_name: string | null; last_name: string | null; admission_no: string; class_label: string | null; section: string | null; roll_no: number | null }>>(
      `SELECT s.id, s.first_name, s.middle_name, s.last_name, s.admission_no, c.name || '-' || c.stream AS class_label, e.section, e.roll_no
       FROM parent_children pc
       JOIN students s ON s.id = pc.student_id AND s.school_id = pc.school_id AND ${LIVE_STUDENT}
       LEFT JOIN academic_sessions ses ON ses.school_id = s.school_id AND ses.active
       LEFT JOIN enrolments e ON e.student_id = s.id AND e.session_id = ses.id AND e.deleted_at IS NULL
       LEFT JOIN classes c ON c.id = e.class_id
       WHERE pc.parent_id = $1 AND pc.school_id = $2
       ORDER BY c.sort_order NULLS LAST, s.first_name`,
      [parent.id, schoolId],
    );
    return {
      parent: { name: parent.name, mobile: parent.mobile, mustChangePassword: parent.mustChangePassword },
      school: { code: school.code, name: school.name, shortName: appName(school.parentAppName || school.shortName, school.name), hasLogo: await this.hasLogo(school.id), city: school.city, phone: school.phone },
      children: children.map((c) => ({ id: c.id, name: fullName(c.first_name, c.middle_name, c.last_name), admissionNo: c.admission_no, classLabel: c.class_label, section: c.section, rollNo: c.roll_no })),
    };
  }

  /** Replaces the temporary (or old) password; every other phone signs in again, this one stays signed in. */
  async changePassword(input: ParentChangePasswordInput, client: ClientInfo): Promise<SignedIn> {
    const schoolId = RequestContext.schoolId();
    const parent = await this.parents.createQueryBuilder('p').addSelect('p.passwordHash').where('p.id = :id AND p.schoolId = :sid', { id: this.parentId(), sid: schoolId }).getOneOrFail();
    const typed = parent.mustChangePassword ? normalizeTemporaryPassword(input.currentPassword) : input.currentPassword;
    if (!(await verifyPassword(typed, parent.passwordHash))) throw RuleViolation('Current password is incorrect');
    await this.parents.update(parent.id, { passwordHash: await hashPassword(input.newPassword), mustChangePassword: false });
    await this.refreshTokens.update({ parentId: parent.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.audit.record('parent.password_changed', 'parent', parent.id, {}, schoolId);
    return this.issue(this.refreshTokens, parent, newId(), client);
  }

  // ---- office tools --------------------------------------------------------------------------

  private async liveStudents(schoolId: string): Promise<StudentRow[]> {
    return this.tx.manager().query(
      `SELECT s.id, s.mobile, concat_ws(' ', s.first_name, s.middle_name, s.last_name) AS name, s.father_name, s.mother_name, s.admission_no,
              c.name || '-' || c.stream AS class_label, e.section
       FROM students s
       LEFT JOIN academic_sessions ses ON ses.school_id = s.school_id AND ses.active
       LEFT JOIN enrolments e ON e.student_id = s.id AND e.session_id = ses.id AND e.deleted_at IS NULL
       LEFT JOIN classes c ON c.id = e.class_id
       WHERE s.school_id = $1 AND ${LIVE_STUDENT}
       ORDER BY c.sort_order NULLS LAST, e.section, s.first_name`,
      [schoolId],
    );
  }

  private static childLabel(s: Pick<StudentRow, 'name' | 'class_label' | 'section'>) {
    return s.class_label ? `${s.name} (${s.class_label} ${s.section ?? ''})`.replace(' )', ')') : s.name;
  }

  /** Counts for the page header, the school's parent app address, and one page of family logins. */
  async overview(q: ParentListQuery) {
    const schoolId = RequestContext.schoolId();
    const school = await this.schools.findOneOrFail({ where: { id: schoolId } });
    const students = await this.liveStudents(schoolId);
    const { families, withoutMobile } = groupFamilies(students);
    const counts = (
      await this.tx.manager().query<Array<{ total: number; waiting: number; signed_in: number; blocked: number }>>(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE active AND must_change_password)::int AS waiting,
                COUNT(*) FILTER (WHERE active AND NOT must_change_password)::int AS signed_in,
                COUNT(*) FILTER (WHERE NOT active)::int AS blocked
         FROM parent_accounts WHERE school_id = $1 AND deleted_at IS NULL`,
        [schoolId],
      )
    )[0]!;
    const existing = new Set(
      (await this.tx.manager().query<Array<{ mobile: string }>>(`SELECT mobile FROM parent_accounts WHERE school_id = $1 AND deleted_at IS NULL`, [schoolId])).map((r) => r.mobile),
    );
    const linked = (await this.tx.manager().query<Array<{ n: number }>>(`SELECT COUNT(*)::int AS n FROM parent_children WHERE school_id = $1`, [schoolId]))[0]!.n;
    const pendingFamilies = [...families.keys()].filter((m) => !existing.has(m)).length;
    // Students whose number has a login but who are not linked to it yet (added since the last run).
    const studentsWithFamily = [...families.values()].reduce((a, f) => a + f.length, 0);

    const where = [`p.school_id = $1`, `p.deleted_at IS NULL`];
    const params: unknown[] = [schoolId];
    if (q.status === 'waiting') where.push('p.active AND p.must_change_password');
    if (q.status === 'signed-in') where.push('p.active AND NOT p.must_change_password');
    if (q.status === 'blocked') where.push('NOT p.active');
    if (q.search) {
      params.push(`%${q.search.toLowerCase()}%`);
      where.push(`(p.mobile LIKE $${params.length} OR lower(p.name) LIKE $${params.length} OR EXISTS (
        SELECT 1 FROM parent_children x JOIN students y ON y.id = x.student_id
        WHERE x.parent_id = p.id AND lower(concat_ws(' ', y.first_name, y.last_name)) LIKE $${params.length}))`);
    }
    const total = (await this.tx.manager().query<Array<{ n: number }>>(`SELECT COUNT(*)::int AS n FROM parent_accounts p WHERE ${where.join(' AND ')}`, params))[0]!.n;
    params.push(PAGE_SIZE, (q.page - 1) * PAGE_SIZE);
    const rows = await this.tx.manager().query<Array<{ id: string; mobile: string; name: string; active: boolean; must_change_password: boolean; last_login_at: Date | null; password_issued_at: Date | null; children: string[] | null }>>(
      `SELECT p.id, p.mobile, p.name, p.active, p.must_change_password, p.last_login_at, p.password_issued_at,
              (SELECT array_agg(concat_ws(' ', s.first_name, s.last_name) ORDER BY s.first_name)
               FROM parent_children pc JOIN students s ON s.id = pc.student_id AND ${LIVE_STUDENT}
               WHERE pc.parent_id = p.id) AS children
       FROM parent_accounts p WHERE ${where.join(' AND ')}
       ORDER BY p.name, p.mobile LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return {
      school: { code: school.code, shortName: appName(school.parentAppName || school.shortName, school.name), name: school.name, appName: school.parentAppName, schoolShortName: school.shortName },
      counts: { ...counts, signedIn: counts.signed_in, pendingFamilies, studentsWithoutMobile: withoutMobile.length, unlinkedStudents: Math.max(0, studentsWithFamily - linked) },
      total,
      page: q.page,
      pageSize: PAGE_SIZE,
      items: rows.map((r) => ({
        id: r.id,
        mobile: r.mobile,
        name: r.name,
        active: r.active,
        mustChangePassword: r.must_change_password,
        lastLoginAt: r.last_login_at,
        passwordIssuedAt: r.password_issued_at,
        children: r.children ?? [],
      })),
    };
  }

  /** Students the office must give a mobile number before their family can have a login. */
  async withoutMobile() {
    const { withoutMobile } = groupFamilies(await this.liveStudents(RequestContext.schoolId()));
    return withoutMobile.map((s) => ({ id: s.id, name: s.name, admissionNo: s.admission_no, classLabel: s.class_label, section: s.section, mobile: s.mobile }));
  }

  /**
   * "Create parent logins": one login per mobile number, linked to every student with that number.
   * Safe to run again: existing logins keep their password and only gain or lose children as the
   * student records changed; only numbers without a login get one, with a temporary password returned once.
   */
  async sync(): Promise<{ created: IssuedLogin[]; linked: number; unlinked: number; studentsWithoutMobile: number }> {
    const schoolId = RequestContext.schoolId();
    const { families, withoutMobile } = groupFamilies(await this.liveStudents(schoolId));
    // Passwords are generated and hashed before the transaction, so it stays short.
    const existingMobiles = new Set(
      (await this.tx.manager().query<Array<{ mobile: string }>>(`SELECT mobile FROM parent_accounts WHERE school_id = $1 AND deleted_at IS NULL`, [schoolId])).map((r) => r.mobile),
    );
    const fresh = [...families.entries()].filter(([mobile]) => !existingMobiles.has(mobile));
    const prepared: Array<IssuedLogin & { hash: string }> = [];
    for (let i = 0; i < fresh.length; i += 8) {
      prepared.push(
        ...(await Promise.all(
          fresh.slice(i, i + 8).map(async ([mobile, kids]) => {
            const tempPassword = temporaryPassword();
            const first = kids[0]!;
            const name = (first.father_name?.trim() || first.mother_name?.trim() || `Parent of ${first.name}`).slice(0, 120);
            return { id: newId(), mobile, name, children: kids.map((k) => ParentsService.childLabel(k)), tempPassword, hash: await hashTemporaryPassword(tempPassword) };
          }),
        )),
      );
    }

    return this.tx.run(async (m) => {
      // One run at a time per school, so two clicks cannot create a number twice.
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`parent-sync:${schoolId}`]);
      const now = new Date();
      const created: IssuedLogin[] = [];
      for (const p of prepared) {
        const inserted: Array<{ id: string }> = await m.query(
          `INSERT INTO parent_accounts (id, created_at, updated_at, school_id, mobile, name, password_hash, must_change_password, active, failed_logins, password_issued_at)
           VALUES ($1, now(), now(), $2, $3, $4, $5, true, true, 0, $6)
           ON CONFLICT (school_id, mobile) WHERE deleted_at IS NULL DO NOTHING RETURNING id`,
          [p.id, schoolId, p.mobile, p.name, p.hash, now],
        );
        if (inserted.length) created.push({ id: p.id, mobile: p.mobile, name: p.name, children: p.children, tempPassword: p.tempPassword });
      }
      const accounts: Array<{ id: string; mobile: string }> = await m.query(`SELECT id, mobile FROM parent_accounts WHERE school_id = $1 AND deleted_at IS NULL`, [schoolId]);
      const idOf = new Map(accounts.map((a) => [a.mobile, a.id]));
      const pairs: Array<[string, string]> = [];
      for (const [mobile, kids] of families) for (const k of kids) pairs.push([idOf.get(mobile)!, k.id]);
      const parentIds = pairs.map((p) => p[0]);
      const studentIds = pairs.map((p) => p[1]);
      const removed: unknown[] = await m.query(
        `DELETE FROM parent_children pc WHERE pc.school_id = $1
         AND NOT EXISTS (SELECT 1 FROM unnest($2::uuid[], $3::uuid[]) AS w(parent_id, student_id) WHERE w.parent_id = pc.parent_id AND w.student_id = pc.student_id)
         RETURNING pc.id`,
        [schoolId, parentIds, studentIds],
      );
      const added: unknown[] = await m.query(
        `INSERT INTO parent_children (id, created_at, updated_at, school_id, parent_id, student_id)
         SELECT gen_random_uuid(), now(), now(), $1, w.parent_id, w.student_id FROM unnest($2::uuid[], $3::uuid[]) AS w(parent_id, student_id)
         ON CONFLICT (parent_id, student_id) DO NOTHING RETURNING id`,
        [schoolId, parentIds, studentIds],
      );
      await this.audit.record('parent.sync', 'parent', null, { created: created.length, linked: added.length, unlinked: removed.length });
      return { created, linked: added.length, unlinked: removed.length, studentsWithoutMobile: withoutMobile.length };
    });
  }

  private async account(id: string) {
    const row = await this.parents.findOne({ where: { id, schoolId: RequestContext.schoolId() } });
    if (!row) throw NotFound('Parent login');
    return row;
  }

  private async childLabels(parentId: string): Promise<string[]> {
    const rows: Array<{ name: string; class_label: string | null; section: string | null }> = await this.tx.manager().query(
      `SELECT concat_ws(' ', s.first_name, s.middle_name, s.last_name) AS name, c.name || '-' || c.stream AS class_label, e.section
       FROM parent_children pc JOIN students s ON s.id = pc.student_id AND ${LIVE_STUDENT}
       LEFT JOIN academic_sessions ses ON ses.school_id = s.school_id AND ses.active
       LEFT JOIN enrolments e ON e.student_id = s.id AND e.session_id = ses.id AND e.deleted_at IS NULL
       LEFT JOIN classes c ON c.id = e.class_id
       WHERE pc.parent_id = $1 ORDER BY c.sort_order NULLS LAST, s.first_name`,
      [parentId],
    );
    return rows.map((r) => ParentsService.childLabel(r));
  }

  /** A new temporary password (shown once) for a parent who forgot theirs; their phones sign out. */
  async resetPassword(id: string): Promise<IssuedLogin> {
    const row = await this.account(id);
    const tempPassword = temporaryPassword();
    await this.parents.update(row.id, { passwordHash: await hashTemporaryPassword(tempPassword), mustChangePassword: true, failedLogins: 0, lockedUntil: null, passwordIssuedAt: new Date() });
    await this.refreshTokens.update({ parentId: row.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.audit.record('parent.password_reset', 'parent', row.id, { mobile: row.mobile });
    return { id: row.id, mobile: row.mobile, name: row.name, children: await this.childLabels(row.id), tempPassword };
  }

  /** Blocks or unblocks one family's sign-in. Blocking signs their phones out at once. */
  async setActive(id: string, active: boolean) {
    const row = await this.account(id);
    await this.parents.update(row.id, { active });
    if (!active) await this.refreshTokens.update({ parentId: row.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.audit.record(active ? 'parent.unblocked' : 'parent.blocked', 'parent', row.id, { mobile: row.mobile });
    return { id: row.id, active };
  }

  /** The name under the parent app icon on phones. Empty goes back to the Short Name. */
  async setAppName(name: string | null) {
    const schoolId = RequestContext.schoolId();
    const value = name?.trim() || null;
    await this.schools.update(schoolId, { parentAppName: value });
    await this.audit.record('parent.app-name', 'school', schoolId, { name: value });
    const school = await this.schools.findOneOrFail({ where: { id: schoolId } });
    return { appName: school.parentAppName, shortName: appName(school.parentAppName || school.shortName, school.name) };
  }
}
