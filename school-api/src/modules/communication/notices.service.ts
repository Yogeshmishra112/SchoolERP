import { Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { Forbidden, NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { newId } from '../../common/utils/id.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { localToday } from '../attendance/attendance.rules.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { AttachmentsService } from './attachments.service.js';
import type { NoticeInput, NoticeListQuery } from './communication.schemas.js';
import { Notice, NoticeRead } from './entities/communication.entities.js';

const AUDIENCE: Record<Notice['audience'], string> = { all: 'Whole school', staff: 'Staff', students: 'Students' };

/** The notice board: staff read it in the app, families get it by SMS/WhatsApp or on paper. */
@Injectable()
export class NoticesService {
  constructor(
    @InjectScoped(Notice) private readonly notices: ScopedRepository<Notice>,
    @InjectScoped(NoticeRead) private readonly reads: ScopedRepository<NoticeRead>,
    @InjectScoped(SchoolClass) private readonly classes: ScopedRepository<SchoolClass>,
    private readonly files: AttachmentsService,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  private canPost() {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has('communication.notice');
  }

  /** The person who posted it, or the admin or principal. */
  private canEdit(n: Notice) {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.role === 'admin' || a.role === 'principal' || (this.canPost() && n.createdByUserId === a.userId);
  }

  private status(n: Notice, today: string) {
    if (n.publishOn > today) return 'Scheduled' as const;
    if (n.expiresOn && n.expiresOn < today) return 'Expired' as const;
    return 'Live' as const;
  }

  private async views(rows: Notice[]) {
    const today = localToday();
    const ids = rows.map((r) => r.id);
    const userId = RequestContext.actor().userId;
    const m = this.notices.repo.manager;
    const [classes, files, readCounts, mine, logins, sends] = await Promise.all([
      this.classes.find({}),
      this.files.meta(rows.flatMap((r) => r.attachmentIds)),
      ids.length ? m.query<Array<{ notice_id: string; n: number }>>('SELECT notice_id, count(*)::int n FROM notice_reads WHERE notice_id = ANY($1::uuid[]) GROUP BY notice_id', [ids]) : [],
      ids.length ? this.reads.find({ where: { noticeId: In(ids), userId } }) : [],
      m.query<Array<{ n: number }>>('SELECT count(*)::int n FROM school_memberships WHERE school_id = $1 AND active = true', [RequestContext.schoolId()]),
      ids.length ? m.query<Array<{ notice_id: string; channel: string; n: number }>>('SELECT notice_id, channel, count(*)::int n FROM message_batches WHERE notice_id = ANY($1::uuid[]) AND deleted_at IS NULL GROUP BY notice_id, channel', [ids]) : [],
    ]);
    const className = new Map(classes.map((c) => [c.id, `${c.name}-${c.stream}`]));
    const readMap = new Map(readCounts.map((r) => [r.notice_id, r.n]));
    const mineSet = new Set(mine.map((r) => r.noticeId));
    return rows.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      category: n.category,
      audience: n.audience,
      classIds: n.classIds,
      audienceLabel: n.audience === 'students' && n.classIds.length ? `Students: ${n.classIds.map((c) => className.get(c) ?? '?').join(', ')}` : AUDIENCE[n.audience],
      publishOn: n.publishOn,
      expiresOn: n.expiresOn,
      pinned: n.pinned,
      status: this.status(n, today),
      attachments: n.attachmentIds.flatMap((id) => files.get(id) ?? []),
      createdByName: n.createdByName,
      createdAt: n.createdAt,
      read: mineSet.has(n.id),
      reads: readMap.get(n.id) ?? 0,
      /** Logins who could read it in the app; a notice only for students has none. */
      readers: n.audience === 'students' ? null : (logins[0]?.n ?? 0),
      sentBy: sends.filter((s) => s.notice_id === n.id).map((s) => s.channel),
      canEdit: this.canEdit(n),
    }));
  }

  async list(q: NoticeListQuery) {
    if (q.view === 'all' && !this.canPost()) throw Forbidden('You cannot see every notice');
    const today = localToday();
    let rows = await this.notices.find({ order: { pinned: 'DESC', publishOn: 'DESC', createdAt: 'DESC' }, take: 500 });
    if (q.view === 'board') rows = rows.filter((n) => this.status(n, today) === 'Live');
    const items = await this.views(rows.slice(0, q.limit));
    return { canPost: this.canPost(), unread: q.view === 'board' ? items.filter((i) => !i.read).length : undefined, items };
  }

  /** One notice; opening a live one marks it read for me. */
  async get(id: string) {
    const n = await this.notices.get(id);
    const live = this.status(n, localToday()) === 'Live';
    if (!live && !this.canPost()) throw NotFound('Notice');
    if (live) {
      await this.reads.repo.manager.query(
        `INSERT INTO notice_reads (id, school_id, notice_id, user_id) VALUES ($1, $2, $3, $4) ON CONFLICT (notice_id, user_id) DO NOTHING`,
        [newId(), RequestContext.schoolId(), id, RequestContext.actor().userId],
      );
    }
    return (await this.views([n]))[0]!;
  }

  private async checkClasses(ids: string[]) {
    if (!ids.length) return;
    const found = await this.classes.find({ where: { id: In(ids) } });
    if (found.length !== new Set(ids).size) throw RuleViolation('One of the classes was not found');
  }

  async create(input: NoticeInput) {
    if (!this.canPost()) throw Forbidden('You cannot post notices');
    await this.checkClasses(input.classIds);
    const a = RequestContext.actor();
    const id = newId();
    await this.tx.run(async () => {
      await this.notices.save(this.notices.create({ ...input, id, createdByUserId: a.userId, createdByName: a.name }));
      await this.files.claim(input.attachmentIds, 'notice', id);
      await this.audit.record('create', 'Notice', id, { title: input.title, audience: input.audience });
    });
    return this.get(id);
  }

  async update(id: string, input: NoticeInput) {
    const n = await this.notices.get(id);
    if (!this.canEdit(n)) throw Forbidden('Only the person who posted it, or the admin or principal, can change this notice');
    await this.checkClasses(input.classIds);
    await this.tx.run(async () => {
      Object.assign(n, input);
      await this.notices.save(n);
      await this.files.claim(input.attachmentIds, 'notice', id);
      await this.audit.record('update', 'Notice', id, { title: input.title });
    });
    return this.get(id);
  }

  async remove(id: string) {
    const n = await this.notices.get(id);
    if (!this.canEdit(n)) throw Forbidden('Only the person who posted it, or the admin or principal, can delete this notice');
    await this.notices.softRemove(id);
    await this.audit.record('delete', 'Notice', id, { title: n.title });
  }
}
