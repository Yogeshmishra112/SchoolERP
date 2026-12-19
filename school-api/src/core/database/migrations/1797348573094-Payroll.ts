import type { MigrationInterface, QueryRunner } from 'typeorm';

const TENANT = ["salary_heads","salary_structures","payslips","salary_advances","security_deposits","salary_transactions"];
const SESSION = ['payslips', 'salary_transactions'];
const STAFF = ['salary_structures', 'payslips', 'salary_advances', 'security_deposits', 'salary_transactions'];

/** Payroll: salary heads, staff salary structures, payslips, advances, security money and payouts. */
export class Payroll1797348573094 implements MigrationInterface {
  name = 'Payroll1797348573094';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "salary_heads" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "name" character varying(60) NOT NULL, "type" character varying(10) NOT NULL, "calc" character varying(20) NOT NULL DEFAULT 'Fixed', "rate" numeric(5,2) NOT NULL DEFAULT '0', "prorate" boolean NOT NULL DEFAULT true, "system" character varying(10), "sort_order" integer NOT NULL DEFAULT '0', "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_26259f6aab5aef14cd662dc7131" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_1b345ed82d26b243e6098b934a" ON "salary_heads"  ("school_id") `);
    await q.query(`CREATE UNIQUE INDEX "uq_salary_head_name" ON "salary_heads"  ("school_id", "name") WHERE deleted_at IS NULL`);
    await q.query(`CREATE TABLE "salary_structures" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "staff_id" uuid NOT NULL, "lines" jsonb NOT NULL DEFAULT '[]'::jsonb, "effective_from" date, CONSTRAINT "PK_1800f745fd1ebe08981cd422acd" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_d6f79730f7d1c9a626abcb1bce" ON "salary_structures"  ("school_id") `);
    await q.query(`CREATE UNIQUE INDEX "uq_salary_structure_staff" ON "salary_structures"  ("school_id", "staff_id") WHERE deleted_at IS NULL`);
    await q.query(`CREATE TABLE "payslips" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "session_id" uuid NOT NULL, "slip_no" character varying(30) NOT NULL, "staff_id" uuid NOT NULL, "month" character varying(7) NOT NULL, "days_in_month" integer NOT NULL, "unpaid_days" numeric(5,2) NOT NULL DEFAULT '0', "pay_days" numeric(5,2) NOT NULL DEFAULT '0', "lines" jsonb NOT NULL DEFAULT '[]'::jsonb, "earnings" numeric(12,2) NOT NULL DEFAULT '0', "deductions" numeric(12,2) NOT NULL DEFAULT '0', "net" numeric(12,2) NOT NULL DEFAULT '0', "paid" numeric(12,2) NOT NULL DEFAULT '0', "status" character varying(10) NOT NULL DEFAULT 'Requested', "advance_id" uuid, "security_id" uuid, "remarks" text, "reject_reason" text, "created_by" uuid NOT NULL, "approved_by" uuid, CONSTRAINT "PK_2b1cd07059daf60cc440c9976e1" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_c91a5f11acb103ed6040c8ef49" ON "payslips"  ("school_id") `);
    await q.query(`CREATE INDEX "IDX_d7f8f5ff2093c777ca32794f35" ON "payslips"  ("session_id") `);
    await q.query(`CREATE INDEX "IDX_6105238be5c22541e9a105d050" ON "payslips"  ("school_id", "month") `);
    await q.query(`CREATE UNIQUE INDEX "uq_payslip_staff_month" ON "payslips"  ("school_id", "staff_id", "month") WHERE deleted_at IS NULL AND status <> 'Rejected'`);
    await q.query(`CREATE UNIQUE INDEX "uq_payslip_no" ON "payslips"  ("school_id", "slip_no") `);
    await q.query(`CREATE TABLE "salary_advances" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "staff_id" uuid NOT NULL, "amount" numeric(12,2) NOT NULL DEFAULT '0', "monthly_recovery" numeric(12,2) NOT NULL DEFAULT '0', "recovered" numeric(12,2) NOT NULL DEFAULT '0', "given_on" date NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'Open', "remarks" text, CONSTRAINT "PK_325edae8cea0d58b9a8bba7dc30" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_f5a9a1f1601358fce2a84ead56" ON "salary_advances"  ("school_id") `);
    await q.query(`CREATE INDEX "IDX_f1bcc0b387353ffb44ba01a576" ON "salary_advances"  ("school_id", "staff_id") `);
    await q.query(`CREATE TABLE "security_deposits" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "staff_id" uuid NOT NULL, "target" numeric(12,2) NOT NULL DEFAULT '0', "monthly_deduction" numeric(12,2) NOT NULL DEFAULT '0', "held" numeric(12,2) NOT NULL DEFAULT '0', "since" date NOT NULL, "status" character varying(12) NOT NULL DEFAULT 'Collecting', "refunded_on" date, CONSTRAINT "PK_75a1c7ef6b1fae74e66e812920c" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_a74e6e65032c7262cf03f64382" ON "security_deposits"  ("school_id") `);
    await q.query(`CREATE INDEX "IDX_0e83e6f97231ad9263afb83b64" ON "security_deposits"  ("school_id", "staff_id") `);
    await q.query(`CREATE TABLE "salary_transactions" ("id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "school_id" uuid NOT NULL, "session_id" uuid NOT NULL, "txn_no" character varying(30) NOT NULL, "staff_id" uuid NOT NULL, "kind" character varying(16) NOT NULL, "payslip_id" uuid, "advance_id" uuid, "security_id" uuid, "paid_on" date NOT NULL, "amount" numeric(12,2) NOT NULL DEFAULT '0', "mode" character varying(20) NOT NULL, "reference" character varying(60), "remarks" text, "paid_by" uuid NOT NULL, CONSTRAINT "PK_3bd468b8fca18f236d4c80f1c0d" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_2aa8a298e453c8d25fedddf6c0" ON "salary_transactions"  ("school_id") `);
    await q.query(`CREATE INDEX "IDX_e3dec233a07ca12a6e781d58a8" ON "salary_transactions"  ("session_id") `);
    await q.query(`CREATE INDEX "IDX_33ce58864c0b8a0bb4a834b4eb" ON "salary_transactions"  ("school_id", "paid_on") `);
    await q.query(`CREATE UNIQUE INDEX "uq_salary_txn_no" ON "salary_transactions"  ("school_id", "txn_no") `);

