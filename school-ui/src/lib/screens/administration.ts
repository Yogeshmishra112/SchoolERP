import {
  CalendarCheck,
  CalendarPlus,
  Fingerprint,
  MessageSquarePlus,
  Plus,
  Printer,
  Send,
  ShieldCheck,
  UserPlus,
  Wallet,
  FileUp,
} from "lucide-react";
import {
  CLASS_STREAM_OPTIONS,
  DEPARTMENTS,
  SESSIONS,
  STAFF,
  STUDENTS,
  TODAY,
  daysAgo,
} from "@/lib/mock/data";
import { createRng, pad } from "@/lib/mock/random";
import { formatINR } from "@/lib/format";
import { actions, editDelete, numbered, srNo, viewEdit } from "./helpers";
import type { FormSpec, ScreenRegistry } from "./types";
import { activeStaffSource, inactiveStaffSource } from "./sources";

const rng = createRng(3131);
const staffNames = STAFF.map((s) => s.name);

// ------------------------------------------------------------------ Reception

const COMPLAINT_FORM: FormSpec = {
  title: "Add Complaint",
  description: "Raise a complaint on behalf of a student.",
  size: "lg",
  submitLabel: "Create Complaint",
  sections: [
    {
      fields: [
        {
          name: "student",
          label: "Select Student",
          type: "search",
          required: true,
          span: 2,
        },
        {
          name: "for",
          label: "Complain For",
          type: "select",
          options: [
            "Teacher",
            "Fee",
            "Student",
            "Transport",
            "Sport",
            "Hostel",
            "Reception",
            "Office",
            "Other",
          ],
          required: true,
        },
        {
          name: "priority",
          label: "Priority",
          type: "radio",
          options: ["High", "Medium", "Low"],
          required: true,
        },
        {
          name: "short",
          label: "Short Description",
          type: "text",
          required: true,
          span: 2,
        },
        { name: "full", label: "Full Description", type: "textarea", span: 3 },
        {
          name: "attachment",
          label: "Attachment",
          type: "file",
          placeholder: "Image or PDF, 0.5 MB",
        },
      ],
    },
  ],
};

const VISITOR_FORM: FormSpec = {
  title: "Add New Visitor",
  size: "lg",
  submitLabel: "Add Visitor",
  sections: [
    {
      fields: [
        {
          name: "photo",
          label: "Photo",
          type: "file",
          placeholder: "Up to 0.5 MB",
        },
        { name: "name", label: "Visitor Name", type: "text", required: true },
        { name: "mobile", label: "Mobile Number", type: "tel", required: true },
        { name: "city", label: "From (City)", type: "text", required: true },
        {
          name: "people",
          label: "Number of People",
          type: "number",
          required: true,
          defaultValue: "1",
        },
        {
          name: "meetTo",
          label: "Meet To",
          type: "radio",
          options: ["Student", "Staff"],
          required: true,
        },
        {
          name: "class",
          label: "Class (if student)",
          type: "select",
          options: CLASS_STREAM_OPTIONS,
        },
        {
          name: "section",
          label: "Section",
          type: "select",
          options: ["A", "B"],
        },
        { name: "person", label: "Student / Staff", type: "search" },
        { name: "note", label: "Note", type: "text", required: true, span: 2 },
        {
          name: "purpose",
          label: "Meeting Purpose",
          type: "text",
          required: true,
        },
      ],
    },
  ],
};

const attendanceRows = (date: string) =>
  numbered(
    STAFF.filter((s) => s.active).map((s, i) => {
      const status =
        i % 11 === 3
          ? "Absent"
          : i % 13 === 5
            ? "Leave"
            : i % 9 === 2
              ? "Half Day"
              : "Present";
      const inT =
        status === "Present" || status === "Half Day"
          ? `08:${pad(5 + ((i * 7) % 40), 2)}`
          : "—";
      const outT =
        status === "Present"
          ? `14:${pad(10 + ((i * 5) % 45), 2)}`
          : status === "Half Day"
            ? "11:30"
            : "—";
      return {
        id: `${s.id}-${date}`,
        empId: s.empCode,
        role: s.primaryRole,
        department: s.department,
        name: s.name,
        inTime: inT,
        outTime: outT,
        hours:
          status === "Present"
            ? `${6 + (i % 2)}h ${pad((i * 11) % 60, 2)}m`
            : status === "Half Day"
              ? "3h 20m"
              : "—",
        status,
        via: i % 3 ? "Biometric" : "Manual",
        remarks: "",
      };
    }),
  );

