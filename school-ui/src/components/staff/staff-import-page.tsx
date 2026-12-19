"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, FileUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/shared/glass-panel";
import { PageHeader } from "@/components/shared/page-header";
import { api, ApiError, errorMessage, type Page } from "@/lib/api/client";
import { useApiScope } from "@/lib/api/scope";
import { csvObjects, downloadText, toCsv, toIsoDate } from "@/lib/students/csv";

const COLUMNS: Array<{ header: string; example: string; required?: boolean }> =
  [
    { header: "First Name", example: "Anita", required: true },
    { header: "Middle Name", example: "" },
    { header: "Last Name", example: "Sharma" },
    { header: "Gender", example: "Female" },
    { header: "Date of Birth", example: "12-03-1990" },
    { header: "Mobile", example: "9876500101", required: true },
    { header: "Email", example: "anita.sharma@example.com", required: true },
    { header: "Primary Role", example: "Teacher" },
    { header: "Designation", example: "TGT English" },
    { header: "Department", example: "" },
    { header: "Joining Date", example: "01-04-2026", required: true },
    { header: "Employment Type", example: "Full Time" },
    { header: "Payment Mode", example: "Bank Transfer" },
    { header: "Monthly Salary", example: "25000" },
    { header: "PAN", example: "" },
    { header: "Address", example: "45 Civil Lines" },
    { header: "City", example: "Lucknow" },
    { header: "State", example: "Uttar Pradesh" },
    { header: "PIN", example: "226001", required: true },
    { header: "Bank Account No", example: "" },
    { header: "Bank Name", example: "" },
    { header: "IFSC", example: "" },
    { header: "Biometric ID", example: "" },
  ];

const ROLES = [
  "Principal",
  "Teacher",
  "Receptionist",
  "Accountant",
  "HR",
  "Other-Staff",
];
type Problem = { row: number; message: string };

/** One CSV row → the POST /staff body. Names (role, department) are matched here so mistakes point at the row. */
function toStaff(
  r: Record<string, string>,
  departments: Array<{ id: string; name: string }>,
  row: number,
  problems: Problem[],
) {
  const v = (h: string) => (r[h] ?? "").trim();
  for (const c of COLUMNS)
    if (c.required && !v(c.header))
      problems.push({ row, message: `${c.header} is empty` });
  const role = v("Primary Role");
  const roleMatch = ROLES.find((x) => x.toLowerCase() === role.toLowerCase());
  if (role && !roleMatch)
    problems.push({
      row,
      message: `Primary Role "${role}" must be one of ${ROLES.join(", ")}`,
    });
  const dept = v("Department");
  const deptMatch = departments.find(
    (d) => d.name.toLowerCase() === dept.toLowerCase(),
  );
  if (dept && !deptMatch)
    problems.push({
      row,
      message: `Department "${dept}" is not in School Management › Departments`,
    });
  const gender = v("Gender");
  const current = {
    line: v("Address") || null,
    city: v("City") || null,
    state: v("State") || null,
    pin: v("PIN"),
  };
  const bank = {
    accountNo: v("Bank Account No") || null,
    bankName: v("Bank Name") || null,
    ifsc: v("IFSC").toUpperCase() || null,
  };
  return {
    firstName: v("First Name"),
    middleName: v("Middle Name") || null,
    lastName: v("Last Name") || null,
    gender: gender
      ? gender[0]!.toUpperCase() + gender.slice(1).toLowerCase()
      : null,
    dob: v("Date of Birth") ? toIsoDate(v("Date of Birth")) : null,
    mobile: v("Mobile")
      .replace(/[\s-]/g, "")
      .replace(/^\+?91(?=\d{10}$)/, ""),
    email: v("Email"),
    primaryRole: roleMatch ?? null,
    designation: v("Designation") || null,
    departmentId: deptMatch?.id ?? null,
    joiningDate: toIsoDate(v("Joining Date")),
    ...(v("Employment Type") ? { employmentType: v("Employment Type") } : {}),
    ...(v("Payment Mode") ? { paymentMode: v("Payment Mode") } : {}),
    salary: Number(v("Monthly Salary").replace(/,/g, "") || 0),
    pan: v("PAN"),
    biometricId: v("Biometric ID") || null,
    address: { current, sameAddress: true, permanent: current },
    bank: Object.fromEntries(Object.entries(bank).filter(([, x]) => x)),
  };
}

