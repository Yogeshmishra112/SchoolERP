import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Notices, attachments, SMS/WhatsApp sending, homework and student complaints. */
export class Communication1797450000000 implements MigrationInterface {
  name = 'Communication1797450000000';

  async up(q: QueryRunner): Promise<void> {
    const tenant = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL`;
    const base = `${tenant}, "session_id" uuid NOT NULL`;

    await q.query(
      `CREATE TABLE "notices" (${base}, "title" character varying(160) NOT NULL, "body" text NOT NULL, "category" character varying(20) NOT NULL, "audience" character varying(10) NOT NULL, "class_ids" jsonb NOT NULL DEFAULT '[]'::jsonb, "publish_on" date NOT NULL, "expires_on" date, "pinned" boolean NOT NULL DEFAULT false, "attachment_ids" jsonb NOT NULL DEFAULT '[]'::jsonb, "created_by_user_id" uuid NOT NULL, "created_by_name" character varying(120) NOT NULL,
        CONSTRAINT "pk_notices" PRIMARY KEY ("id"),
        CONSTRAINT "chk_notice" CHECK ("audience" IN ('all', 'staff', 'students') AND ("expires_on" IS NULL OR "expires_on" >= "publish_on")))`,
    );
    await q.query(`CREATE INDEX "idx_notices_publish" ON "notices" ("school_id", "session_id", "publish_on")`);

    await q.query(
      `CREATE TABLE "notice_reads" (${tenant}, "notice_id" uuid NOT NULL, "user_id" uuid NOT NULL, CONSTRAINT "pk_notice_reads" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_notice_read" ON "notice_reads" ("notice_id", "user_id")`);

    await q.query(
      `CREATE TABLE "attachments" (${tenant}, "owner_type" character varying(20), "owner_id" uuid, "name" character varying(160) NOT NULL, "mime" character varying(40) NOT NULL, "bytes" integer NOT NULL, "data" bytea NOT NULL, "uploaded_by_name" character varying(120) NOT NULL,
        CONSTRAINT "pk_attachments" PRIMARY KEY ("id"),
        CONSTRAINT "chk_attachment" CHECK ("bytes" > 0 AND "bytes" <= 2097152 AND ("owner_type" IS NULL OR "owner_type" IN ('notice', 'homework'))))`,
    );
    await q.query(`CREATE INDEX "idx_attachments_owner" ON "attachments" ("school_id", "owner_type", "owner_id")`);

    await q.query(
      `CREATE TABLE "messaging_settings" (${tenant}, "provider" character varying(10) NOT NULL DEFAULT 'none', "webhook_url" character varying(300), "webhook_secret" character varying(200), "sms_sender" character varying(11), "sms_enabled" boolean NOT NULL DEFAULT true, "whatsapp_enabled" boolean NOT NULL DEFAULT true,
        CONSTRAINT "pk_messaging_settings" PRIMARY KEY ("id"),
        CONSTRAINT "chk_messaging_settings" CHECK ("provider" IN ('none', 'webhook') AND ("provider" <> 'webhook' OR "webhook_url" IS NOT NULL)))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_messaging_settings_school" ON "messaging_settings" ("school_id") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "message_batches" (${base}, "channel" character varying(10) NOT NULL, "audience_label" character varying(160) NOT NULL, "body" text NOT NULL, "notice_id" uuid, "total" integer NOT NULL DEFAULT 0, "sent" integer NOT NULL DEFAULT 0, "failed" integer NOT NULL DEFAULT 0, "not_sent" integer NOT NULL DEFAULT 0, "provider" character varying(10) NOT NULL, "created_by_name" character varying(120) NOT NULL,
        CONSTRAINT "pk_message_batches" PRIMARY KEY ("id"),
        CONSTRAINT "chk_message_batch" CHECK ("channel" IN ('SMS', 'WhatsApp') AND "sent" + "failed" + "not_sent" <= "total"))`,
    );
    await q.query(`CREATE INDEX "idx_message_batches_created" ON "message_batches" ("school_id", "session_id", "created_at")`);

    await q.query(
      `CREATE TABLE "messages" (${tenant}, "batch_id" uuid NOT NULL, "student_id" uuid, "staff_id" uuid, "to_name" character varying(160) NOT NULL, "mobile" character varying(15) NOT NULL, "body" text NOT NULL, "status" character varying(10) NOT NULL, "error" character varying(300),
        CONSTRAINT "pk_messages" PRIMARY KEY ("id"),
        CONSTRAINT "chk_message" CHECK ("status" IN ('Sent', 'Failed', 'Not sent')))`,
    );
    await q.query(`CREATE INDEX "idx_messages_batch" ON "messages" ("school_id", "batch_id")`);

    await q.query(
      `CREATE TABLE "homework" (${base}, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "subject_id" uuid NOT NULL, "title" character varying(160) NOT NULL, "details" text, "assigned_on" date NOT NULL, "due_on" date NOT NULL, "staff_id" uuid, "created_by_name" character varying(120) NOT NULL, "attachment_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        CONSTRAINT "pk_homework" PRIMARY KEY ("id"),
        CONSTRAINT "chk_homework" CHECK ("due_on" >= "assigned_on"))`,
    );
    await q.query(`CREATE INDEX "idx_homework_section" ON "homework" ("school_id", "session_id", "class_id", "section", "assigned_on")`);

    await q.query(
      `CREATE TABLE "homework_checks" (${base}, "homework_id" uuid NOT NULL, "student_id" uuid NOT NULL, "status" character varying(10) NOT NULL, "remark" character varying(160),
        CONSTRAINT "pk_homework_checks" PRIMARY KEY ("id"),
        CONSTRAINT "chk_homework_check" CHECK ("status" IN ('Done', 'Partly', 'Not done', 'Absent')))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_homework_check" ON "homework_checks" ("homework_id", "student_id") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "complaints" (${base}, "complaint_no" character varying(20) NOT NULL, "student_id" uuid NOT NULL, "category" character varying(20) NOT NULL, "source" character varying(10) NOT NULL, "severity" character varying(6) NOT NULL, "incident_date" date NOT NULL, "title" character varying(160) NOT NULL, "description" text NOT NULL, "confidential" boolean NOT NULL DEFAULT false, "status" character varying(12) NOT NULL DEFAULT 'Open', "assigned_to_staff_id" uuid, "due_on" date, "raised_by_user_id" uuid NOT NULL, "raised_by_staff_id" uuid, "raised_by_name" character varying(120) NOT NULL, "resolution" text, "closed_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "pk_complaints" PRIMARY KEY ("id"),
        CONSTRAINT "chk_complaint" CHECK ("severity" IN ('Low', 'Medium', 'High') AND "status" IN ('Open', 'In Progress', 'Resolved', 'Closed') AND "source" IN ('Teacher', 'Parent', 'Staff', 'Student', 'Other')))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_complaint_no" ON "complaints" ("school_id", "complaint_no") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_complaints_student" ON "complaints" ("school_id", "student_id")`);
    await q.query(`CREATE INDEX "idx_complaints_status" ON "complaints" ("school_id", "session_id", "status")`);

    await q.query(
      `CREATE TABLE "complaint_notes" (${tenant}, "complaint_id" uuid NOT NULL, "note" text NOT NULL, "status_from" character varying(12), "status_to" character varying(12), "by_name" character varying(120) NOT NULL, CONSTRAINT "pk_complaint_notes" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "idx_complaint_notes" ON "complaint_notes" ("school_id", "complaint_id")`);

    const fk = (t: string, col: string, ref: string, onDelete = 'RESTRICT') =>
      q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_${col.replace(/_id$/, '')}" FOREIGN KEY ("${col}") REFERENCES "${ref}"("id") ON DELETE ${onDelete}`);
    for (const t of ['notices', 'notice_reads', 'attachments', 'messaging_settings', 'message_batches', 'messages', 'homework', 'homework_checks', 'complaints', 'complaint_notes']) await fk(t, 'school_id', 'schools');
    for (const t of ['notices', 'message_batches', 'homework', 'homework_checks', 'complaints']) await fk(t, 'session_id', 'academic_sessions');
    await fk('notices', 'created_by_user_id', 'users');
    await fk('notice_reads', 'notice_id', 'notices', 'CASCADE');
    await fk('notice_reads', 'user_id', 'users', 'CASCADE');
    await fk('message_batches', 'notice_id', 'notices', 'SET NULL');
    await fk('messages', 'batch_id', 'message_batches', 'CASCADE');
    await fk('messages', 'student_id', 'students');
    await fk('messages', 'staff_id', 'staff');
    await fk('homework', 'class_id', 'classes');
    await fk('homework', 'subject_id', 'subjects');
    await fk('homework', 'staff_id', 'staff');
    await fk('homework_checks', 'homework_id', 'homework', 'CASCADE');
    await fk('homework_checks', 'student_id', 'students');
    await fk('complaints', 'student_id', 'students');
    await fk('complaints', 'assigned_to_staff_id', 'staff');
    await fk('complaints', 'raised_by_user_id', 'users');
    await fk('complaints', 'raised_by_staff_id', 'staff');
    await fk('complaint_notes', 'complaint_id', 'complaints', 'CASCADE');
  }

  async down(q: QueryRunner): Promise<void> {
    for (const t of ['complaint_notes', 'complaints', 'homework_checks', 'homework', 'messages', 'message_batches', 'messaging_settings', 'attachments', 'notice_reads', 'notices']) await q.query(`DROP TABLE "${t}"`);
  }
}