    for (const t of TENANT) await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_school" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT`);
    for (const t of SESSION) await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_session" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT`);
    for (const t of STAFF) await q.query(`ALTER TABLE "${t}" ADD CONSTRAINT "fk_${t}_staff" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "salary_transactions" ADD CONSTRAINT "fk_salary_transactions_payslip" FOREIGN KEY ("payslip_id") REFERENCES "payslips"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "salary_transactions" ADD CONSTRAINT "fk_salary_transactions_advance" FOREIGN KEY ("advance_id") REFERENCES "salary_advances"("id") ON DELETE RESTRICT`);
    await q.query(`ALTER TABLE "salary_transactions" ADD CONSTRAINT "fk_salary_transactions_security" FOREIGN KEY ("security_id") REFERENCES "security_deposits"("id") ON DELETE RESTRICT`);

    await q.query(`ALTER TABLE "salary_heads" ADD CONSTRAINT "chk_salary_head_type" CHECK ("type" IN ('Earning', 'Deduction'))`);
    await q.query(`ALTER TABLE "salary_heads" ADD CONSTRAINT "chk_salary_head_calc" CHECK ("calc" IN ('Fixed', 'PercentOfBasic'))`);
    await q.query(`ALTER TABLE "salary_heads" ADD CONSTRAINT "chk_salary_head_system" CHECK ("system" IS NULL OR "system" IN ('basic', 'advance', 'security'))`);
    await q.query(`CREATE UNIQUE INDEX "uq_salary_head_system" ON "salary_heads" ("school_id", "system") WHERE deleted_at IS NULL AND "system" IS NOT NULL`);
    await q.query(`ALTER TABLE "payslips" ADD CONSTRAINT "chk_payslip_status" CHECK ("status" IN ('Requested', 'Approved', 'Rejected', 'Paid'))`);
    await q.query(`ALTER TABLE "payslips" ADD CONSTRAINT "chk_payslip_month" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')`);
    await q.query(`ALTER TABLE "payslips" ADD CONSTRAINT "chk_payslip_money" CHECK ("net" >= 0 AND "paid" >= 0 AND "paid" <= "net" AND "net" = "earnings" - "deductions")`);
    await q.query(`ALTER TABLE "salary_advances" ADD CONSTRAINT "chk_salary_advance" CHECK ("amount" > 0 AND "recovered" >= 0 AND "recovered" <= "amount" AND "status" IN ('Open', 'Closed'))`);
    await q.query(`ALTER TABLE "security_deposits" ADD CONSTRAINT "chk_security_deposit" CHECK ("target" > 0 AND "held" >= 0 AND "held" <= "target" AND "status" IN ('Collecting', 'Held', 'Refunded'))`);
    await q.query(`ALTER TABLE "salary_transactions" ADD CONSTRAINT "chk_salary_txn" CHECK ("amount" > 0 AND "kind" IN ('Salary', 'Advance', 'Security refund'))`);
  }

  async down(q: QueryRunner): Promise<void> {
    for (const t of [...TENANT].reverse()) await q.query(`DROP TABLE "${t}" CASCADE`);
  }
}
