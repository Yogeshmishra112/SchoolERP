import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Exams: grading rules per session, exams per class, papers, marks and remarks; exams.manage for principals. */
export class Exams1797420000000 implements MigrationInterface {
  name = 'Exams1797420000000';

  async up(q: QueryRunner): Promise<void> {
    const base = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "session_id" uuid NOT NULL`;

    await q.query(
      `CREATE TABLE "exam_settings" (${base}, "pass_percent" numeric(5,2) NOT NULL DEFAULT '33', "compartment_max" integer NOT NULL DEFAULT '2', "grades" jsonb NOT NULL DEFAULT '[]'::jsonb, "show_rank" boolean NOT NULL DEFAULT true, CONSTRAINT "pk_exam_settings" PRIMARY KEY ("id"), CONSTRAINT "chk_exam_settings" CHECK ("pass_percent" BETWEEN 0 AND 100 AND "compartment_max" BETWEEN 0 AND 5))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_exam_settings_session" ON "exam_settings" ("session_id") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "exams" (${base}, "name" character varying(80) NOT NULL, "kind" character varying(20) NOT NULL, "class_id" uuid NOT NULL, "sections" jsonb NOT NULL DEFAULT '[]'::jsonb, "start_date" date, "end_date" date, "status" character varying(12) NOT NULL DEFAULT 'Draft', "weight" numeric(5,2) NOT NULL DEFAULT '0', "note" text, CONSTRAINT "pk_exams" PRIMARY KEY ("id"), CONSTRAINT "chk_exam" CHECK ("status" IN ('Draft', 'Open', 'Locked', 'Published') AND "weight" BETWEEN 0 AND 100 AND ("end_date" IS NULL OR "start_date" IS NULL OR "end_date" >= "start_date")))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_exam_name" ON "exams" ("session_id", "class_id", "name") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_exams_class" ON "exams" ("school_id", "session_id", "class_id")`);

    await q.query(
      `CREATE TABLE "exam_subjects" (${base}, "exam_id" uuid NOT NULL, "subject_id" uuid NOT NULL, "max_theory" numeric(6,2) NOT NULL, "max_practical" numeric(6,2) NOT NULL DEFAULT '0', "pass_marks" numeric(6,2), "exam_date" date, "position" integer NOT NULL, CONSTRAINT "pk_exam_subjects" PRIMARY KEY ("id"), CONSTRAINT "chk_exam_subject" CHECK ("max_theory" >= 0 AND "max_practical" >= 0 AND "max_theory" + "max_practical" > 0 AND ("pass_marks" IS NULL OR "pass_marks" BETWEEN 0 AND "max_theory" + "max_practical")))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_exam_subject" ON "exam_subjects" ("exam_id", "subject_id") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "exam_marks" (${base}, "exam_id" uuid NOT NULL, "exam_subject_id" uuid NOT NULL, "subject_id" uuid NOT NULL, "student_id" uuid NOT NULL, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "theory" numeric(6,2), "practical" numeric(6,2), "absent" boolean NOT NULL DEFAULT false, "entered_by" uuid NOT NULL, CONSTRAINT "pk_exam_marks" PRIMARY KEY ("id"), CONSTRAINT "chk_exam_mark" CHECK (("theory" IS NULL OR "theory" >= 0) AND ("practical" IS NULL OR "practical" >= 0) AND (NOT "absent" OR ("theory" IS NULL AND "practical" IS NULL))))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_exam_mark" ON "exam_marks" ("exam_subject_id", "student_id") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_exam_marks_section" ON "exam_marks" ("school_id", "session_id", "exam_id", "section")`);
    await q.query(`CREATE INDEX "idx_exam_marks_student" ON "exam_marks" ("school_id", "session_id", "student_id")`);

    await q.query(`CREATE TABLE "exam_remarks" (${base}, "exam_id" uuid NOT NULL, "student_id" uuid NOT NULL, "remark" character varying(300) NOT NULL, CONSTRAINT "pk_exam_remarks" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "uq_exam_remark" ON "exam_remarks" ("exam_id", "student_id") WHERE deleted_at IS NULL`);

    for (const t of ['exam_settings', 'exams', 'exam_subjects', 'exam_marks', 'exam_remarks']) {
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
    }
    await q.query(`ALTER TABLE "exams" ADD CONSTRAINT "fk_exams_class" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_subjects" ADD CONSTRAINT "fk_exam_subjects_exam" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_subjects" ADD CONSTRAINT "fk_exam_subjects_subject" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_marks" ADD CONSTRAINT "fk_exam_marks_exam" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_marks" ADD CONSTRAINT "fk_exam_marks_paper" FOREIGN KEY ("exam_subject_id") REFERENCES "exam_subjects"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_marks" ADD CONSTRAINT "fk_exam_marks_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_remarks" ADD CONSTRAINT "fk_exam_remarks_exam" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_remarks" ADD CONSTRAINT "fk_exam_remarks_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT`);

    await q.query(
      `UPDATE "school_memberships" SET "permissions" = "permissions" || '["exams.manage"]'::jsonb WHERE "role" = 'principal' AND NOT "permissions" @> '["exams.manage"]'::jsonb`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`UPDATE "school_memberships" SET "permissions" = "permissions" - 'exams.manage'`);
    await q.query(`DROP TABLE "exam_remarks"`);
    await q.query(`DROP TABLE "exam_marks"`);
    await q.query(`DROP TABLE "exam_subjects"`);
    await q.query(`DROP TABLE "exams"`);
    await q.query(`DROP TABLE "exam_settings"`);
  }
}