export function StaffImportPage() {
  const file = useRef<HTMLInputElement>(null);
  const { scope, enabled } = useApiScope();
  const qc = useQueryClient();
  const departments = useQuery({
    queryKey: [...scope, "departments"],
    queryFn: async () =>
      (
        await api.get<Page<{ id: string; name: string }>>("/departments", {
          pageSize: 100,
        })
      ).items,
    enabled,
  });
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [names, setNames] = useState<string[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<
    Array<{ row: number; empCode: string; name: string }>
  >([]);

  function template() {
    downloadText(
      "staff-import-template.csv",
      toCsv([
        COLUMNS.map((c) => (c.required ? `${c.header} *` : c.header)),
        COLUMNS.map((c) => c.example),
      ]),
    );
  }

  async function read(f: File) {
    setDone([]);
    setChecked(false);
    setFileName(f.name);
    const objs = csvObjects(await f.text());
    const found: Problem[] = [];
    const missing = COLUMNS.filter(
      (c) => c.required && objs[0] && !(c.header in objs[0]),
    );
    if (missing.length)
      found.push({
        row: 0,
        message: `Missing column: ${missing.map((c) => c.header).join(", ")}. Use the template.`,
      });
    setRows(
      objs.map((o, i) => toStaff(o, departments.data ?? [], i + 1, found)),
    );
    setNames(
      objs.map((o) =>
        [o["First Name"], o["Last Name"]].filter(Boolean).join(" "),
      ),
    );
    setProblems(
      objs.length
        ? found
        : [{ row: 0, message: "The file has no staff rows." }],
    );
  }

  async function send(dryRun: boolean) {
    setBusy(true);
    try {
      const res = await api.post<{
        ok: number;
        created: number;
        items: Array<{ row: number; empCode: string; name: string }>;
      }>("/staff/bulk", { rows, dryRun });
      setProblems([]);
      if (dryRun) {
        setChecked(true);
        toast.success(
          `All ${res.ok} rows look right. Press Import to add them.`,
        );
      } else {
        setDone(res.items);
        setRows([]);
        setChecked(false);
        toast.success(`${res.created} staff added.`);
        await qc.invalidateQueries({ queryKey: scope });
      }
    } catch (err) {
      if (err instanceof ApiError && err.details.length) {
        setProblems(
          err.details.map((d) => ({
            row: Number((d as { row?: number }).row ?? 0),
            message: `${d.path ? `${d.path}: ` : ""}${d.message ?? ""}`,
          })),
        );
      }
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Import staff"
        description="Add many staff at once from a spreadsheet."
      >
        <Button
          variant="ghost"
          render={<Link href="/hr/staff-management" />}
          nativeButton={false}
        >
          <ArrowLeft data-icon="inline-start" /> Staff Management
        </Button>
      </PageHeader>
      <GlassPanel className="grid gap-4 p-4">
        <ol className="grid gap-1 text-sm text-muted-foreground">
          <li>
            1. Download the template and fill one row per staff member (Excel is
            fine: save it as CSV).
          </li>
          <li>
            2. Primary Role is one of {ROLES.join(", ")}. Department must match
            School Management › Departments. Dates can be DD-MM-YYYY.
          </li>
          <li>
            3. Upload, press Check, fix any row it points to, then Import.
            Nothing is saved unless every row is correct. Employee codes are
            given automatically.
          </li>
          <li>
            4. Afterwards give teachers a login from Access Control › Permission
            so they can take attendance.
          </li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={template}>
            <Download /> Download template
          </Button>
          <input
            ref={file}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void read(f);
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            onClick={() => file.current?.click()}
            disabled={departments.isLoading}
          >
            <Upload /> Upload CSV
          </Button>
          {rows.length ? (
            <>
              <Button
                variant="outline"
                disabled={busy || problems.length > 0}
                onClick={() => void send(true)}
              >
                Check {rows.length} rows
              </Button>
              <Button
                disabled={busy || !checked}
                onClick={() => void send(false)}
              >
                <FileUp /> Import {rows.length} staff
              </Button>
            </>
          ) : null}
        </div>
        {fileName && rows.length ? (
          <p className="text-sm">
            <b>{fileName}</b>: {rows.length} staff (
            {names.slice(0, 4).join(", ")}
            {names.length > 4 ? "…" : ""})
          </p>
        ) : null}
        {problems.length ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <p className="mb-1 font-medium text-destructive">
              Fix these and upload again
            </p>
            <ul className="grid gap-0.5">
              {problems.slice(0, 30).map((p, i) => (
                <li key={i}>
                  {p.row
                    ? `Row ${p.row}${names[p.row - 1] ? ` (${names[p.row - 1]})` : ""}: `
                    : ""}
                  {p.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {done.length ? (
          <div className="rounded-md border p-3 text-sm">
            <p className="mb-1 font-medium">Added</p>
            <ul className="grid gap-0.5">
              {done.map((d) => (
                <li key={d.empCode}>
                  <span className="font-mono text-xs">{d.empCode}</span>{" "}
                  {d.name}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </GlassPanel>
    </div>
  );
}
