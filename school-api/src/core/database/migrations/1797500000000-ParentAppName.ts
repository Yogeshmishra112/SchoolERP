import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Parent app: the name each school chooses for under the icon on parents' phones. */
export class ParentAppName1797500000000 implements MigrationInterface {
  name = 'ParentAppName1797500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "schools" ADD "parent_app_name" character varying(20)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "schools" DROP COLUMN "parent_app_name"`);
  }
}
