import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Real-world collection: a student's advance credit, one-off charges (cheque bounce),
 * what a receipt did to dues and credit, bounced receipts, and the advance-payment discount rule.
 */
export class FeeCollection1797390000000 implements MigrationInterface {
  name = 'FeeCollection1797390000000';

  async up(q: QueryRunner): Promise<void> {
    // Credit belongs to the student, not to a session, so an advance carries into the next year.
    await q.query(
      `CREATE TABLE "student_credits" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "student_id" uuid NOT NULL, "session_id" uuid NOT NULL, "kind" character varying(12) NOT NULL, "amount" numeric(12,2) NOT NULL, "receipt_id" uuid, "on_date" date NOT NULL, "mode" character varying(20), "note" text, "created_by" uuid NOT NULL, CONSTRAINT "pk_student_credits" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "idx_student_credits_student" ON "student_credits" ("school_id", "student_id")`);
    await q.query(
      `ALTER TABLE "student_credits" ADD CONSTRAINT "chk_student_credit" CHECK (("kind" = 'advance' AND "amount" > 0) OR ("kind" IN ('used', 'refund') AND "amount" < 0) OR ("kind" = 'reversal' AND "amount" <> 0))`,
    );
    await q.query(`ALTER TABLE "student_credits" ADD CONSTRAINT "fk_student_credits_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "student_credits" ADD CONSTRAINT "fk_student_credits_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "student_credits" ADD CONSTRAINT "fk_student_credits_receipt" FOREIGN KEY ("receipt_id") REFERENCES "fee_receipts"("id") ON DELETE RESTRICT`);

    await q.query(
      `CREATE TABLE "student_charges" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "session_id" uuid NOT NULL, "student_id" uuid NOT NULL, "label" character varying(80) NOT NULL, "amount" numeric(12,2) NOT NULL, "reason" text, "receipt_id" uuid, "created_by" uuid NOT NULL, CONSTRAINT "pk_student_charges" PRIMARY KEY ("id"), CONSTRAINT "chk_student_charge_amount" CHECK ("amount" > 0))`,
    );
    await q.query(`CREATE INDEX "idx_student_charges_student" ON "student_charges" ("school_id", "session_id", "student_id")`);
    await q.query(`ALTER TABLE "student_charges" ADD CONSTRAINT "fk_student_charges_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "student_charges" ADD CONSTRAINT "fk_student_charges_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT`);

    await q.query(`ALTER TABLE "fee_receipts" ADD "credit_used" numeric(12,2) NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE "fee_receipts" ADD "credit_added" numeric(12,2) NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE "fee_receipts" ADD "summary" jsonb NOT NULL DEFAULT '{}'::jsonb`);
    await q.query(`ALTER TABLE "schools" ADD "advance_discount" jsonb NOT NULL DEFAULT '{}'::jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "schools" DROP COLUMN "advance_discount"`);
    await q.query(`UPDATE "fee_receipts" SET "status" = 'Cancelled' WHERE "status" = 'Bounced'`);
    await q.query(`ALTER TABLE "fee_receipts" DROP COLUMN "summary"`);
    await q.query(`ALTER TABLE "fee_receipts" DROP COLUMN "credit_added"`);
    await q.query(`ALTER TABLE "fee_receipts" DROP COLUMN "credit_used"`);
    await q.query(`DROP TABLE "student_charges"`);
    await q.query(`DROP TABLE "student_credits"`);
  }
}
