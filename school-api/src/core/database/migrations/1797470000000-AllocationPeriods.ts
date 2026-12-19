import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Subject allocation: how many periods a week a subject teacher takes in a section (drives the timetable suggestion). */
export class AllocationPeriods1797470000000 implements MigrationInterface {
  name = 'AllocationPeriods1797470000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "subject_teachers" ADD "periods_per_week" integer`);
    await q.query(`ALTER TABLE "subject_teachers" ADD CONSTRAINT "chk_subject_teachers_periods" CHECK ("periods_per_week" IS NULL OR "periods_per_week" BETWEEN 1 AND 30)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "subject_teachers" DROP CONSTRAINT "chk_subject_teachers_periods"`);
    await q.query(`ALTER TABLE "subject_teachers" DROP COLUMN "periods_per_week"`);
  }
}