export const receptionScreens: ScreenRegistry = {
  "/reception/complaints": {
    title: "Complaints",
    module: "Reception",
    description:
      "School complaints about a student — not vendor support tickets.",
    actions: [
      { label: "Add Complaint", icon: MessageSquarePlus, form: COMPLAINT_FORM },
    ],
    tabs: [
      {
        id: "list",
        label: "Complaints",
        filters: [
          {
            key: "priority",
            label: "Priority",
            options: ["High", "Medium", "Low"],
          },
          {
            key: "status",
            label: "Status",
            options: ["Open", "In Progress", "Resolved", "Closed"],
          },
        ],
        columns: [
          { key: "sr", header: "Sr No", kind: "muted" },
          { key: "no", header: "Complaint No.", kind: "mono" },
          { key: "studentName", header: "Student Name", kind: "stacked" },
          { key: "by", header: "Complain By" },
          { key: "for", header: "Complain For" },
          { key: "priority", header: "Priority", kind: "status" },
          { key: "status", header: "Status", kind: "status" },
          { key: "createdOn", header: "Created On", kind: "date" },
          { key: "due", header: "Due Date", kind: "date" },
          { key: "assigned", header: "Assigned To" },
          actions([...viewEdit, { label: "Resolve" }]),
        ],
        rows: () =>
          numbered(
            Array.from({ length: 22 }, (_, i) => {
              const s = STUDENTS[(i * 17) % STUDENTS.length]!;
              return {
                id: `cmp-${i}`,
                no: `CMP-${pad(i + 1, 4)}`,
                studentName: { title: s.name, sub: s.classLabel },
                by: rng.pick(["Father", "Mother", "Guardian", "Class teacher"]),
                for: rng.pick([
                  "Teacher",
                  "Fee",
                  "Student",
                  "Transport",
                  "Sport",
                  "Hostel",
                  "Reception",
                  "Office",
                  "Other",
                ]),
                priority: rng.pick(["High", "Medium", "Low"]),
                status: rng.pick(["Open", "In Progress", "Resolved", "Closed"]),
                createdOn: daysAgo(rng.int(0, 40)),
                due: daysAgo(-rng.int(0, 7)),
                assigned: rng.pick(STAFF.slice(0, 6)).name,
              };
            }),
          ),
      },
    ],
  },

  "/reception/staff-attendance": {
    title: "Staff Attendance",
    module: "Reception",
    stats: () => {
      const rows = attendanceRows(TODAY);
      const count = (s: string) =>
        String(rows.filter((r) => r.status === s).length);
      return [
        { label: "Present", value: count("Present"), tone: "success" },
        { label: "Absent", value: count("Absent"), tone: "danger" },
        { label: "Half day", value: count("Half Day"), tone: "warning" },
        { label: "On leave", value: count("Leave"), tone: "info" },
      ];
    },
    tabs: [
      {
        id: "view",
        label: "View Attendance",
        views: ["By Date", "By Month", "By Session"],
        filters: [
          { key: "department", label: "Department", options: [...DEPARTMENTS] },
          {
            key: "status",
            label: "Status",
            options: ["Present", "Absent", "Half Day", "Leave"],
          },
        ],
        columns: [
          srNo,
          { key: "empId", header: "Emp. ID", kind: "mono" },
          { key: "role", header: "Primary Role" },
          { key: "department", header: "Department" },
          { key: "name", header: "Name", kind: "strong" },
          { key: "inTime", header: "In Time" },
          { key: "outTime", header: "Out Time" },
          { key: "hours", header: "Total Hours" },
          { key: "status", header: "Status", kind: "status" },
          { key: "via", header: "Recorded Via" },
          { key: "remarks", header: "Remarks", kind: "muted" },
        ],
        rows: () => attendanceRows(TODAY),
      },
      {
        id: "create",
        label: "Create Attendance",
        actions: [
          {
            label: "Save attendance",
            icon: CalendarCheck,
            toast: "Attendance saved (demo)",
          },
        ],
        note: "Mark today’s attendance for staff not captured by the biometric device.",
        selectable: true,
        columns: [
          { key: "empId", header: "Emp. ID", kind: "mono" },
          { key: "name", header: "Name", kind: "strong" },
          { key: "department", header: "Department" },
          { key: "status", header: "Status", kind: "status" },
        ],
        rows: () => attendanceRows(TODAY).filter((r) => r.via === "Manual"),
      },
    ],
  },

  "/reception/visitor-control": {
    title: "Visitor Control",
    module: "Reception",
    dateFilter: true,
    actions: [{ label: "Add New Visitor", icon: UserPlus, form: VISITOR_FORM }],
    tabs: [
      {
        id: "list",
        label: "Visitors",
        columns: [
          srNo,
          { key: "date", header: "Date", kind: "date" },
          { key: "name", header: "Visitor Name", kind: "stacked" },
          { key: "mobile", header: "Contact No", kind: "mono" },
          { key: "meetTo", header: "Meet To", kind: "stacked" },
          { key: "inTime", header: "In Time" },
          { key: "out", header: "Out Time / Status", kind: "status" },
          { key: "pass", header: "Gate Pass", kind: "mono" },
          actions([
            { label: "Print gate pass", icon: Printer },
            { label: "Mark out" },
          ]),
        ],
        rows: () =>
          numbered(
            Array.from({ length: 16 }, (_, i) => {
              const s = STUDENTS[(i * 23) % STUDENTS.length]!;
              const toStudent = i % 3 !== 0;
              return {
                id: `vis-${i}`,
                date: daysAgo(Math.floor(i / 4)),
                name: {
                  title: `${rng.pick(["Ramesh", "Sita", "Mohd.", "Gurpreet", "Anil", "Lata"])} ${rng.pick(["Verma", "Devi", "Iqbal", "Kaur", "Yadav"])}`,
                  sub: `${rng.pick(["Lucknow", "Barabanki", "Sitapur"])} · ${1 + (i % 3)} people`,
                },
                mobile: `90000${pad(rng.int(0, 99999), 5)}`,
                meetTo: toStudent
                  ? { title: s.name, sub: s.classLabel }
                  : { title: rng.pick(STAFF).name, sub: "Staff" },
                inTime: `${10 + (i % 5)}:${pad((i * 13) % 60, 2)}`,
                out:
                  i < 3 ? "Inside" : `${12 + (i % 4)}:${pad((i * 7) % 60, 2)}`,
                pass: `GP-${pad(1200 + i, 5)}`,
              };
            }),
          ),
      },
    ],
  },
};

// ------------------------------------------------------------------ HR

