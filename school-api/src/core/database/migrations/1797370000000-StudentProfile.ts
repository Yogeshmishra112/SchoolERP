import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Student photos (student and parents, 0.5 MB each) and the school's ID card design. */
export class StudentProfile1797370000000 implements MigrationInterface {
  name = 'StudentProfile1797370000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE "student_photos" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "student_id" uuid NOT NULL, "kind" character varying(10) NOT NULL, "mime" character varying(20) NOT NULL, "bytes" integer NOT NULL, "data" bytea NOT NULL, CONSTRAINT "pk_student_photos" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_student_photo_kind" ON "student_photos" ("school_id", "student_id", "kind") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_student_photos_school" ON "student_photos" ("school_id")`);
    await q.query(
      `ALTER TABLE "student_photos" ADD CONSTRAINT "chk_student_photo" CHECK ("kind" IN ('student', 'father', 'mother', 'guardian') AND "mime" IN ('image/png', 'image/jpeg') AND "bytes" > 0 AND "bytes" <= 524288 AND octet_length("data") = "bytes")`,
    );
    await q.query(`ALTER TABLE "student_photos" ADD CONSTRAINT "fk_student_photos_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "student_photos" ADD CONSTRAINT "fk_student_photos_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "schools" ADD "id_card" jsonb NOT NULL DEFAULT '{}'::jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "schools" DROP COLUMN "id_card"`);
    await q.query(`DROP TABLE "student_photos"`);
  }
}
