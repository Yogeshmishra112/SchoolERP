import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Parent app sign-ins: one login per school and mobile number, the children it can see, and its
 * refresh tokens. Separate from staff users so a mobile number is unique only within a school.
 */
export class ParentLogins1797490000000 implements MigrationInterface {
  name = 'ParentLogins1797490000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE "parent_accounts" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "mobile" character varying(10) NOT NULL, "name" character varying(120) NOT NULL, "password_hash" character varying(255) NOT NULL, "must_change_password" boolean NOT NULL DEFAULT true, "active" boolean NOT NULL DEFAULT true, "failed_logins" integer NOT NULL DEFAULT '0', "locked_until" TIMESTAMP WITH TIME ZONE, "last_login_at" TIMESTAMP WITH TIME ZONE, "password_issued_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7e39d3f86bf0707a68b3482b8ff" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "IDX_459e6929a74e5d0233a278171a" ON "parent_accounts" ("school_id")`);
    await q.query(`CREATE UNIQUE INDEX "uq_parent_school_mobile" ON "parent_accounts" ("school_id", "mobile") WHERE deleted_at IS NULL`);
    await q.query(`ALTER TABLE "parent_accounts" ADD CONSTRAINT "fk_parent_accounts_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE`);

    await q.query(
      `CREATE TABLE "parent_children" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "school_id" uuid NOT NULL, "parent_id" uuid NOT NULL, "student_id" uuid NOT NULL, CONSTRAINT "PK_fa75fd4cb16c624d01896f25db4" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "IDX_eb3fc989cdd55d885d232eed1f" ON "parent_children" ("school_id")`);
    await q.query(`CREATE INDEX "IDX_781ba284265969115ac4409244" ON "parent_children" ("parent_id")`);
    await q.query(`CREATE INDEX "IDX_244b1f419b63939217bbbebeac" ON "parent_children" ("student_id")`);
    await q.query(`CREATE UNIQUE INDEX "uq_parent_child" ON "parent_children" ("parent_id", "student_id")`);
    await q.query(`ALTER TABLE "parent_children" ADD CONSTRAINT "fk_parent_children_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE`);
    await q.query(`ALTER TABLE "parent_children" ADD CONSTRAINT "fk_parent_children_parent" FOREIGN KEY ("parent_id") REFERENCES "parent_accounts"("id") ON DELETE CASCADE`);
    await q.query(`ALTER TABLE "parent_children" ADD CONSTRAINT "fk_parent_children_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE`);

    await q.query(
      `CREATE TABLE "parent_refresh_tokens" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "parent_id" uuid NOT NULL, "family_id" uuid NOT NULL, "token_hash" character varying(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "revoked_at" TIMESTAMP WITH TIME ZONE, "user_agent" character varying(255), "ip" character varying(64), CONSTRAINT "PK_b2ce7780f682296fa228a61696e" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "IDX_eae026330833a3097ce99a156d" ON "parent_refresh_tokens" ("parent_id")`);
    await q.query(`CREATE INDEX "IDX_c4e7ff9ae1177f5e55be0bf4a2" ON "parent_refresh_tokens" ("family_id")`);
    await q.query(`CREATE UNIQUE INDEX "uq_parent_refresh_hash" ON "parent_refresh_tokens" ("token_hash")`);
    await q.query(`ALTER TABLE "parent_refresh_tokens" ADD CONSTRAINT "fk_parent_refresh_tokens_parent" FOREIGN KEY ("parent_id") REFERENCES "parent_accounts"("id") ON DELETE CASCADE`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "parent_refresh_tokens"`);
    await q.query(`DROP TABLE "parent_children"`);
    await q.query(`DROP TABLE "parent_accounts"`);
  }
}