export const hrScreens: ScreenRegistry = {
  "/hr/joining-approval": {
    title: "Joining Approval",
    module: "Human Resources",
    tabs: [
      {
        id: "joining",
        label: "Joining Approval",
        columns: [
          srNo,
          { key: "person", header: "Enquiry Person", kind: "stacked" },
          { key: "for", header: "Requested For" },
          { key: "on", header: "Requested On", kind: "date" },
          { key: "status", header: "Status", kind: "status" },
          actions([
            { label: "View request" },
            { label: "Approve" },
            { label: "Reject", destructive: true },
          ]),
        ],
        rows: () =>
          numbered([
            {
              id: "ja-1",
              person: {
                title: "Neha Saxena",
                sub: "neha.s@demo.schoolerp.test",
              },
              for: "Primary Teacher",
              on: daysAgo(2),
              status: "Pending",
            },
            {
              id: "ja-2",
              person: {
                title: "Arvind Pal",
                sub: "arvind.p@demo.schoolerp.test",
              },
              for: "Driver",
              on: daysAgo(5),
              status: "Pending",
            },
            {
              id: "ja-3",
              person: {
                title: "Ritu Chauhan",
                sub: "ritu.c@demo.schoolerp.test",
              },
              for: "Receptionist",
              on: daysAgo(12),
              status: "Approved",
            },
          ]),
      },
      {
        id: "profile",
        label: "Profile Approval",
        columns: [
          srNo,
          { key: "name", header: "Staff", kind: "strong" },
          { key: "change", header: "Requested change" },
          { key: "on", header: "Requested On", kind: "date" },
          { key: "status", header: "Status", kind: "status" },
          actions([
            { label: "Approve" },
            { label: "Reject", destructive: true },
          ]),
        ],
        rows: () =>
          numbered(
            STAFF.slice(6, 10).map((s, i) => ({
              id: `pa-${i}`,
              name: s.name,
              change: ["Bank details", "Address", "Mobile number", "Photo"][i],
              on: daysAgo(i + 1),
              status: "Pending",
            })),
          ),
      },
    ],
  },

  "/hr/staff-management": {
    title: "Staff Management",
    module: "Human Resources",
    actions: [
      { label: "Import", icon: FileUp, href: "/hr/staff/import" },
      { label: "Add New", icon: UserPlus, href: "/hr/staff/new" },
    ],
    tabs: [
      {
        id: "active",
        label: "Active Staff",
        rowHref: "/hr/staff/{id}",
        filters: [
          {
            key: "role",
            label: "Primary Role",
            options: [
              "Principal",
              "Other-Staff",
              "Teacher",
              "Receptionist",
              "Accountant",
              "HR",
            ],
          },
          { key: "department", label: "Department", options: [...DEPARTMENTS] },
        ],
        columns: [
          srNo,
          { key: "role", header: "Primary Role", kind: "status" },
          { key: "empCode", header: "Employee Code", kind: "mono" },
          { key: "name", header: "Name", kind: "avatar" },
          { key: "designation", header: "Designation" },
          { key: "department", header: "Department" },
          { key: "contact", header: "Contact", kind: "stacked" },
          { key: "gender", header: "Gender" },
          { key: "paymentMode", header: "Payment Mode" },
          actions([
            { label: "View profile", href: "/hr/staff/{id}" },
            { label: "Remove staff", destructive: true },
          ]),
        ],
        rows: () =>
          numbered(
            STAFF.filter((s) => s.active).map((s) => ({
              id: s.id,
              role: s.primaryRole,
              empCode: s.empCode,
              name: { title: s.name, sub: s.employmentType },
              designation: s.designation,
              department: s.department,
              contact: { title: s.mobile, sub: s.email },
              gender: s.gender,
              paymentMode: s.paymentMode,
            })),
          ),
        source: activeStaffSource,
        searchPlaceholder: "Search name, code or mobile",
      },
      {
        id: "inactive",
        label: "De-Active Staff",
        columns: [
          srNo,
          { key: "empCode", header: "Employee Code", kind: "mono" },
          { key: "name", header: "Name", kind: "avatar" },
          { key: "designation", header: "Designation" },
          actions([{ label: "View profile", href: "/hr/staff/{id}" }]),
        ],
        rows: () => numbered(STAFF.filter((s) => !s.active)),
        source: inactiveStaffSource,
        rowHref: "/hr/staff/{id}",
      },
      {
        id: "idcard",
        label: "ID Card",
        selectable: true,
        actions: [
          {
            label: "Preview & Print",
            icon: Printer,
            toast: "Staff ID cards (demo)",
          },
        ],
        columns: [
          { key: "empCode", header: "Employee Code", kind: "mono" },
          { key: "name", header: "Name", kind: "strong" },
          { key: "designation", header: "Designation" },
          { key: "department", header: "Department" },
        ],
        rows: () => STAFF.filter((s) => s.active).map((s) => ({ ...s })),
      },
    ],
  },

  "/hr/staff-leave": {
    title: "Staff Leave",
    module: "Human Resources",
    description: "Leave arrives as applications from staff.",
    tabs: [
      {
        id: "list",
        label: "Applications",
        filters: [
          {
            key: "status",
            label: "Status",
            options: ["Pending", "Approved", "Rejected"],
          },
        ],
        columns: [
          srNo,
          { key: "name", header: "Applicant Name", kind: "strong" },
          { key: "type", header: "Leave Type" },
          { key: "period", header: "Leave Period" },
          { key: "days", header: "Days", kind: "number" },
          { key: "applied", header: "Apply Date", kind: "date" },
          { key: "status", header: "Status", kind: "status" },
          { key: "attachment", header: "Attachment", kind: "bool" },
          actions([
            { label: "Approve" },
            { label: "Reject", destructive: true },
          ]),
        ],
        rows: () =>
          numbered(
            Array.from({ length: 14 }, (_, i) => {
              const days = 1 + (i % 3);
              return {
                id: `lv-${i}`,
                name: STAFF[(i * 5) % STAFF.length]!.name,
                type: ["Casual Leave", "Sick Leave", "Privilege Leave"][i % 3],
                period: `${daysAgo(-i)} → ${daysAgo(-i - days + 1)}`,
                days,
                applied: daysAgo(i + 2),
                status: ["Pending", "Approved", "Approved", "Rejected"][i % 4],
                attachment: i % 3 === 1,
              };
            }),
          ),
      },
    ],
  },

  "/hr/payroll": {
    title: "Payroll",
    module: "Human Resources",
    tabs: [
      {
        id: "payroll",
        label: "Payroll",
        selectable: true,
        stats: () => [
          {
            label: "Total Amount",
            value: formatINR(STAFF.reduce((n, s) => n + s.salary, 0)),
            tone: "primary",
            icon: Wallet,
          },
          { label: "Requested", value: "6", tone: "warning" },
          { label: "Approved", value: "9", tone: "info" },
          { label: "Paid", value: "12", tone: "success" },
          { label: "Not Created", value: "4", tone: "neutral" },
          { label: "Rejected", value: "1", tone: "danger" },
        ],
        actions: [
          {
            label: "Print For Bulk",
            icon: Printer,
            variant: "outline",
            toast: "Bulk salary slips (demo)",
          },
          {
            label: "Create",
            icon: Plus,
            toast: "The payroll create screen is not specified yet.",
          },
        ],
        filters: [
          {
            key: "status",
            label: "Status",
            options: [
              "Requested",
              "Approved",
              "Paid",
              "Not Created",
              "Rejected",
            ],
          },
        ],
        columns: [
          srNo,
          { key: "name", header: "Employee Name", kind: "strong" },
          { key: "empCode", header: "Employee ID", kind: "mono" },
          { key: "session", header: "Session", hidden: true },
          { key: "month", header: "Month-Year" },
          { key: "department", header: "Department" },
          { key: "designation", header: "Designation", hidden: true },
          { key: "earning", header: "Total Earning", kind: "money" },
          { key: "deduction", header: "Total Deduction", kind: "money" },
          { key: "net", header: "Net Pay", kind: "money" },
          { key: "paid", header: "Paid", kind: "money" },
          { key: "status", header: "Status", kind: "status" },
          actions([
            { label: "View slip" },
            { label: "Approve" },
            { label: "Mark paid" },
          ]),
        ],
        rows: () =>
          numbered(
            STAFF.filter((s) => s.active).map((s, i) => {
              const status = [
                "Paid",
                "Paid",
                "Approved",
                "Requested",
                "Paid",
                "Not Created",
                "Approved",
                "Rejected",
              ][i % 8]!;
              const deduction = Math.round(s.salary * 0.05);
              const created = status !== "Not Created";
              return {
                id: s.id,
                name: s.name,
                empCode: s.empCode,
                session: "2026-2027",
                month: "Nov-2026",
                department: s.department,
                designation: s.designation,
                earning: created ? s.salary : 0,
                deduction: created ? deduction : 0,
                net: created ? s.salary - deduction : 0,
                paid: status === "Paid" ? s.salary - deduction : 0,
                status,
              };
            }),
          ),
      },
      {
        id: "advance",
        label: "Advance Salary",
        columns: [
          srNo,
          { key: "name", header: "Employee", kind: "strong" },
          { key: "amount", header: "Advance", kind: "money" },
          { key: "date", header: "Given On", kind: "date" },
          { key: "recovered", header: "Recovered", kind: "money" },
          { key: "status", header: "Status", kind: "status" },
        ],
        rows: () =>
          numbered(
            STAFF.slice(10, 14).map((s, i) => ({
              id: `adv-${i}`,
              name: s.name,
              amount: 5000 + i * 2500,
              date: daysAgo(30 + i * 10),
              recovered: i * 2500,
              status: i % 2 ? "Approved" : "Pending",
            })),
          ),
      },
      {
        id: "heads",
        label: "Salary Heads",
        actions: [
          {
            label: "Add head",
            icon: Plus,
            form: {
              title: "Add Salary Head",
              sections: [
                {
                  fields: [
                    {
                      name: "name",
                      label: "Head name",
                      type: "text",
                      required: true,
                    },
                    {
                      name: "type",
                      label: "Type",
                      type: "radio",
                      options: ["Earning", "Deduction"],
                      required: true,
                    },
                  ],
                },
              ],
            },
          },
        ],
        columns: [
          srNo,
          { key: "name", header: "Head", kind: "strong" },
          { key: "type", header: "Type", kind: "status" },
          actions(editDelete),
        ],
        rows: () =>
          numbered(
            [
              "Basic",
              "HRA",
              "Conveyance",
              "Special allowance",
              "PF",
              "ESI",
              "TDS",
              "Advance recovery",
            ].map((h, i) => ({
              id: `sh-${i}`,
              name: h,
              type: i < 4 ? "Earning" : "Deduction",
            })),
          ),
      },
      {
        id: "security",
        label: "Security Money",
        columns: [
          srNo,
          { key: "name", header: "Employee", kind: "strong" },
          { key: "amount", header: "Security held", kind: "money" },
          { key: "since", header: "Since", kind: "date" },
        ],
        rows: () =>
          numbered(
            STAFF.slice(5, 9).map((s, i) => ({
              id: `sec-${i}`,
              name: s.name,
              amount: 5000,
              since: s.joiningDate,
            })),
          ),
      },
      {
        id: "transactions",
        label: "Salary Transactions",
        columns: [
          srNo,
          { key: "date", header: "Date", kind: "date" },
          { key: "name", header: "Employee", kind: "strong" },
          { key: "amount", header: "Amount", kind: "money" },
          { key: "mode", header: "Mode" },
          { key: "ref", header: "Reference", kind: "mono" },
        ],
        rows: () =>
          numbered(
            STAFF.slice(0, 12).map((s, i) => ({
              id: `stx-${i}`,
              date: "2026-12-01",
              name: s.name,
              amount: Math.round(s.salary * 0.95),
              mode: s.paymentMode,
              ref: `SAL-NOV-${pad(i + 1, 3)}`,
            })),
          ),
      },
    ],
  },
};

