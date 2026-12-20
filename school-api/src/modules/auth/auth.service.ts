import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { env } from '../../config/env.js';
import { ALL_PERMISSIONS } from '../../common/auth/permissions.js';
import { AppError, Unauthenticated } from '../../common/errors/app-error.js';
import { hashPassword, randomToken, sha256, verifyPassword } from '../../common/utils/crypto.js';
import { newId } from '../../common/utils/id.js';
import { normalizeLogin } from '../../common/utils/strings.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { TokenService } from '../../core/security/token.service.js';
import { School } from '../platform/entities/school.entity.js';
import { Plan } from '../platform/entities/plan.entity.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import type { ChangePasswordInput, LoginInput } from './auth.schemas.js';
import { Membership } from './entities/membership.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { User } from './entities/user.entity.js';
import { subscriptionState } from '../platform/platform.rules.js';

export interface SignedIn {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
}

interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Membership) private readonly memberships: Repository<Membership>,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
    @InjectRepository(School) private readonly schools: Repository<School>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(AcademicSession) private readonly sessions: Repository<AcademicSession>,
    private readonly tokens: TokenService,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  /** Email or mobile + password, with per-account lockout after repeated failures. */
  async login(input: LoginInput, client: ClientInfo): Promise<SignedIn & { schoolId: string | null }> {
    const { email, mobile } = normalizeLogin(input.login);
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where(email ? 'lower(u.email) = :v' : 'u.mobile = :v', { v: email ?? mobile })
      .getOne();

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw new AppError(HttpStatus.LOCKED, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in a few minutes.');
    }

    // Always run the hash check, so an unknown login costs the same time as a wrong password.
    const ok = await verifyPassword(input.password, user?.passwordHash);
    if (!user || !ok || !user.active) {
      if (user) await this.recordFailure(user);
      await this.audit.record('auth.login_failed', 'user', user?.id ?? null, { login: email ?? mobile }, null);
      throw Unauthenticated('Email/mobile or password is incorrect', 'INVALID_CREDENTIALS');
    }

    await this.users.update(user.id, { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() });

    // A user with exactly one school goes straight in.
    let schoolId: string | null = null;
    if (!user.isSuperAdmin) {
      const seats = await this.memberships.find({ where: { userId: user.id, active: true }, select: { schoolId: true } });
      if (seats.length === 1) schoolId = seats[0]!.schoolId;
    }

    const signed = await this.issue(user, schoolId, newId(), client);
    await this.audit.record('auth.login', 'user', user.id, {}, schoolId);
    return { ...signed, schoolId };
  }

  private async recordFailure(user: User) {
    const failures = user.failedLogins + 1;
    const lock = failures >= env.LOGIN_MAX_FAILURES;
    await this.users.update(user.id, {
      failedLogins: lock ? 0 : failures,
      lockedUntil: lock ? new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60_000) : user.lockedUntil,
    });
  }

  /** Issues an access token and a new refresh token in the given family. */
  private issue(user: Pick<User, 'id' | 'isSuperAdmin'>, schoolId: string | null, familyId: string, client: ClientInfo): Promise<SignedIn> {
    return this.issueWith(this.refreshTokens, user, schoolId, familyId, client);
  }

  /** Rotates the refresh token. Reusing a spent token revokes the whole family (theft). */
  async refresh(token: string | undefined, client: ClientInfo): Promise<SignedIn & { schoolId: string | null }> {
    if (!token) throw Unauthenticated();
    // Reuse is detected inside the transaction but the family is revoked after it, so the
    // revocation is not rolled back by the error that follows.
    let reusedFamily: { familyId: string; userId: string } | null = null;
    const result = await this.tx.run(async (m) => {
      const row = await m
        .getRepository(RefreshToken)
        .createQueryBuilder('t')
        .setLock('pessimistic_write')
        .where('t.tokenHash = :h', { h: sha256(token) })
        .getOne();
      if (!row || row.revokedAt || row.expiresAt < new Date()) throw Unauthenticated();
      if (row.usedAt) {
        reusedFamily = { familyId: row.familyId, userId: row.userId };
        return null;
      }
      await m.getRepository(RefreshToken).update(row.id, { usedAt: new Date() });

      const user = await m.getRepository(User).findOne({ where: { id: row.userId }, select: { id: true, active: true, isSuperAdmin: true } });
      if (!user || !user.active) throw Unauthenticated();

      let schoolId = row.schoolId;
      if (schoolId) {
        const seat = await m.getRepository(Membership).findOne({ where: { userId: user.id, schoolId, active: true } });
        if (!seat) schoolId = null;
      }
      const signed = await this.issueWith(m.getRepository(RefreshToken), user, schoolId, row.familyId, client);
      return { ...signed, schoolId };
    });
    if (reusedFamily) {
      const { familyId, userId } = reusedFamily as { familyId: string; userId: string };
      await this.refreshTokens.update({ familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
      await this.audit.record('auth.refresh_reuse', 'user', userId, { familyId }, null);
    }
    if (!result) throw Unauthenticated();
    return result;
  }

  private async issueWith(repo: Repository<RefreshToken>, user: Pick<User, 'id' | 'isSuperAdmin'>, schoolId: string | null, familyId: string, client: ClientInfo) {
    const refreshToken = randomToken();
    await repo.insert({
      id: newId(),
      userId: user.id,
      familyId,
      tokenHash: sha256(refreshToken),
      schoolId,
      expiresAt: new Date(Date.now() + env.REFRESH_TTL_DAYS * 86_400_000),
      usedAt: null,
      revokedAt: null,
      ip: client.ip?.slice(0, 64) ?? null,
      userAgent: client.userAgent?.slice(0, 255) ?? null,
    });
    const access = this.tokens.sign({ sub: user.id, ...(schoolId ? { tid: schoolId } : {}), ...(user.isSuperAdmin ? { sa: true } : {}) });
    return { ...access, refreshToken };
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const row = await this.refreshTokens.findOne({ where: { tokenHash: sha256(token) } });
    if (row) await this.refreshTokens.update({ familyId: row.familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  /** Switches the sign-in to one school: a new access token and refresh family carrying `tid`. */
  async selectSchool(schoolId: string, currentRefresh: string | undefined, client: ClientInfo): Promise<SignedIn> {
    const actor = RequestContext.actor();
    if (actor.isSuperAdmin) throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'The super admin does not open schools');
    const seat = await this.memberships.findOne({ where: { userId: actor.userId, schoolId, active: true } });
    const school = seat ? await this.schools.findOne({ where: { id: schoolId } }) : null;
    if (!seat || !school) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'School not found');
    if (school.status !== 'active') throw new AppError(HttpStatus.FORBIDDEN, 'SCHOOL_SUSPENDED', `${school.name} is ${school.status}. Contact SchoolERP support.`);

    await this.logout(currentRefresh);
    await this.memberships.update(seat.id, { lastUsedAt: new Date() });
    const user = { id: actor.userId, isSuperAdmin: false };
    return this.issue(user, schoolId, newId(), client);
  }

  /** Everything the UI needs after sign-in or reload. */
  async me() {
    const ctx = RequestContext.require();
    const actor = RequestContext.actor();
    const user = await this.users.findOneOrFail({ where: { id: actor.userId } });
    const base = {
      user: { id: user.id, name: user.name, email: user.email, mobile: user.mobile, mustChangePassword: user.mustChangePassword },
      isSuperAdmin: user.isSuperAdmin,
    };
    if (user.isSuperAdmin || !ctx.schoolId) return { ...base, role: user.isSuperAdmin ? 'super_admin' : null, permissions: user.isSuperAdmin ? ALL_PERMISSIONS : [], school: null, sessions: [], sessionId: null };

    const [school, sessions] = await Promise.all([
      this.schools.findOneOrFail({ where: { id: ctx.schoolId }, relations: { plan: true } }),
      this.sessions.find({ where: { schoolId: ctx.schoolId }, order: { startDate: 'DESC' } }),
    ]);
    return {
      ...base,
      role: actor.role,
      permissions: [...actor.permissions],
      /** The signed-in person's staff record here, for My profile and their photo; null for logins without one. */
      staffId: actor.staffId,
      school: {
        id: school.id,
        name: school.name,
        address: [school.address, school.city, school.state, school.pincode].filter(Boolean).join(', '),
        city: school.city,
        board: school.board,
        logoUrl: school.logoUrl,
        status: school.status,
        studentLimit: school.studentLimit,
        planName: school.plan?.name ?? null,
        subscriptionEnd: school.subscriptionEnd,
        subscription: subscriptionState(school.subscriptionEnd),
      },
      sessions: sessions.map((s) => ({ id: s.id, name: s.name, startDate: s.startDate, endDate: s.endDate, active: s.active })),
      sessionId: ctx.sessionId,
    };
  }

  /** "Select institute": every school the user belongs to, with its live status. */
  async mySchools() {
    const actor = RequestContext.actor();
    if (actor.isSuperAdmin) return [];
    const seats = await this.memberships.find({ where: { userId: actor.userId, active: true } });
    if (!seats.length) return [];
    const schools = await this.schools.find({ where: seats.map((s) => ({ id: s.schoolId })) });
    const sessions = await this.sessions.find({ where: seats.map((s) => ({ schoolId: s.schoolId, active: true })) });
    return seats
      .map((seat) => {
        const school = schools.find((s) => s.id === seat.schoolId);
        if (!school) return null;
        return {
          id: school.id,
          name: school.name,
          address: [school.address, school.city, school.state].filter(Boolean).join(', '),
          role: seat.role,
          activeSession: sessions.find((s) => s.schoolId === school.id)?.name ?? null,
          status: school.status,
          subscription: subscriptionState(school.subscriptionEnd),
        };
      })
      .filter(Boolean);
  }

  async changePassword(input: ChangePasswordInput) {
    const actor = RequestContext.actor();
    const user = await this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id: actor.userId }).getOneOrFail();
    if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'BUSINESS_RULE', 'Current password is incorrect');
    }
    await this.users.update(user.id, { passwordHash: await hashPassword(input.newPassword), mustChangePassword: false });
    // Every other device signs in again.
    await this.refreshTokens.update({ userId: user.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.audit.record('auth.password_changed', 'user', user.id, {}, null);
  }

}
