import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Certificate register: Transfer Certificates (issued or entered from paper) and Bonafide, Character and Fee certificates. */
export class Certificates1797400000000 implements MigrationInterface {
  name = 'Certificates1797400000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE "certificates" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "session_id" uuid NOT NULL, "student_id" uuid, "type" character varying(12) NOT NULL, "source" character varying(10) NOT NULL, "cert_no" character varying(30) NOT NULL, "issue_date" date NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'Issued', "student_name" character varying(160) NOT NULL, "admission_no" character varying(30), "class_label" character varying(60), "details" jsonb NOT NULL DEFAULT '{}'::jsonb, "cancel_reason" text, CONSTRAINT "pk_certificates" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_certificate_no" ON "certificates" ("school_id", "type", "cert_no") WHERE deleted_at IS NULL`);
    await q.query(
      `CREATE UNIQUE INDEX "uq_certificate_active_tc" ON "certificates" ("school_id", "student_id") WHERE deleted_at IS NULL AND type = 'TC' AND status = 'Issued' AND student_id IS NOT NULL`,
    );
    await q.query(`CREATE INDEX "idx_certificates_school" ON "certificates" ("school_id")`);
    await q.query(
      `ALTER TABLE "certificates" ADD CONSTRAINT "chk_certificate" CHECK ("type" IN ('TC', 'Bonafide', 'Character', 'Fee') AND "source" IN ('Issued', 'Offline') AND "status" IN ('Issued', 'Cancelled') AND ("source" = 'Offline' OR "student_id" IS NOT NULL))`,
    );
    await q.query(`ALTER TABLE "certificates" ADD CONSTRAINT "fk_certificates_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "certificates" ADD CONSTRAINT "fk_certificates_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "certificates" ADD CONSTRAINT "fk_certificates_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "certificates"`);
  }
}