// ------------------------------------------------------------------ Communication

const NOTICE_FORM: FormSpec = {
  title: "Send Notice",
  size: "lg",
  secondaryLabel: "Save As Draft",
  submitLabel: "Submit",
  sections: [
    {
      fields: [
        {
          name: "for",
          label: "Notice For",
          type: "radio",
          options: ["Whole School", "Group", "Class"],
          required: true,
        },
        { name: "expires", label: "Expires On", type: "date" },
        {
          name: "category",
          label: "Category",
          type: "select",
          options: [
            "Results",
            "Holiday",
            "ExamFee",
            "Exams",
            "Timetable",
            "Occasion",
            "Admissions",
            "Other",
          ],
          required: true,
        },
        {
          name: "subject",
          label: "Subject",
          type: "text",
          required: true,
          span: 3,
        },
        {
          name: "message",
          label: "Message",
          type: "textarea",
          required: true,
          span: 3,
        },
        {
          name: "comments",
          label: "Allow comments",
          type: "switch",
          hint: "Families and school can comment, ask a query, or mark as noted. Can be switched off later.",
          span: 2,
        },
        {
          name: "attachment",
          label: "Attachment",
          type: "file",
          placeholder: "Image up to 0.5 MB",
        },
      ],
    },
  ],
};

export const communicationScreens: ScreenRegistry = {
  "/communication/whats-new": {
    title: "What's New",
    module: "Communication",
    description: "Product and school announcements inbox.",
    tabs: [
      {
        id: "inbox",
        label: "Inbox",
        views: ["All types", "Unread first", "Show dismissed"],
        columns: [
          { key: "title", header: "Announcement", kind: "stacked" },
          { key: "type", header: "Type", kind: "status" },
          { key: "date", header: "Date", kind: "date" },
          { key: "read", header: "Read", kind: "bool" },
          actions([{ label: "View announcement" }, { label: "Dismiss" }]),
        ],
        rows: () => [
          {
            id: "wn-1",
            title: {
              title: "Class-wise due slip access for staff",
              sub: "Allow class teachers to print due slips for their class.",
            },
            type: "Product",
            date: daysAgo(1),
            read: false,
          },
          {
            id: "wn-2",
            title: {
              title: "Winter timing from 1 December",
              sub: "School hours change to 9:00–15:00.",
            },
            type: "School",
            date: daysAgo(15),
            read: true,
          },
          {
            id: "wn-3",
            title: {
              title: "New report card templates",
              sub: "Term-wise and combined layouts are available.",
            },
            type: "Product",
            date: daysAgo(28),
            read: true,
          },
        ],
      },
    ],
  },

  "/communication/notice-board": {
    title: "Notice Board",
    module: "Communication",
    actions: [{ label: "Send Notice", icon: Send, form: NOTICE_FORM }],
    tabs: [
      {
        id: "list",
        label: "Notices",
        columns: [
          srNo,
          { key: "createdOn", header: "Created On", kind: "date" },
          { key: "publish", header: "Publish Date", kind: "date" },
          { key: "category", header: "Category", kind: "status" },
          { key: "title", header: "Title", kind: "strong" },
          { key: "for", header: "Notice For" },
          { key: "views", header: "Views", kind: "stacked" },
          { key: "comments", header: "Comments", kind: "number" },
          { key: "expires", header: "Expires", kind: "date" },
          actions([...viewEdit, { label: "Turn off comments" }]),
        ],
        rows: () =>
          numbered(
            [
              ["Holiday", "Winter vacation from 31 Dec", "Whole School"],
              ["Exams", "Half-yearly results declared", "Whole School"],
              ["Occasion", "Annual Sports Meet on 19–20 Dec", "Whole School"],
              ["ExamFee", "Board exam fee due by 20 Dec", "Class 10th, 12th"],
              ["Timetable", "Revised winter timetable", "Group: Teachers"],
              ["Admissions", "Admissions open for 2027-2028", "Whole School"],
            ].map(([category, title, forWho], i) => {
              const v = 140 + i * 37;
              return {
                id: `nt-${i}`,
                createdOn: daysAgo(i * 4 + 1),
                publish: daysAgo(i * 4),
                category,
                title,
                for: forWho,
                views: {
                  title: String(v),
                  sub: `${Math.min(99, 40 + i * 9)}% of audience`,
                },
                comments: (i * 3) % 7,
                expires: daysAgo(-(10 + i)),
              };
            }),
          ),
      },
    ],
  },

  "/communication/text-sms": {
    title: "Text SMS",
    module: "Communication",
    stats: () => [
      { label: "SMS balance", value: "3,420", tone: "primary" },
      { label: "Sent this month", value: "1,180", tone: "info" },
      { label: "Delivered", value: "97.4%", tone: "success" },
    ],
    tabs: [
      {
        id: "compose",
        label: "Text SMS",
        actions: [
          {
            label: "Add Plan",
            icon: Plus,
            variant: "outline",
            toast:
              "SMS packs from 5,000 to 50,000 credits; buying is not part of the demo.",
          },
          {
            label: "Template Status",
            variant: "outline",
            toast: "Template status (demo)",
          },
          {
            label: "Compose",
            icon: Send,
            form: {
              title: "Send SMS",
              submitLabel: "Send SMS",
              sections: [
                {
                  fields: [
                    {
                      name: "audience",
                      label: "Audience",
                      type: "radio",
                      options: ["Whole School", "Class"],
                      required: true,
                    },
                    {
                      name: "class",
                      label: "Class",
                      type: "select",
                      options: CLASS_STREAM_OPTIONS,
                    },
                    {
                      name: "sender",
                      label: "Select Sender ID",
                      type: "select",
                      options: ["GRNFLD", "SCHERP"],
                      required: true,
                    },
                    {
                      name: "template",
                      label: "Template",
                      type: "select",
                      options: [
                        "Fee reminder",
                        "Holiday notice",
                        "Absent today",
                        "PTM invite",
                      ],
                      required: true,
                    },
                    {
                      name: "message",
                      label: "Compose Message",
                      type: "textarea",
                      span: 3,
                    },
                  ],
                },
              ],
            },
          },
        ],
        columns: [
          { key: "template", header: "Template", kind: "strong" },
          { key: "sender", header: "Sender ID", kind: "mono" },
          { key: "status", header: "Status", kind: "status" },
        ],
        rows: () => [
          {
            id: "st-1",
            template: "Fee reminder",
            sender: "GRNFLD",
            status: "Approved",
          },
          {
            id: "st-2",
            template: "Holiday notice",
            sender: "GRNFLD",
            status: "Approved",
          },
          {
            id: "st-3",
            template: "Absent today",
            sender: "GRNFLD",
            status: "Approved",
          },
          {
            id: "st-4",
            template: "PTM invite",
            sender: "SCHERP",
            status: "Pending",
          },
        ],
      },
      {
        id: "delivery",
        label: "Delivery Report",
        columns: [
          srNo,
          { key: "date", header: "Sent On", kind: "date" },
          { key: "template", header: "Template" },
          { key: "audience", header: "Audience" },
          { key: "count", header: "Sent", kind: "number" },
          { key: "delivered", header: "Delivered", kind: "number" },
        ],
        rows: () =>
          numbered(
            Array.from({ length: 10 }, (_, i) => ({
              id: `dr-${i}`,
              date: daysAgo(i * 3),
              template: ["Fee reminder", "Holiday notice", "Absent today"][
                i % 3
              ],
              audience: i % 2 ? "Whole School" : "Class 8th",
              count: 120 + i * 30,
              delivered: 115 + i * 29,
            })),
          ),
      },
      {
        id: "control",
        label: "Text SMS Control",
        columns: [
          { key: "event", header: "Automatic SMS", kind: "strong" },
          { key: "enabled", header: "Enabled", kind: "bool" },
        ],
        rows: () => [
          { id: "c1", event: "Fee received", enabled: true },
          { id: "c2", event: "Student absent", enabled: true },
          { id: "c3", event: "Birthday wish", enabled: false },
        ],
      },
    ],
  },

  "/communication/whatsapp": {
    title: "WhatsApp Message",
    module: "Communication",
    tabs: [
      {
        id: "templates",
        label: "WhatsApp Templates",
        columns: [
          { key: "sr", header: "#", kind: "muted" },
          { key: "name", header: "Name", kind: "strong" },
          { key: "template", header: "Template", kind: "muted" },
          { key: "type", header: "Type" },
          { key: "category", header: "Category" },
          { key: "status", header: "Status", kind: "status" },
          { key: "created", header: "Created At", kind: "date" },
          actions([{ label: "Send" }, { label: "Edit" }]),
        ],
        rows: () =>
          numbered([
            {
              id: "wa-1",
              name: "fee_reminder",
              template: "Dear parent, fee of {{1}} is due for {{2}}…",
              type: "Text",
              category: "Utility",
              status: "Approved",
              created: daysAgo(60),
            },
            {
              id: "wa-2",
              name: "absent_alert",
              template: "{{1}} was absent today ({{2}}).",
              type: "Text",
              category: "Utility",
              status: "Approved",
              created: daysAgo(55),
            },
            {
              id: "wa-3",
              name: "result_published",
              template: "Results for {{1}} are published…",
              type: "Document",
              category: "Utility",
              status: "Pending",
              created: daysAgo(5),
            },
          ]),
      },
      {
        id: "delivery",
        label: "Delivery Reports",
        columns: [
          srNo,
          { key: "date", header: "Sent On", kind: "date" },
          { key: "template", header: "Template" },
          { key: "sent", header: "Sent", kind: "number" },
          { key: "read", header: "Read", kind: "number" },
          { key: "failed", header: "Failed", kind: "number" },
        ],
        rows: () =>
          numbered(
            Array.from({ length: 8 }, (_, i) => ({
              id: `wd-${i}`,
              date: daysAgo(i * 4),
              template: i % 2 ? "absent_alert" : "fee_reminder",
              sent: 80 + i * 12,
              read: 60 + i * 10,
              failed: i % 3,
            })),
          ),
      },
    ],
  },
};

