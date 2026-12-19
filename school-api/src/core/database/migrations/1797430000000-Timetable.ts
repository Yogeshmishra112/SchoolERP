import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Timetable: bell schedule, rooms, weekly slots, substitutions; exam sitting times and invigilation duties. */
export class Timetable1797430000000 implements MigrationInterface {
  name = 'Timetable1797430000000';

  async up(q: QueryRunner): Promise<void> {
    const tenant = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL`;
    const base = `${tenant}, "session_id" uuid NOT NULL`;
    const time = (c: string, nullable = false) => `"${c}" character varying(5)${nullable ? '' : ' NOT NULL'}`;
    const timeCheck = (c: string) => `("${c}" IS NULL OR "${c}" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`;

    await q.query(`CREATE TABLE "bell_schedules" (${base}, "days" jsonb NOT NULL DEFAULT '[1,2,3,4,5,6]'::jsonb, "periods" jsonb NOT NULL DEFAULT '[]'::jsonb, CONSTRAINT "pk_bell_schedules" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "uq_bell_schedule_session" ON "bell_schedules" ("session_id") WHERE deleted_at IS NULL`);

    await q.query(`CREATE TABLE "rooms" (${tenant}, "name" character varying(40) NOT NULL, "capacity" integer NOT NULL DEFAULT 0, "note" character varying(120), CONSTRAINT "pk_rooms" PRIMARY KEY ("id"), CONSTRAINT "chk_room_capacity" CHECK ("capacity" BETWEEN 0 AND 2000))`);
    await q.query(`CREATE UNIQUE INDEX "uq_room_name" ON "rooms" ("school_id", "name") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "timetable_slots" (${base}, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "day" integer NOT NULL, "period" integer NOT NULL, "subject_id" uuid NOT NULL, "staff_id" uuid, "room_id" uuid, CONSTRAINT "pk_timetable_slots" PRIMARY KEY ("id"), CONSTRAINT "chk_timetable_slot" CHECK ("day" BETWEEN 1 AND 7 AND "period" BETWEEN 1 AND 20))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_timetable_slot" ON "timetable_slots" ("session_id", "class_id", "section", "day", "period") WHERE deleted_at IS NULL`);
    await q.query(`CREATE UNIQUE INDEX "uq_timetable_teacher" ON "timetable_slots" ("session_id", "staff_id", "day", "period") WHERE deleted_at IS NULL AND staff_id IS NOT NULL`);
    await q.query(`CREATE UNIQUE INDEX "uq_timetable_room" ON "timetable_slots" ("session_id", "room_id", "day", "period") WHERE deleted_at IS NULL AND room_id IS NOT NULL`);

    await q.query(
      `CREATE TABLE "substitutions" (${base}, "date" date NOT NULL, "class_id" uuid NOT NULL, "section" character varying(10) NOT NULL, "period" integer NOT NULL, "absent_staff_id" uuid NOT NULL, "staff_id" uuid, "note" text, CONSTRAINT "pk_substitutions" PRIMARY KEY ("id"), CONSTRAINT "chk_substitution" CHECK ("period" BETWEEN 1 AND 20 AND ("staff_id" IS NULL OR "staff_id" <> "absent_staff_id")))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_substitution" ON "substitutions" ("session_id", "date", "class_id", "section", "period") WHERE deleted_at IS NULL`);
    await q.query(`CREATE UNIQUE INDEX "uq_substitution_teacher" ON "substitutions" ("session_id", "date", "staff_id", "period") WHERE deleted_at IS NULL AND staff_id IS NOT NULL`);
    await q.query(`CREATE INDEX "idx_substitutions_date" ON "substitutions" ("school_id", "session_id", "date")`);

    await q.query(`CREATE TABLE "exam_duties" (${base}, "date" date NOT NULL, ${time('start_time')}, "room_id" uuid NOT NULL, "staff_id" uuid NOT NULL, CONSTRAINT "pk_exam_duties" PRIMARY KEY ("id"), CONSTRAINT "chk_exam_duty" CHECK (${timeCheck('start_time')}))`);
    await q.query(`CREATE UNIQUE INDEX "uq_exam_duty_staff" ON "exam_duties" ("session_id", "date", "start_time", "staff_id") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_exam_duties_date" ON "exam_duties" ("school_id", "session_id", "date")`);

    await q.query(`ALTER TABLE "exam_subjects" ADD ${time('start_time', true)}, ADD ${time('end_time', true)}`);
    await q.query(`ALTER TABLE "exam_subjects" ADD CONSTRAINT "chk_exam_subject_time" CHECK (${timeCheck('start_time')} AND ${timeCheck('end_time')} AND ("start_time" IS NULL OR "end_time" IS NULL OR "start_time" < "end_time"))`);

    await q.query(`ALTER TABLE "rooms" ADD CONSTRAINT "fk_rooms_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    for (const t of ['bell_schedules', 'timetable_slots', 'substitutions', 'exam_duties']) {
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
    }
    for (const t of ['timetable_slots', 'substitutions']) await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_class" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "timetable_slots" ADD CONSTRAINT "fk_timetable_slots_subject" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "timetable_slots" ADD CONSTRAINT "fk_timetable_slots_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "timetable_slots" ADD CONSTRAINT "fk_timetable_slots_room" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "substitutions" ADD CONSTRAINT "fk_substitutions_absent" FOREIGN KEY ("absent_staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "substitutions" ADD CONSTRAINT "fk_substitutions_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_duties" ADD CONSTRAINT "fk_exam_duties_room" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "exam_duties" ADD CONSTRAINT "fk_exam_duties_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "exam_subjects" DROP CONSTRAINT "chk_exam_subject_time"`);
    await q.query(`ALTER TABLE "exam_subjects" DROP COLUMN "end_time", DROP COLUMN "start_time"`);
    await q.query(`DROP TABLE "exam_duties"`);
    await q.query(`DROP TABLE "substitutions"`);
    await q.query(`DROP TABLE "timetable_slots"`);
    await q.query(`DROP TABLE "rooms"`);
    await q.query(`DROP TABLE "bell_schedules"`);
  }
}
