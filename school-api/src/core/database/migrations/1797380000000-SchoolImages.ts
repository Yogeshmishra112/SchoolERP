import type { MigrationInterface, QueryRunner } from 'typeorm';

/** School-level images: for now the principal's signature printed on ID cards (later certificates). */
export class SchoolImages1797380000000 implements MigrationInterface {
  name = 'SchoolImages1797380000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE "school_images" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "kind" character varying(10) NOT NULL, "mime" character varying(20) NOT NULL, "bytes" integer NOT NULL, "data" bytea NOT NULL, CONSTRAINT "pk_school_images" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_school_image_kind" ON "school_images" ("school_id", "kind") WHERE deleted_at IS NULL`);
    await q.query(
      `ALTER TABLE "school_images" ADD CONSTRAINT "chk_school_image" CHECK ("kind" IN ('signature') AND "mime" IN ('image/png', 'image/jpeg') AND "bytes" > 0 AND "bytes" <= 524288 AND octet_length("data") = "bytes")`,
    );
    await q.query(`ALTER TABLE "school_images" ADD CONSTRAINT "fk_school_images_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "school_images"`);
  }
}
