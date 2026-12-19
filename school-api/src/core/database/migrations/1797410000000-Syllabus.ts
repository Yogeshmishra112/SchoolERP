import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Academics: subject teachers, class-wise syllabus chapters and section-wise progress; academics.manage for principals. */
export class Syllabus1797410000000 implements MigrationInterface {
  name = 'Syllabus1797410000000';

  async up(q: QueryRunner): Promise<void> {
    const base = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "session_id" uuid NOT NULL`;
    await q.query(`CREATE TABLE "subject_teachers" (${base}, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "subject_id" uuid NOT NULL, "staff_id" uuid NOT NULL, CONSTRAINT "pk_subject_teachers" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "uq_subject_teacher" ON "subject_teachers" ("session_id", "class_id", "section", "subject_id") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_subject_teachers_staff" ON "subject_teachers" ("school_id", "session_id", "staff_id")`);

    await q.query(
      `CREATE TABLE "syllabus_chapters" (${base}, "class_id" uuid NOT NULL, "subject_id" uuid NOT NULL, "unit_no" integer NOT NULL, "unit_name" character varying(120) NOT NULL, "position" integer NOT NULL, "name" character varying(160) NOT NULL, "topics" jsonb NOT NULL DEFAULT '[]'::jsonb, "periods" integer, "target_month" character varying(7), CONSTRAINT "pk_syllabus_chapters" PRIMARY KEY ("id"), CONSTRAINT "chk_syllabus_chapter" CHECK ("unit_no" > 0 AND "position" > 0 AND ("periods" IS NULL OR "periods" BETWEEN 0 AND 500) AND ("target_month" IS NULL OR "target_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')))`,
    );
    await q.query(`CREATE INDEX "idx_syllabus_chapters_subject" ON "syllabus_chapters" ("school_id", "session_id", "class_id", "subject_id")`);

    await q.query(
      `CREATE TABLE "syllabus_progress" (${base}, "chapter_id" uuid NOT NULL, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "subject_id" uuid NOT NULL, "status" character varying(12) NOT NULL, "started_on" date, "completed_on" date, "periods_taken" integer, "note" text, "staff_id" uuid, "updated_by" uuid NOT NULL, CONSTRAINT "pk_syllabus_progress" PRIMARY KEY ("id"), CONSTRAINT "chk_syllabus_progress" CHECK ("status" IN ('InProgress', 'Completed') AND ("status" <> 'Completed' OR "completed_on" IS NOT NULL) AND ("periods_taken" IS NULL OR "periods_taken" BETWEEN 0 AND 500)))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_syllabus_progress" ON "syllabus_progress" ("session_id", "chapter_id", "section") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_syllabus_progress_section" ON "syllabus_progress" ("school_id", "session_id", "class_id", "section")`);

    for (const t of ['subject_teachers', 'syllabus_chapters', 'syllabus_progress']) {
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_class" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_subject" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT`);
    }
    await q.query(`ALTER TABLE "subject_teachers" ADD CONSTRAINT "fk_subject_teachers_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "syllabus_progress" ADD CONSTRAINT "fk_syllabus_progress_chapter" FOREIGN KEY ("chapter_id") REFERENCES "syllabus_chapters"("id") ON DELETE RESTRICT`);

    // New permission: principals get it like every other permission they hold (admins hold all implicitly).
    await q.query(
      `UPDATE "school_memberships" SET "permissions" = "permissions" || '["academics.manage"]'::jsonb WHERE "role" = 'principal' AND NOT "permissions" @> '["academics.manage"]'::jsonb`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`UPDATE "school_memberships" SET "permissions" = "permissions" - 'academics.manage'`);
    await q.query(`DROP TABLE "syllabus_progress"`);
    await q.query(`DROP TABLE "syllabus_chapters"`);
    await q.query(`DROP TABLE "subject_teachers"`);
  }
}
