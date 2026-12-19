import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Scholarships, expenses and other income, opening balances, vehicles and routes. */
export class AccountsTransport1797460000000 implements MigrationInterface {
  name = 'AccountsTransport1797460000000';

  async up(q: QueryRunner): Promise<void> {
    const tenant = `"id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL`;
    const base = `${tenant}, "session_id" uuid NOT NULL`;
    const month = (c: string) => `"${c}" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`;

    await q.query(
      `CREATE TABLE "fee_concessions" (${base}, "student_id" uuid NOT NULL, "fee_type_id" character varying(40) NOT NULL, "kind" character varying(8) NOT NULL, "value" numeric(12,2) NOT NULL DEFAULT '0', "from_month" character varying(7) NOT NULL, "until_month" character varying(7), "reason" character varying(160) NOT NULL, "approved_by_name" character varying(120) NOT NULL, "note" text,
        CONSTRAINT "pk_fee_concessions" PRIMARY KEY ("id"),
        CONSTRAINT "chk_fee_concession" CHECK ("kind" IN ('Percent', 'Amount') AND "value" > 0 AND ("kind" <> 'Percent' OR "value" <= 100) AND ${month('from_month')} AND ("until_month" IS NULL OR (${month('until_month')} AND "until_month" >= "from_month"))))`,
    );
    await q.query(`CREATE INDEX "idx_fee_concessions_student" ON "fee_concessions" ("school_id", "session_id", "student_id")`);

    await q.query(
      `CREATE TABLE "account_heads" (${tenant}, "kind" character varying(10) NOT NULL, "name" character varying(60) NOT NULL, "active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "pk_account_heads" PRIMARY KEY ("id"), CONSTRAINT "chk_account_head" CHECK ("kind" IN ('Income', 'Expense')))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_account_head_name" ON "account_heads" ("school_id", "kind", "name") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "ledger_entries" (${base}, "entry_no" character varying(20) NOT NULL, "kind" character varying(10) NOT NULL, "date" date NOT NULL, "head_id" uuid NOT NULL, "amount" numeric(12,2) NOT NULL DEFAULT '0', "mode" character varying(20) NOT NULL, "party" character varying(120), "reference" character varying(60), "note" text, "attachment_ids" jsonb NOT NULL DEFAULT '[]'::jsonb, "status" character varying(10) NOT NULL DEFAULT 'Active', "cancel_reason" character varying(200), "created_by_name" character varying(120) NOT NULL,
        CONSTRAINT "pk_ledger_entries" PRIMARY KEY ("id"),
        CONSTRAINT "chk_ledger_entry" CHECK ("kind" IN ('Income', 'Expense') AND "amount" > 0 AND "status" IN ('Active', 'Cancelled') AND ("status" <> 'Cancelled' OR "cancel_reason" IS NOT NULL)))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_ledger_entry_no" ON "ledger_entries" ("school_id", "entry_no") WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX "idx_ledger_entries_date" ON "ledger_entries" ("school_id", "session_id", "date")`);

    await q.query(
      `CREATE TABLE "ledger_openings" (${base}, "cash" numeric(12,2) NOT NULL DEFAULT '0', "bank" numeric(12,2) NOT NULL DEFAULT '0', CONSTRAINT "pk_ledger_openings" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_ledger_opening" ON "ledger_openings" ("school_id", "session_id") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "vehicles" (${tenant}, "reg_no" character varying(20) NOT NULL, "type" character varying(20) NOT NULL, "capacity" integer NOT NULL, "driver_name" character varying(120), "driver_mobile" character varying(15), "driver_licence" character varying(40), "attendant_name" character varying(120), "attendant_mobile" character varying(15), "insurance_until" date, "fitness_until" date, "permit_until" date, "pollution_until" date, "note" text, "active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "pk_vehicles" PRIMARY KEY ("id"), CONSTRAINT "chk_vehicle" CHECK ("capacity" > 0 AND "capacity" <= 200))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_vehicle_reg" ON "vehicles" ("school_id", "reg_no") WHERE deleted_at IS NULL`);

    await q.query(
      `CREATE TABLE "transport_routes" (${tenant}, "name" character varying(80) NOT NULL, "vehicle_id" uuid, "stops" jsonb NOT NULL DEFAULT '[]'::jsonb, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "pk_transport_routes" PRIMARY KEY ("id"))`,
    );
    await q.query(`CREATE UNIQUE INDEX "uq_transport_route_name" ON "transport_routes" ("school_id", "name") WHERE deleted_at IS NULL`);

    const fk = (t: string, col: string, ref: string) =>
      q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_${col.replace(/_id$/, '')}" FOREIGN KEY ("${col}") REFERENCES "${ref}"("id") ON DELETE RESTRICT`);
    // Expense vouchers can carry a scanned bill.
    await q.query(`ALTER TABLE "attachments" DROP CONSTRAINT "chk_attachment"`);
    await q.query(`ALTER TABLE "attachments" ADD CONSTRAINT "chk_attachment" CHECK ("bytes" > 0 AND "bytes" <= 2097152 AND ("owner_type" IS NULL OR "owner_type" IN ('notice', 'homework', 'ledger')))`);

    for (const t of ['fee_concessions', 'account_heads', 'ledger_entries', 'ledger_openings', 'vehicles', 'transport_routes']) await fk(t, 'school_id', 'schools');
    for (const t of ['fee_concessions', 'ledger_entries', 'ledger_openings']) await fk(t, 'session_id', 'academic_sessions');
    await fk('fee_concessions', 'student_id', 'students');
    await fk('ledger_entries', 'head_id', 'account_heads');
    await fk('transport_routes', 'vehicle_id', 'vehicles');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DELETE FROM "attachments" WHERE "owner_type" = 'ledger'`);
    await q.query(`ALTER TABLE "attachments" DROP CONSTRAINT "chk_attachment"`);
    await q.query(`ALTER TABLE "attachments" ADD CONSTRAINT "chk_attachment" CHECK ("bytes" > 0 AND "bytes" <= 2097152 AND ("owner_type" IS NULL OR "owner_type" IN ('notice', 'homework')))`);
    for (const t of ['transport_routes', 'vehicles', 'ledger_openings', 'ledger_entries', 'account_heads', 'fee_concessions']) await q.query(`DROP TABLE "${t}"`);
  }
}
