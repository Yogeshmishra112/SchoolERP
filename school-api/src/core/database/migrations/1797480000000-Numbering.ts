import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Settings › Numbering: each school's own admission, registration and receipt number formats. */
export class Numbering1797480000000 implements MigrationInterface {
  name = 'Numbering1797480000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "schools" ADD "numbering" jsonb NOT NULL DEFAULT '{}'::jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "schools" DROP COLUMN "numbering"`);
  }
}
