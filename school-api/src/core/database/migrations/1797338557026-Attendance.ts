import type { MigrationInterface, QueryRunner } from 'typeorm';

const BASE = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "session_id" uuid NOT NULL`;
const TABLES = ['attendance_registers', 'attendance_marks', 'class_teachers'];

/** Student attendance: a register per section per day, a mark per student, and class teachers. */
export class Attendance1797338557026 implements MigrationInterface {
  name = 'Attendance1797338557026';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE "attendance_registers" (${BASE}, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "date" date NOT NULL, "taken_by_id" uuid NOT NULL, "taken_by_name" character varying(120) NOT NULL, "total" integer NOT NULL DEFAULT '0', "present" integer NOT NULL DEFAULT '0', "absent" integer NOT NULL DEFAULT '0', "leave" integer NOT NULL DEFAULT '0', "half_day" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_c4734a9ebaf90b8a5ff7737bfdd" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "IDX_6bf212a918b4b21fd66f60c329" ON "attendance_registers" ("school_id")`);
    await q.query(`CREATE INDEX "IDX_b47d2d14169d1b64b7bf209439" ON "attendance_registers" ("session_id")`);
    await q.query(`CREATE INDEX "IDX_1d861bd27326562f1eb2fd0c0f" ON "attendance_registers" ("school_id", "session_id", "date")`);
    await q.query(`CREATE UNIQUE INDEX "uq_attendance_register" ON "attendance_registers" ("session_id", "class_id", "section", "date") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "attendance_marks" (${BASE}, "register_id" uuid NOT NULL, "student_id" uuid NOT NULL, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "date" date NOT NULL, "status" character varying(1) NOT NULL, "remark" character varying(120), CONSTRAINT "PK_98f30f5d1c2a8356e4957a6cf8d" PRIMARY KEY ("id"), CONSTRAINT "chk_attendance_mark_status" CHECK ("status" IN ('P', 'A', 'L', 'H')))`,
    );
    await q.query(`CREATE INDEX "IDX_14fc6686b09c65a08b3f5e2fdb" ON "attendance_marks" ("school_id")`);
    await q.query(`CREATE INDEX "IDX_db2fe865b50cb5b1c2854e73a5" ON "attendance_marks" ("session_id")`);
    await q.query(`CREATE INDEX "IDX_910cb61f7a8ebae24bf8b2051a" ON "attendance_marks" ("school_id", "date", "status")`);
    await q.query(`CREATE INDEX "IDX_e6279c2f1d8464d7d33b3aacbc" ON "attendance_marks" ("school_id", "session_id", "student_id", "date")`);
    await q.query(`CREATE UNIQUE INDEX "uq_attendance_mark" ON "attendance_marks" ("register_id", "student_id")`);

    await q.query(
      `CREATE TABLE "class_teachers" (${BASE}, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "staff_id" uuid NOT NULL, CONSTRAINT "PK_af6f6d3e46a2ac73959f65f3d9a" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE INDEX "IDX_48f4806f7b1218238022fdb439" ON "class_teachers" ("school_id")`);
    await q.query(`CREATE INDEX "IDX_1a42df2618510ff6e2d69c9dd8" ON "class_teachers" ("session_id")`);
    await q.query(`CREATE INDEX "IDX_9d8df6a2e3459e10f529ccdad0" ON "class_teachers" ("school_id", "session_id", "staff_id")`);
    await q.query(`CREATE UNIQUE INDEX "uq_class_teacher_section" ON "class_teachers" ("session_id", "class_id", "section") WHERE deleted_at IS NULL`);

    // Ownership and references as real foreign keys, like the other tenant tables.
    for (const t of TABLES) {
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_class" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT`);
    }
    await q.query(`ALTER TABLE "attendance_marks" ADD CONSTRAINT "fk_attendance_marks_register" FOREIGN KEY ("register_id") REFERENCES "attendance_registers"("id") ON DELETE CASCADE`);
    await q.query(`ALTER TABLE "attendance_marks" ADD CONSTRAINT "fk_attendance_marks_student" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "class_teachers" ADD CONSTRAINT "fk_class_teachers_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "class_teachers"`);
    await q.query(`DROP TABLE "attendance_marks"`);
    await q.query(`DROP TABLE "attendance_registers"`);
  }
}
