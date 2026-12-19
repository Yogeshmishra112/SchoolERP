import { Injectable, Logger } from '@nestjs/common';
import { Forbidden, NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { newId } from '../../common/utils/id.js';
import { fullName } from '../../common/utils/strings.js';
import { isProd } from '../../config/env.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { dedupe, e164, personalize, pool, sign, smsParts, webhookHostProblem, webhookUrlProblem } from './communication.rules.js';
import type { Audience, BatchListQuery, SendInput, SettingsInput, TestSendInput } from './communication.schemas.js';
import { Message, MessageBatch, MessagingSettings, type Channel, type MessageStatus } from './entities/communication.entities.js';

type Recipient = { studentId: string | null; staffId: string | null; toName: string; mobile: string; vars: Record<string, string | null> };
type Outgoing = Recipient & { body: string };
type Result = { status: MessageStatus; error: string | null };

const MAX_RECIPIENTS = 5000;
const PERMISSION: Record<Channel, 'communication.sms' | 'communication.whatsapp'> = { SMS: 'communication.sms', WhatsApp: 'communication.whatsapp' };

/**
 * SMS and WhatsApp. The school's own gateway sits behind a signed webhook (one POST per message);
 * with no gateway set up, messages are still logged as "Not sent" so the office can see who to call.
 */
@Injectable()
export class MessagingService {
  private readonly log = new Logger('Messaging');

  constructor(
    @InjectScoped(MessagingSettings) private readonly settingsRepo: ScopedRepository<MessagingSettings>,
    @InjectScoped(MessageBatch) private readonly batches: ScopedRepository<MessageBatch>,
    @InjectScoped(Message) private readonly messages: ScopedRepository<Message>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  private can(p: string) {
    const a = RequestContext.actor();
    return a.isSuperAdmin || a.permissions.has(p as never);
  }

  requireChannel(channel: Channel) {
    if (!this.can(PERMISSION[channel])) throw Forbidden(`You cannot send ${channel} messages`);
  }

  private requireSettings() {
    if (!this.can('settings.manage')) throw Forbidden('Only the admin can set up the SMS/WhatsApp gateway');
  }

  private q<T = Record<string, unknown>>(sql: string, params: unknown[]): Promise<T[]> {
    return this.batches.repo.manager.query(sql, params);
  }

  // ---- settings ------------------------------------------------------------------------------------

  /** The school's gateway settings; the secret only when sending or checking it is set. */
  private async loadSettings(withSecret = false) {
    const row = await this.settingsRepo.findOne({});
    if (row) {
      row.webhookSecret = null;
      if (withSecret) {
        const [s] = await this.q<{ webhook_secret: string | null }>('SELECT webhook_secret FROM messaging_settings WHERE id = $1', [row.id]);
        row.webhookSecret = s?.webhook_secret ?? null;
      }
    }
    return row;
  }

  async settings() {
    if (!this.can('communication.sms') && !this.can('communication.whatsapp') && !this.can('settings.manage')) throw Forbidden();
    const row = await this.loadSettings(true);
    return {
      provider: row?.provider ?? 'none',
      webhookUrl: row?.webhookUrl ?? null,
      hasSecret: !!row?.webhookSecret,
      smsSender: row?.smsSender ?? null,
      smsEnabled: row?.smsEnabled ?? true,
      whatsappEnabled: row?.whatsappEnabled ?? true,
      canEdit: this.can('settings.manage'),
    };
  }

  async saveSettings(input: SettingsInput) {
    this.requireSettings();
    if (input.provider === 'webhook') {
      const problem = webhookUrlProblem(input.webhookUrl!, isProd) ?? (await webhookHostProblem(input.webhookUrl!, isProd));
      if (problem) throw RuleViolation(problem, [{ path: 'webhookUrl', message: problem }]);
    }
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`messaging-settings:${RequestContext.schoolId()}`]);
      const existing = await this.loadSettings();
      const patch: Partial<MessagingSettings> = {
        provider: input.provider,
        webhookUrl: input.webhookUrl,
        smsSender: input.smsSender,
        smsEnabled: input.smsEnabled,
        whatsappEnabled: input.whatsappEnabled,
        ...(input.webhookSecret !== undefined ? { webhookSecret: input.webhookSecret } : {}),
      };
      if (existing) await m.getRepository(MessagingSettings).update({ id: existing.id }, patch);
      else await m.getRepository(MessagingSettings).insert({ id: newId(), schoolId: RequestContext.schoolId(), webhookSecret: null, ...patch });
      await this.audit.record('messaging.settings', 'MessagingSettings', null, { provider: input.provider, secretChanged: input.webhookSecret !== undefined });
    });
    return this.settings();
  }

  // ---- recipients ----------------------------------------------------------------------------------

  private async schoolName() {
    const [r] = await this.q<{ name: string }>('SELECT name FROM schools WHERE id = $1', [RequestContext.schoolId()]);
    return r?.name ?? '';
  }

  /** Students' families or staff, with what {name}, {class}, {father} fill in as. */
  async recipients(audience: Audience): Promise<{ label: string; rows: Recipient[] }> {
    const schoolId = RequestContext.schoolId();
    if (audience.type === 'staff') {
      const rows = await this.q<{ id: string; first_name: string; middle_name: string | null; last_name: string | null; mobile: string }>(
        'SELECT id, first_name, middle_name, last_name, mobile FROM staff WHERE school_id = $1 AND deleted_at IS NULL AND active = true ORDER BY first_name',
        [schoolId],
      );
      return {
        label: 'All staff',
        rows: rows.map((r) => {
          const name = fullName(r.first_name, r.middle_name, r.last_name);
          return { studentId: null, staffId: r.id, toName: name, mobile: r.mobile, vars: { name, class: null, father: null } };
        }),
      };
    }
    const params: unknown[] = [schoolId, RequestContext.sessionId()];
    let filter = '';
    let label = 'Whole school';
    if (audience.type === 'students' && audience.classes.length) {
      const parts = audience.classes.map((c) => {
        params.push(c.classId, c.section);
        return `(e.class_id = $${params.length - 1} AND ($${params.length}::text IS NULL OR e.section = $${params.length}))`;
      });
      filter = `AND (${parts.join(' OR ')})`;
    } else if (audience.type === 'absent') {
      params.push(audience.date);
      filter = `AND EXISTS (SELECT 1 FROM attendance_marks m WHERE m.school_id = e.school_id AND m.session_id = e.session_id AND m.student_id = e.student_id AND m.date = $${params.length} AND m.status = 'A' AND m.deleted_at IS NULL)`;
      label = `Absent on ${audience.date}`;
    } else if (audience.type === 'selected') {
      params.push(audience.studentIds);
      filter = `AND e.student_id = ANY($${params.length}::uuid[])`;
      label = audience.studentIds.length === 1 ? '1 student' : `${audience.studentIds.length} students`;
    }
    const rows = await this.q<{ id: string; first_name: string; middle_name: string | null; last_name: string | null; father_name: string | null; mobile: string; cname: string; stream: string; section: string }>(
      `SELECT s.id, s.first_name, s.middle_name, s.last_name, s.father_name, s.mobile, c.name AS cname, c.stream, e.section
         FROM enrolments e
         JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL AND s.status = 'Active'
         JOIN classes c ON c.id = e.class_id
        WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL ${filter}
        ORDER BY c.sort_order, e.section, s.first_name`,
      params,
    );
    if (audience.type === 'students' && audience.classes.length) {
      const names = [...new Map(rows.map((r) => [`${r.cname}-${r.stream}`, true])).keys()];
      label = audience.classes.length === 1 && audience.classes[0]!.section && names[0] ? `${names[0]} ${audience.classes[0]!.section}` : names.join(', ').slice(0, 160) || 'No students';
    }
    return {
      label,
      rows: rows.map((r) => {
        const name = fullName(r.first_name, r.middle_name, r.last_name);
        return { studentId: r.id, staffId: null, toName: name, mobile: r.mobile, vars: { name, class: `${r.cname}-${r.stream} ${r.section}`, father: r.father_name } };
      }),
    };
  }

