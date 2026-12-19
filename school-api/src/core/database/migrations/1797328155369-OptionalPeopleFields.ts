import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Gender, primary role and designation are not starred in the spec, so they are optional. */
export class OptionalPeopleFields1797328155369 implements MigrationInterface {
  name = 'OptionalPeopleFields1797328155369';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "students" ALTER COLUMN "gender" DROP NOT NULL`);
    await q.query(`ALTER TABLE "staff" ALTER COLUMN "gender" DROP NOT NULL`);
    await q.query(`ALTER TABLE "staff" ALTER COLUMN "primary_role" DROP NOT NULL`);
    await q.query(`ALTER TABLE "staff" ALTER COLUMN "designation" DROP NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`UPDATE "staff" SET "designation" = 'Staff' WHERE "designation" IS NULL`);
    await q.query(`UPDATE "staff" SET "primary_role" = 'Other-Staff' WHERE "primary_role" IS NULL`);
    await q.query(`UPDATE "staff" SET "gender" = 'Other' WHERE "gender" IS NULL`);
    await q.query(`UPDATE "students" SET "gender" = 'Other' WHERE "gender" IS NULL`);
    await q.query(`ALTER TABLE "staff" ALTER COLUMN "designation" SET NOT NULL`);
    await q.query(`ALTER TABLE "staff" ALTER COLUMN "primary_role" SET NOT NULL`);
    await q.query(`ALTER TABLE "staff" ALTER COLUMN "gender" SET NOT NULL`);
    await q.query(`ALTER TABLE "students" ALTER COLUMN "gender" SET NOT NULL`);
  }
}
