import type { MigrationInterface, QueryRunner } from 'typeorm';

const BASE = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL`;
const TABLES = ['previous_schools', 'counselors', 'admission_form_fees', 'enquiry_followups'];
const SESSION = ['admission_form_fees', 'enquiry_followups'];

/** Admission Process: previous schools, counselors, admission form fees, enquiry follow-ups. */
export class AdmissionProcess1797360000000 implements MigrationInterface {
  name = 'AdmissionProcess1797360000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "previous_schools" (${BASE}, "name" character varying(160) NOT NULL, "address" character varying(240) NOT NULL, "state" character varying(60) NOT NULL, "district" character varying(60) NOT NULL, "pin" character varying(6), CONSTRAINT "pk_previous_schools" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "uq_previous_school_name" ON "previous_schools" ("school_id", lower("name")) WHERE deleted_at IS NULL`);
    await q.query(`ALTER TABLE "previous_schools" ADD CONSTRAINT "chk_previous_school_pin" CHECK ("pin" ~ '^[1-9][0-9]{5}$')`);

    await q.query(`CREATE TABLE "counselors" (${BASE}, "staff_id" uuid NOT NULL, "class_ids" jsonb NOT NULL DEFAULT '[]'::jsonb, "expense" numeric(12,2) NOT NULL DEFAULT '0', "active" boolean NOT NULL DEFAULT true, CONSTRAINT "pk_counselors" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "uq_counselor_staff" ON "counselors" ("school_id", "staff_id") WHERE deleted_at IS NULL`);
    await q.query(`ALTER TABLE "counselors" ADD CONSTRAINT "chk_counselor" CHECK ("expense" >= 0 AND jsonb_typeof("class_ids") = 'array')`);
    await q.query(`ALTER TABLE "counselors" ADD CONSTRAINT "fk_counselors_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);

    await q.query(`CREATE TABLE "admission_form_fees" (${BASE}, "session_id" uuid NOT NULL, "class_id" uuid NOT NULL, "amount" numeric(12,2) NOT NULL DEFAULT '0', "commission" numeric(12,2) NOT NULL DEFAULT '0', CONSTRAINT "pk_admission_form_fees" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "uq_admission_form_fee_class" ON "admission_form_fees" ("school_id", "session_id", "class_id") WHERE deleted_at IS NULL`);
    await q.query(`ALTER TABLE "admission_form_fees" ADD CONSTRAINT "chk_admission_form_fee" CHECK ("amount" > 0 AND "commission" >= 0 AND "commission" <= "amount")`);
    await q.query(`ALTER TABLE "admission_form_fees" ADD CONSTRAINT "fk_admission_form_fees_class" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT`);

    await q.query(`CREATE TABLE "enquiry_followups" (${BASE}, "session_id" uuid NOT NULL, "enquiry_id" uuid NOT NULL, "follow_up_date" date NOT NULL, "note" text NOT NULL, "outcome" character varying(20) NOT NULL, "next_follow_up" date, "created_by" uuid NOT NULL, CONSTRAINT "pk_enquiry_followups" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "idx_enquiry_followups_enquiry" ON "enquiry_followups" ("school_id", "enquiry_id")`);
    await q.query(`CREATE INDEX "idx_enquiry_followups_date" ON "enquiry_followups" ("school_id", "follow_up_date")`);
    await q.query(`ALTER TABLE "enquiry_followups" ADD CONSTRAINT "chk_enquiry_followup" CHECK ("outcome" IN ('Follow Up', 'Closed') AND ("next_follow_up" IS NULL OR "next_follow_up" >= "follow_up_date") AND ("outcome" = 'Follow Up' OR "next_follow_up" IS NULL))`);
    await q.query(`ALTER TABLE "enquiry_followups" ADD CONSTRAINT "fk_enquiry_followups_enquiry" FOREIGN KEY ("enquiry_id") REFERENCES "enquiries"("id") ON DELETE RESTRICT`);

    for (const t of TABLES) {
      await q.query(`CREATE INDEX "idx_${t}_school" ON "${t}" ("school_id")`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    }
    for (const t of SESSION) await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);

    await q.query(`ALTER TABLE "enquiries" ADD "converted_on" date, ADD "counselor_id" uuid, ADD "previous_school_id" uuid, ADD "previous_class_id" uuid`);
    await q.query(`ALTER TABLE "enquiries" ADD CONSTRAINT "fk_enquiries_counselor" FOREIGN KEY ("counselor_id") REFERENCES "counselors"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "enquiries" ADD CONSTRAINT "fk_enquiries_previous_school" FOREIGN KEY ("previous_school_id") REFERENCES "previous_schools"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "enquiries" ADD CONSTRAINT "fk_enquiries_previous_class" FOREIGN KEY ("previous_class_id") REFERENCES "classes"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "enquiries" ADD CONSTRAINT "chk_enquiry_status" CHECK ("status" IN ('Open', 'Follow Up', 'Converted', 'Closed'))`);
    await q.query(`CREATE INDEX "idx_enquiries_counselor" ON "enquiries" ("school_id", "counselor_id")`);
    await q.query(`CREATE INDEX "idx_enquiries_previous_school" ON "enquiries" ("school_id", "previous_school_id")`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "idx_enquiries_previous_school"`);
    await q.query(`DROP INDEX "idx_enquiries_counselor"`);
    await q.query(`ALTER TABLE "enquiries" DROP CONSTRAINT "chk_enquiry_status"`);
    await q.query(`ALTER TABLE "enquiries" DROP CONSTRAINT "fk_enquiries_previous_class"`);
    await q.query(`ALTER TABLE "enquiries" DROP CONSTRAINT "fk_enquiries_previous_school"`);
    await q.query(`ALTER TABLE "enquiries" DROP CONSTRAINT "fk_enquiries_counselor"`);
    await q.query(`ALTER TABLE "enquiries" DROP COLUMN "previous_class_id", DROP COLUMN "previous_school_id", DROP COLUMN "counselor_id", DROP COLUMN "converted_on"`);
    for (const t of [...TABLES].reverse()) await q.query(`DROP TABLE "${t}" CASCADE`);
  }
}
