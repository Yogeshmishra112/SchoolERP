import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Students: the 12-digit APAAR ID (Automated Permanent Academic Account Registry). One per child within a school. */
export class StudentApaarId1797530000000 implements MigrationInterface {
  name = 'StudentApaarId1797530000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "students" ADD "apaar_id" character varying(12)`);
    await q.query(`CREATE UNIQUE INDEX "uq_student_apaar_id" ON "students" ("school_id", "apaar_id") WHERE deleted_at IS NULL AND apaar_id IS NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "uq_student_apaar_id"`);
    await q.query(`ALTER TABLE "students" DROP COLUMN "apaar_id"`);
  }
}