// ------------------------------------------------------------------ School Management

const SESSION_FORM: FormSpec = {
  title: "Session",
  size: "lg",
  submitLabel: "Update",
  sections: [
    {
      fields: [
        {
          name: "name",
          label: "Session Name",
          type: "text",
          required: true,
          defaultValue: "2027-2028",
        },
        { name: "start", label: "Start Date", type: "date", required: true },
        { name: "end", label: "End Date", type: "date", required: true },
        { name: "summerFrom", label: "Summer Time From", type: "time" },
        { name: "summerTo", label: "Summer Time To", type: "time" },
        { name: "limit", label: "Student Limit", type: "number" },
        { name: "winterFrom", label: "Winter Time From", type: "time" },
        { name: "winterTo", label: "Winter Time To", type: "time" },
        {
          name: "active",
          label: "Active school timing",
          type: "radio",
          options: ["Summer", "Winter"],
          required: true,
        },
      ],
    },
  ],
};

export const schoolScreens: ScreenRegistry = {
  "/school-management/session-settings": {
    title: "Session Setting",
    module: "School Management",
    description:
      "Exactly one session is active. Summer and winter clocks drive timetable and attendance windows.",
    actions: [
      {
        label: "New Session",
        icon: CalendarPlus,
        form: { ...SESSION_FORM, title: "New Session", submitLabel: "Create" },
      },
    ],
    tabs: [
      {
        id: "list",
        label: "Sessions",
        columns: [
          srNo,
          { key: "name", header: "Session", kind: "strong" },
          { key: "start", header: "Start Date", kind: "date" },
          { key: "end", header: "End Date", kind: "date" },
          { key: "summer", header: "Summer Time" },
          { key: "winter", header: "Winter Time" },
          { key: "limit", header: "Student Limit", kind: "number" },
          { key: "activate", header: "Activate", kind: "status" },
          actions([{ label: "Activate" }, { label: "Edit" }]),
        ],
        rows: () =>
          numbered(
            SESSIONS.map((s) => ({
              id: s.id,
              name: s.name,
              start: s.start,
              end: s.end,
              summer: `${s.summerFrom}–${s.summerTo}${s.activeTiming === "Summer" ? " ●" : ""}`,
              winter: `${s.winterFrom}–${s.winterTo}${s.activeTiming === "Winter" ? " ●" : ""}`,
              limit: s.studentLimit,
              activate: s.active ? "Active" : "Inactive",
            })),
          ),
      },
    ],
  },

  // '/school-management/bills-usage' is a dedicated page wired to the platform store.

  "/school-management/departments": {
    title: "Departments",
    module: "School Management",
    actions: [
      {
        label: "Assign HOD",
        icon: UserPlus,
        variant: "outline",
        form: {
          title: "Assign HOD",
          sections: [
            {
              fields: [
                {
                  name: "department",
                  label: "Department",
                  type: "select",
                  options: [...DEPARTMENTS],
                  required: true,
                },
                {
                  name: "hod",
                  label: "Head of Department",
                  type: "select",
                  options: staffNames,
                  required: true,
                },
              ],
            },
          ],
        },
      },
      {
        label: "Add Department",
        icon: Plus,
        form: {
          title: "Add Department",
          description: "Head of department is assigned later.",
          sections: [
            {
              fields: [
                {
                  name: "name",
                  label: "Department Name",
                  type: "text",
                  required: true,
                  span: 2,
                },
              ],
            },
          ],
        },
      },
    ],
    tabs: [
      {
        id: "list",
        label: "Departments",
        columns: [
          srNo,
          { key: "name", header: "Department", kind: "strong" },
          { key: "hod", header: "Head of Department" },
          { key: "staff", header: "Staff", kind: "number" },
          actions([{ label: "Assign HOD" }, ...editDelete]),
        ],
        rows: () =>
          numbered(
            DEPARTMENTS.map((d) => {
              const list = STAFF.filter((s) => s.department === d);
              return {
                id: d,
                name: d,
                hod: list[0]?.name ?? "—",
                staff: list.length,
              };
            }),
          ),
      },
    ],
  },
};