/** `extra` adds per-student placeholders (a fee reminder's {due}), keyed by student id. */
  private async build(input: SendInput, extra?: Map<string, Record<string, string>>): Promise<{ label: string; out: Outgoing[] }> {
    const school = await this.schoolName();
    const { label, rows } = await this.recipients(input.audience);
    const out = dedupe(
      rows
        .filter((r) => /^[6-9]\d{9}$/.test(r.mobile ?? ''))
        .map((r) => ({ ...r, body: personalize(input.body, { ...r.vars, ...(r.studentId ? extra?.get(r.studentId) : undefined), school }) })),
    );
    return { label, out };
  }

  /** Who it would go to and how the first messages read, without sending. */
  async preview(input: SendInput, extra?: Map<string, Record<string, string>>) {
    this.requireChannel(input.channel);
    const [settings, { label, out }] = await Promise.all([this.settings(), this.build(input, extra)]);
    const longest = out.reduce((m, o) => (o.body.length > m.length ? o.body : m), out[0]?.body ?? input.body);
    return {
      audienceLabel: label,
      total: out.length,
      sample: out.slice(0, 3).map((o) => ({ toName: o.toName, mobile: o.mobile, body: o.body })),
      sms: smsParts(longest),
      provider: settings.provider,
      tooMany: out.length > MAX_RECIPIENTS,
    };
  }

  // ---- sending -------------------------------------------------------------------------------------

  private async deliver(channel: Channel, msgs: Array<{ id: string; mobile: string; body: string }>): Promise<Result[]> {
    const settings = await this.loadSettings(true);
    if (!settings || settings.provider === 'none') return msgs.map(() => ({ status: 'Not sent', error: 'No SMS/WhatsApp gateway is set up' }));
    if ((channel === 'SMS' && !settings.smsEnabled) || (channel === 'WhatsApp' && !settings.whatsappEnabled)) throw RuleViolation(`${channel} is turned off in the gateway settings`);
    const problem = webhookUrlProblem(settings.webhookUrl ?? '', isProd) ?? (await webhookHostProblem(settings.webhookUrl ?? '', isProd));
    if (problem) throw RuleViolation(problem);
    const school = RequestContext.schoolId();
    return pool(msgs, 8, async (m): Promise<Result> => {
      const payload = JSON.stringify({ event: 'message', id: m.id, school, channel, to: e164(m.mobile), sender: channel === 'SMS' ? settings.smsSender : null, body: m.body });
      try {
        const res = await fetch(settings.webhookUrl!, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(settings.webhookSecret ? { 'x-signature': sign(settings.webhookSecret, payload) } : {}) },
          body: payload,
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) return { status: 'Sent', error: null };
        return { status: 'Failed', error: `Gateway answered ${res.status} ${res.statusText}`.slice(0, 300) };
      } catch (e) {
        const msg = e instanceof Error ? (e.name === 'TimeoutError' ? 'Gateway did not answer in 8 seconds' : e.message) : String(e);
        this.log.warn(`Webhook failed: ${msg}`);
        return { status: 'Failed', error: msg.slice(0, 300) };
      }
    });
  }

  async send(input: SendInput, extra?: Map<string, Record<string, string>>, audienceLabel?: string) {
    this.requireChannel(input.channel);
    const built = await this.build(input, extra);
    const out = built.out;
    const label = audienceLabel ?? built.label;
    if (!out.length) throw RuleViolation('Nobody to send to: no one in this group has a mobile number');
    if (out.length > MAX_RECIPIENTS) throw RuleViolation(`That is ${out.length} people; send to at most ${MAX_RECIPIENTS} at a time`);
    const settings = await this.loadSettings();
    const ids = out.map(() => newId());
    const results = await this.deliver(input.channel, out.map((o, i) => ({ id: ids[i]!, mobile: o.mobile, body: o.body })));
    const count = (s: MessageStatus) => results.filter((r) => r.status === s).length;
    const batchId = newId();
    await this.tx.run(async () => {
      await this.batches.save(
        this.batches.create({
          id: batchId,
          channel: input.channel,
          audienceLabel: label,
          body: input.body,
          noticeId: input.noticeId ?? null,
          total: out.length,
          sent: count('Sent'),
          failed: count('Failed'),
          notSent: count('Not sent'),
          provider: settings?.provider ?? 'none',
          createdByName: RequestContext.actor().name,
        }),
      );
      await this.messages.saveMany(
        out.map((o, i) => this.messages.create({ id: ids[i]!, batchId, studentId: o.studentId, staffId: o.staffId, toName: o.toName.slice(0, 160), mobile: o.mobile, body: o.body, status: results[i]!.status, error: results[i]!.error })),
      );
      await this.audit.record('messaging.send', 'MessageBatch', batchId, { channel: input.channel, total: out.length, audience: label });
    });
    return this.batch(batchId);
  }

  /** Tries the failed messages of a send once more. */
  async retry(batchId: string) {
    const batch = await this.batches.get(batchId);
    this.requireChannel(batch.channel);
    const failed = await this.messages.find({ where: { batchId, status: 'Failed' } });
    if (!failed.length) throw RuleViolation('Nothing failed in this send');
    const results = await this.deliver(batch.channel, failed);
    await this.tx.run(async (m) => {
      for (const [i, row] of failed.entries()) await m.getRepository(Message).update({ id: row.id }, { status: results[i]!.status, error: results[i]!.error });
      await m.query(
        `UPDATE message_batches b SET sent = c.sent, failed = c.failed, not_sent = c.not_sent, updated_at = now()
           FROM (SELECT count(*) FILTER (WHERE status = 'Sent')::int sent, count(*) FILTER (WHERE status = 'Failed')::int failed, count(*) FILTER (WHERE status = 'Not sent')::int not_sent FROM messages WHERE batch_id = $1) c
          WHERE b.id = $1`,
        [batchId],
      );
    });
    return this.batch(batchId);
  }

  async test(input: TestSendInput) {
    this.requireSettings();
    const [r] = await this.deliver(input.channel, [{ id: newId(), mobile: input.mobile, body: `Test message from ${await this.schoolName()}` }]);
    return r!;
  }

  // ---- history -------------------------------------------------------------------------------------

  async listBatches(q: BatchListQuery) {
    if (q.channel) this.requireChannel(q.channel);
    else if (!this.can('communication.sms') && !this.can('communication.whatsapp')) throw Forbidden();
    const rows = await this.batches.find({ where: q.channel ? { channel: q.channel } : {}, order: { createdAt: 'DESC' }, take: 200 });
    return rows.map((b) => this.batchView(b));
  }

  private batchView(b: MessageBatch) {
    return { id: b.id, channel: b.channel, audienceLabel: b.audienceLabel, body: b.body, noticeId: b.noticeId, total: b.total, sent: b.sent, failed: b.failed, notSent: b.notSent, provider: b.provider, createdByName: b.createdByName, createdAt: b.createdAt };
  }

  async batch(id: string) {
    const b = await this.batches.findOne({ id });
    if (!b) throw NotFound('Message');
    this.requireChannel(b.channel);
    const rows = await this.messages.find({ where: { batchId: id }, order: { toName: 'ASC' }, take: MAX_RECIPIENTS });
    return { ...this.batchView(b), messages: rows.map((m) => ({ id: m.id, toName: m.toName, mobile: m.mobile, body: m.body, status: m.status, error: m.error, studentId: m.studentId, staffId: m.staffId })) };
  }
}
