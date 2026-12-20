import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Settings › School logo is kept with the other school images (it is the parent app icon too). */
export class SchoolLogoImage1797510000000 implements MigrationInterface {
  name = 'SchoolLogoImage1797510000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "school_images" DROP CONSTRAINT "chk_school_image"`);
    await q.query(
      `ALTER TABLE "school_images" ADD CONSTRAINT "chk_school_image" CHECK ("kind" IN ('signature', 'logo') AND "mime" IN ('image/png', 'image/jpeg') AND "bytes" > 0 AND "bytes" <= 524288 AND octet_length("data") = "bytes")`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "school_images" WHERE "kind" = 'logo'`);
    await q.query(`ALTER TABLE "school_images" DROP CONSTRAINT "chk_school_image"`);
    await q.query(
      `ALTER TABLE "school_images" ADD CONSTRAINT "chk_school_image" CHECK ("kind" IN ('signature') AND "mime" IN ('image/png', 'image/jpeg') AND "bytes" > 0 AND "bytes" <= 524288 AND octet_length("data") = "bytes")`,
    );
  }
}