// ------------------------------------------------------------------ Access control

const PERMISSION_MODULES = [
  "Admission Process",
  "Student Management",
  "Transportation",
  "Fee Management",
  "Ledger / Accounts",
  "Academics",
  "Examinations",
  "Design Studio",
  "Reception",
  "Human Resources",
  "Communication",
  "School Management",
  "Access Control",
  "Bio-Metric",
  "Website Builder",
  "Payment Gateway",
];

export const accessScreens: ScreenRegistry = {
  "/access-control/permission": {
    title: "Permission",
    module: "Access Control",
    description:
      "Permissions run two ways: what one staff member can do, and who holds one permission.",
    tabs: [
      {
        id: "staff",
        label: "Staff Permission",
        views: ["Permission by Staff", "Staffs by Permission"],
        columns: [
          { key: "name", header: "Staff", kind: "avatar" },
          { key: "role", header: "Primary Role", kind: "status" },
          { key: "modules", header: "Modules granted", kind: "tags" },
          { key: "count", header: "Permissions", kind: "number" },
          actions([{ label: "Edit permissions", icon: ShieldCheck }]),
        ],
        rows: () =>
          STAFF.filter((s) => s.active)
            .slice(0, 20)
            .map((s, i) => {
              const modules =
                s.primaryRole === "Principal"
                  ? PERMISSION_MODULES
                  : s.primaryRole === "Accountant"
                    ? ["Fee Management", "Ledger / Accounts"]
                    : s.primaryRole === "Receptionist"
                      ? ["Admission Process", "Reception"]
                      : s.primaryRole === "HR"
                        ? ["Human Resources", "Reception"]
                        : s.primaryRole === "Teacher"
                          ? ["Academics", "Examinations"]
                          : ["Transportation"];
              return {
                id: s.id,
                name: { title: s.name, sub: s.designation },
                role: s.primaryRole,
                modules: modules.length > 4 ? ["All modules"] : modules,
                count: modules.length * 4 + (i % 3),
              };
            }),
        searchPlaceholder: "Search staff by name",
      },
      {
        id: "role",
        label: "Role Permission Map",
        columns: [
          { key: "role", header: "Role", kind: "strong" },
          { key: "modules", header: "Default modules", kind: "tags" },
          actions([{ label: "Edit map" }]),
        ],
        rows: () => [
          { id: "r-admin", role: "Admin", modules: ["All modules"] },
          { id: "r-principal", role: "Principal", modules: ["All modules"] },
          {
            id: "r-teacher",
            role: "Teacher",
            modules: ["Academics", "Examinations"],
          },
          {
            id: "r-reception",
            role: "Receptionist",
            modules: ["Admission Process", "Reception"],
          },
          {
            id: "r-accountant",
            role: "Accountant",
            modules: ["Fee Management", "Ledger / Accounts"],
          },
          { id: "r-hr", role: "HR", modules: ["Human Resources"] },
          { id: "r-other", role: "Other-Staff", modules: [] },
        ],
      },
      {
        id: "school",
        label: "School Permission",
        note: "Modules switched on for this school. A module that is off is hidden for every role.",
        columns: [
          { key: "module", header: "Module", kind: "strong" },
          { key: "enabled", header: "Enabled", kind: "bool" },
        ],
        rows: () =>
          PERMISSION_MODULES.map((m) => ({
            id: m,
            module: m,
            enabled: m !== "Payment Gateway",
          })),
      },
    ],
  },
};

