import { Column, Entity, Index } from 'typeorm';
import { SessionEntity, TenantEntity } from '../../../common/database/base.entity.js';
import { BoolColumn, DateColumn, IntColumn, JsonColumn, TextColumn, UuidColumn, VarcharColumn } from '../../../common/database/columns.js';

export const NOTICE_AUDIENCES = ['all', 'staff', 'students'] as const;
export type NoticeAudience = (typeof NOTICE_AUDIENCES)[number];
export const NOTICE_CATEGORIES = ['General', 'Holiday', 'Exams', 'Fees', 'Event', 'Timetable', 'Admissions', 'Urgent'] as const;

/** A notice on the board. Staff logins read it in the app; students' families get it by SMS/WhatsApp or on paper. */
@Entity('notices')
@Index('idx_notices_publish', ['schoolId', 'sessionId', 'publishOn'])
export class Notice extends SessionEntity {
  @VarcharColumn(160)
  title: string;

  @TextColumn()
  body: string;

  @VarcharColumn(20)
  category: string;

  @VarcharColumn(10)
  audience: NoticeAudience;

  /** For students: the classes it is for; empty means every class. */
  @JsonColumn<string[]>([])
  classIds: string[];

  @DateColumn()
  publishOn: string;

  @DateColumn({ nullable: true })
  expiresOn: string | null;

  @BoolColumn(false)
  pinned: boolean;

  @JsonColumn<string[]>([])
  attachmentIds: string[];

  @UuidColumn()
  createdByUserId: string;

  @VarcharColumn(120)
  createdByName: string;
}

/** Who has opened a notice. */
@Entity('notice_reads')
@Index('uq_notice_read', ['noticeId', 'userId'], { unique: true })
export class NoticeRead extends TenantEntity {
  @UuidColumn()
  noticeId: string;

  @UuidColumn()
  userId: string;
}

/** A file attached to a notice or homework (PDF or image, kept in the database). */
@Entity('attachments')
@Index('idx_attachments_owner', ['schoolId', 'ownerType', 'ownerId'])
export class Attachment extends TenantEntity {
  /** 'notice' | 'homework'; null until the record it belongs to is saved. */
  @VarcharColumn(20, { nullable: true })
  ownerType: string | null;

  @UuidColumn({ nullable: true })
  ownerId: string | null;

  @VarcharColumn(160)
  name: string;

  @VarcharColumn(40)
  mime: string;

  @IntColumn()
  bytes: number;

  @Column({ type: 'bytea', select: false })
  data: Buffer;

  @VarcharColumn(120)
  uploadedByName: string;
}

export const PROVIDERS = ['none', 'webhook'] as const;
export type Provider = (typeof PROVIDERS)[number];

/** How this school sends SMS and WhatsApp: through its own gateway behind a signed webhook, or not at all. */
@Entity('messaging_settings')
@Index('uq_messaging_settings_school', ['schoolId'], { unique: true, where: 'deleted_at IS NULL' })
export class MessagingSettings extends TenantEntity {
  @VarcharColumn(10, { default: 'none' })
  provider: Provider;

  @VarcharColumn(300, { nullable: true })
  webhookUrl: string | null;

  /** Signs each webhook call (HMAC-SHA256). Never sent back to the browser. */
  @VarcharColumn(200, { nullable: true, select: false })
  webhookSecret: string | null;

  @VarcharColumn(11, { nullable: true })
  smsSender: string | null;

  @BoolColumn(true)
  smsEnabled: boolean;

  @BoolColumn(true)
  whatsappEnabled: boolean;
}

export const CHANNELS = ['SMS', 'WhatsApp'] as const;
export type Channel = (typeof CHANNELS)[number];
export const MESSAGE_STATUSES = ['Sent', 'Failed', 'Not sent'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

/** One send: who it went to, the text, and how many got through. */
@Entity('message_batches')
@Index('idx_message_batches_created', ['schoolId', 'sessionId', 'createdAt'])
export class MessageBatch extends SessionEntity {
  @VarcharColumn(10)
  channel: Channel;

  @VarcharColumn(160)
  audienceLabel: string;

  @TextColumn()
  body: string;

  @UuidColumn({ nullable: true })
  noticeId: string | null;

  @IntColumn({ default: 0 })
  total: number;

  @IntColumn({ default: 0 })
  sent: number;

  @IntColumn({ default: 0 })
  failed: number;

  @IntColumn({ default: 0 })
  notSent: number;

  @VarcharColumn(10)
  provider: Provider;

  @VarcharColumn(120)
  createdByName: string;
}

/** One message to one phone number. */
@Entity('messages')
@Index('idx_messages_batch', ['schoolId', 'batchId'])
export class Message extends TenantEntity {
  @UuidColumn()
  batchId: string;

  @UuidColumn({ nullable: true })
  studentId: string | null;

  @UuidColumn({ nullable: true })
  staffId: string | null;

  @VarcharColumn(160)
  toName: string;

  @VarcharColumn(15)
  mobile: string;

  @TextColumn()
  body: string;

  @VarcharColumn(10)
  status: MessageStatus;

  @VarcharColumn(300, { nullable: true })
  error: string | null;
}
