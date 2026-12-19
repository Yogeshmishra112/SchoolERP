import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Tenant ownership as real foreign keys: a row can never point at a missing school or session. */
const TENANT_TABLES = [
  'academic_sessions',
  'departments',
  'classes',
  'subjects',
  'staff',
  'enquiries',
  'students',
  'enrolments',
  'fee_types',
  'fee_structures',
  'fee_receipts',
  'school_memberships',
  'subscription_payments',
  'tickets',
];
const SESSION_TABLES = ['enquiries', 'enrolments', 'fee_structures', 'fee_receipts'];

export class TenantForeignKeys1797327600000 implements MigrationInterface {
  name = 'TenantForeignKeys1797327600000';

  async up(q: QueryRunner): Promise<void> {
    for (const t of TENANT_TABLES) {
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    }
    for (const t of SESSION_TABLES) {
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
    }
    await q.query(`ALTER TABLE "refresh_tokens" ADD CONSTRAINT "fk_refresh_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE`);
    // Case-insensitive login lookups use this index.
    await q.query(`CREATE INDEX "idx_users_email_lower" ON "users" (lower("email"))`);
    // Trigram-free fast prefix search on student names.
    await q.query(`CREATE INDEX "idx_students_name" ON "students" ("school_id", lower("first_name"), lower("last_name"))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "idx_students_name"`);
    await q.query(`DROP INDEX IF EXISTS "idx_users_email_lower"`);
    await q.query(`ALTER TABLE "refresh_tokens" DROP CONSTRAINT IF EXISTS "fk_refresh_tokens_user"`);
    for (const t of SESSION_TABLES) await q.query(`ALTER TABLE "${t}" DROP CONSTRAINT IF EXISTS "fk_${t}_session"`);
    for (const t of TENANT_TABLES) await q.query(`ALTER TABLE "${t}" DROP CONSTRAINT IF EXISTS "fk_${t}_school"`);
  }
}