// ------------------------------------------------------------------ Bio-metric

const biometricUsers = (type: "Staff" | "Student") =>
  type === "Staff"
    ? STAFF.filter((s) => s.active).map((s) => ({
        id: s.id,
        bioId: s.biometricId,
        empId: s.empCode,
        name: s.name,
        department: s.department,
        designation: s.designation,
      }))
    : STUDENTS.slice(0, 40).map((s, i) => ({
        id: s.id,
        bioId: String(5000 + i),
        empId: s.admissionNo,
        name: s.name,
        department: s.classLabel,
        designation: "Student",
      }));

export const biometricScreens: ScreenRegistry = {
  "/bio-metric/device-detail": {
    title: "Device Detail",
    module: "Bio-Metric",
    actions: [
      {
        label: "Add New Device",
        icon: Fingerprint,
        form: {
          title: "Add New Device",
          sections: [
            {
              fields: [
                {
                  name: "deviceId",
                  label: "Device Id",
                  type: "text",
                  required: true,
                },
                {
                  name: "brand",
                  label: "Brand",
                  type: "radio",
                  options: ["Essl", "Camsunit"],
                  required: true,
                },
                {
                  name: "location",
                  label: "Device Location",
                  type: "text",
                  required: true,
                },
                { name: "nick", label: "Device Nick Name", type: "text" },
                {
                  name: "code",
                  label: "Device Activation Code",
                  type: "text",
                  required: true,
                },
              ],
            },
          ],
        },
      },
    ],
    tabs: [
      {
        id: "list",
        label: "Devices",
        columns: [
          srNo,
          { key: "deviceId", header: "Device ID", kind: "mono" },
          { key: "brand", header: "Brand Name" },
          { key: "location", header: "Location" },
          { key: "nick", header: "Nick Name" },
          { key: "createdOn", header: "Created On", kind: "date" },
          { key: "createdBy", header: "Created By" },
          actions(editDelete, "Action"),
        ],
        rows: () =>
          numbered([
            {
              id: "dv-1",
              deviceId: "CQZ7231",
              brand: "Essl",
              location: "Main gate",
              nick: "Gate-1",
              createdOn: daysAgo(200),
              createdBy: STAFF[1]!.name,
            },
            {
              id: "dv-2",
              deviceId: "BKX1102",
              brand: "Camsunit",
              location: "Staff room",
              nick: "Staff-1",
              createdOn: daysAgo(120),
              createdBy: STAFF[1]!.name,
            },
          ]),
      },
    ],
  },

  "/bio-metric/punch-log": {
    title: "Punch Log",
    module: "Bio-Metric",
    dateFilter: true,
    tabs: (["Staff", "Student"] as const).map((type) => ({
      id: type.toLowerCase(),
      label: type,
      views: ["By Date", "By Month"],
      columns: [
        srNo,
        { key: "bioId", header: "Bio-metric ID", kind: "mono" as const },
        { key: "name", header: "Name", kind: "strong" as const },
        {
          key: "department",
          header: type === "Staff" ? "Department Name" : "Class",
        },
        { key: "designation", header: "Designation" },
        { key: "first", header: "First In Time" },
        { key: "last", header: "Last Punch" },
        { key: "hours", header: "Total Hours" },
        actions([{ label: "View log" }]),
      ],
      rows: () =>
        numbered(
          biometricUsers(type).map((u, i) => ({
            ...u,
            first: `08:${pad(2 + ((i * 7) % 50), 2)}`,
            last: `14:${pad(5 + ((i * 11) % 50), 2)}`,
            hours: `${6 + (i % 2)}h ${pad((i * 13) % 60, 2)}m`,
          })),
        ),
    })),
  },

  "/bio-metric/user-detail": {
    title: "User Detail",
    module: "Bio-Metric",
    tabs: (["Staff", "Student"] as const).map((type) => ({
      id: type.toLowerCase(),
      label: type,
      columns: [
        srNo,
        {
          key: "empId",
          header: type === "Staff" ? "Employee ID" : "Admission No",
          kind: "mono" as const,
        },
        { key: "name", header: "Name", kind: "strong" as const },
        {
          key: "department",
          header: type === "Staff" ? "Department" : "Class",
        },
        { key: "designation", header: "Designation" },
        { key: "bioId", header: "Device user ID", kind: "mono" as const },
        actions([{ label: "Map to device" }]),
      ],
      rows: () => numbered(biometricUsers(type)),
    })),
  },
};
