import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Staff profile photos: one per staff member, set by HR or by the staff member. */
export class StaffPhotos1797520000000 implements MigrationInterface {
  name = 'StaffPhotos1797520000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE "staff_photos" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "staff_id" uuid NOT NULL, "mime" character varying(20) NOT NULL, "bytes" integer NOT NULL, "data" bytea NOT NULL, CONSTRAINT "pk_staff_photos" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "idx_staff_photos_school" ON "staff_photos" ("school_id")`);
    await q.query(`CREATE UNIQUE INDEX "uq_staff_photo" ON "staff_photos" ("school_id", "staff_id") WHERE deleted_at IS NULL`);
    await q.query(
      `ALTER TABLE "staff_photos" ADD CONSTRAINT "chk_staff_photo" CHECK ("mime" IN ('image/png', 'image/jpeg') AND "bytes" > 0 AND "bytes" <= 524288 AND octet_length("data") = "bytes")`,
    );
    await q.query(`ALTER TABLE "staff_photos" ADD CONSTRAINT "fk_staff_photos_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "staff_photos" ADD CONSTRAINT "fk_staff_photos_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "staff_photos"`);
  }
}
