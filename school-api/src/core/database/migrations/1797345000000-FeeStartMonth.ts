import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Mid-session admissions: the school's fee-start policy and each enrolment's first billed month. */
export class FeeStartMonth1797345000000 implements MigrationInterface {
  name = 'FeeStartMonth1797345000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "schools" ADD "fee_start_policy" character varying(10) NOT NULL DEFAULT 'ask'`);
    await q.query(`ALTER TABLE "schools" ADD CONSTRAINT "chk_school_fee_start_policy" CHECK ("fee_start_policy" IN ('session', 'admission', 'ask'))`);
    await q.query(`ALTER TABLE "enrolments" ADD "fee_start_month" character varying(7)`);
    await q.query(`ALTER TABLE "enrolments" ADD CONSTRAINT "chk_enrolment_fee_start_month" CHECK ("fee_start_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "enrolments" DROP CONSTRAINT "chk_enrolment_fee_start_month"`);
    await q.query(`ALTER TABLE "enrolments" DROP COLUMN "fee_start_month"`);
    await q.query(`ALTER TABLE "schools" DROP CONSTRAINT "chk_school_fee_start_policy"`);
    await q.query(`ALTER TABLE "schools" DROP COLUMN "fee_start_policy"`);
  }
}
