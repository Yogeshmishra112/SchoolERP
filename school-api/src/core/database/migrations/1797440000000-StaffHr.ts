import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Staff attendance, leave applications and joining requests. */
export class StaffHr1797440000000 implements MigrationInterface {
  name = 'StaffHr1797440000000';

  async up(q: QueryRunner): Promise<void> {
    const tenant = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL`;
    const base = `${tenant}, "session_id" uuid NOT NULL`;
    const timeOk = (c: string) => `("${c}" IS NULL OR "${c}" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`;

    await q.query(
      `CREATE TABLE "staff_attendance" (${base}, "staff_id" uuid NOT NULL, "date" date NOT NULL, "status" character varying(1) NOT NULL, "in_time" character varying(5), "out_time" character varying(5), "note" character varying(120), "marked_by_name" character varying(120) NOT NULL,
        CONSTRAINT "pk_staff_attendance" PRIMARY KEY ("id"),
        CONSTRAINT "chk_staff_attendance" CHECK ("status" IN ('P', 'A', 'H') AND ${timeOk('in_time')} AND ${timeOk('out_time')} AND ("in_time" IS NULL OR "out_time" IS NULL OR "in_time" < "out_time")))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_staff_attendance" ON "staff_attendance" ("session_id", "staff_id", "date") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_staff_attendance_date" ON "staff_attendance" ("school_id", "session_id", "date")`);

    await q.query(
      `CREATE TABLE "leave_applications" (${base}, "staff_id" uuid NOT NULL, "type" character varying(3) NOT NULL, "from_date" date NOT NULL, "to_date" date NOT NULL, "half_day" character varying(6), "days" numeric(5,2) NOT NULL DEFAULT 0, "reason" text NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'Pending', "applied_by_name" character varying(120) NOT NULL, "decided_by_name" character varying(120), "decided_at" TIMESTAMP WITH TIME ZONE, "decision_note" text,
        CONSTRAINT "pk_leave_applications" PRIMARY KEY ("id"),
        CONSTRAINT "chk_leave_application" CHECK ("type" IN ('CL', 'SL', 'PL', 'LWP') AND "status" IN ('Pending', 'Approved', 'Rejected', 'Cancelled') AND "from_date" <= "to_date" AND "days" > 0 AND ("half_day" IS NULL OR ("half_day" IN ('First', 'Second') AND "from_date" = "to_date"))))`,
    );
    await q.query(`CREATE INDEX "idx_leave_staff" ON "leave_applications" ("school_id", "session_id", "staff_id")`);
    await q.query(`CREATE INDEX "idx_leave_dates" ON "leave_applications" ("school_id", "session_id", "from_date", "to_date")`);

    await q.query(
      `CREATE TABLE "joining_requests" (${tenant}, "request_no" character varying(20) NOT NULL, "first_name" character varying(60) NOT NULL, "last_name" character varying(60), "gender" character varying(10), "email" character varying(160), "mobile" character varying(15) NOT NULL, "primary_role" character varying(30) NOT NULL, "designation" character varying(40), "department_id" uuid, "qualification" character varying(160), "experience" character varying(160), "expected_joining" date, "salary_offered" numeric(12,2), "note" text, "status" character varying(10) NOT NULL DEFAULT 'Pending', "decided_by_name" character varying(120), "decided_at" TIMESTAMP WITH TIME ZONE, "decision_note" text, "staff_id" uuid,
        CONSTRAINT "pk_joining_requests" PRIMARY KEY ("id"),
        CONSTRAINT "chk_joining_request" CHECK ("status" IN ('Pending', 'Approved', 'Rejected') AND ("salary_offered" IS NULL OR "salary_offered" >= 0) AND ("status" <> 'Approved' OR "staff_id" IS NOT NULL)))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_joining_request_no" ON "joining_requests" ("school_id", "request_no") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_joining_status" ON "joining_requests" ("school_id", "status")`);

    for (const t of ['staff_attendance', 'leave_applications']) {
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
      await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
    }
    await q.query(`ALTER TABLE "joining_requests" ADD CONSTRAINT "fk_joining_requests_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "joining_requests" ADD CONSTRAINT "fk_joining_requests_department" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "joining_requests" ADD CONSTRAINT "fk_joining_requests_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "joining_requests"`);
    await q.query(`DROP TABLE "leave_applications"`);
    await q.query(`DROP TABLE "staff_attendance"`);
  }
}
