# SchoolERP — context for the next AI

Read this file first. Then read `docs/feature-notes.md` from start to finish before designing entities or screens. That notes file is the screen-by-screen spec. This file is the product decision and the things that are easy to get wrong.

Do not modify `C:\Users\Acer\sv-ui`. That repository is a vessel and crew product and is unrelated.

## What we are building

A full clone of the Ekalsutra school ERP (`https://school.ekalsutra.com`), built from scratch, and made better than the reference. The product name in this repo is **SchoolERP**. Do not brand the new app Ekalsutra, and do not copy their support contacts, pricing page, or login credentials into code or seed data.

The reference was walked on 15 Dec 2026 while signed in as an Admin of one real school (K.D. Children's Academy, Behrabhari Akhandnagar, Kadipur, Sultanpur, Uttar Pradesh). That school is a sample of how the product is used. It is not our customer record. The notes deliberately omit student names, phone numbers, Aadhaar numbers, marks, and fee amounts. Do not put that school's people into seed data.

No reference screen was saved, submitted, deleted, or paid during the study.

## Decisions already made

- Scope is the **whole** ERP, not a subset. Build it in the order below so later modules have the records they need.
- Implementation is **from scratch**. Do not wrap, scrape, or call the Ekalsutra API.
- `school-ui` is **Next.js** (App Router, TypeScript).
- `school-api` is **NestJS** with **TypeORM**.
- Database is **PostgreSQL**. TypeORM `synchronize` stays off. Schema changes go through migrations once entities exist.
- No domain entities are implemented yet. Design them from `docs/feature-notes.md` section 23 (field catalog) and the screen sections. Do not invent a parallel model that drops fields the reference has.
- One user can belong to more than one school, then picks a school, then works inside one academic session.

## Repository layout

```
SchoolERP/
  CONTEXT.md                 this handoff
  docs/feature-notes.md      full reference walkthrough (the spec)
  school-ui/                 Next.js
  school-api/                NestJS + TypeORM
```

`school-ui` talks only to `school-api`. Do not query Postgres from the Next.js app.

## Build order

The target is still the full product. This is only the order, because each step depends on the one above it.

1. Sign-in, school membership, academic session, classes and sections, subjects, departments, permissions.
2. Admission enquiry, then the student record.
3. Fee types, fee structure, collect fee, dues, invoices, discounts.
4. Transport, ledger, academics (timetable, homework, syllabus, calendar).
5. Exams and printable documents.
6. Reception, HR and payroll, communication (notice, SMS, WhatsApp).
7. Public website builder and online payment gateway.

## How the reference product is shaped

Sign-in is email or mobile, plus password. After sign-in the user chooses an institute (or applies to another, or joins with an invitation code). Opening a school lands on the dashboard for one session. The header can switch the academic session. Almost every list has search, filter, export, column show/hide, and pagination.

Sidebar groups in the reference:

| Group | Modules |
|---|---|
| Overview | Dashboard, Tickets (tickets are support requests to the vendor, not student complaints) |
| Admissions & Students | Admission Process, Student Management |
| Operations | Transportation |
| Finance | Fee Management, Ledger / Accounts |
| Academics | Academics, Exam Control, Exam V2, Design Studio |
| Administration | Reception, Human Resources, Communication, School Management, Access Control, Bio-Metric |
| Tools | Website Builder, Payment Gateway |

The reference support form also names Firm Management, Library, and Task Management. Those three are not in the studied school's sidebar. Treat them as known gaps, not as screens we have specified. Hostel is not a sidebar module; it is a section on the student profile.

A student moves through the product like this: session and classes exist first, then an enquiry, then a student (Aadhaar check, a fresh form, or a spreadsheet). Fees, transport, homework, and exams hang off that student. The student profile tabs are Profile, Report Card, Fee, Attendance, Documents, Medical, and Complaints, plus fee ledger, hostel, transport, and previous school on the profile.

## Rules that are easy to model wrong

These came from the actual forms. Keep them.

- **Class is class + stream + section.** Examples from the sample school: `Nursery-ALL` section A, `11th` with stream `_`. Adding a class supports Nursery, LKG, UKG, 1st–12th, or Other, plus a stream.
- **Two different “type” fields on a student.** Student Admission Type is New Student or Old Student. Admission Type is Regular or Private. Do not merge them.
- **Two different category ideas.** Fee Relaxation Category on the student form is General, OBC, SC, ST, Staff Ward, EWS. Social Category is General, OBC, SC, ST, Other. Community (religion) is a third field: Hindu, Islam, Christian, Sikh, Buddh, Jain, others.
- **Sibling quick-fill** copies parent, guardian, address, community, category, caste, and transport. It does not copy name, date of birth, Aadhaar, class, or admission info.
- **Fee structure is chosen by class and section**, then applied on registration. It is not a free-text amount on the student.
- **Admission documents collected** are checkboxes (Aadhaar, TC, character, marksheet, income, caste, residential, birth). Uploads live elsewhere on the profile.
- **A session** has a name, start, end, summer time from/to, winter time from/to, which of those two clocks is active, a student limit, and exactly one active session.
- **Tuition fee structure** is a group: optional yes/no, classes, fee type, relaxation category, general amount, tax percent, final amount, then a row per relaxation category (general, discount, final). Fine dates and a fine rule belong to that structure.
- **Transport fee is separate** from tuition. It is a flat monthly amount, later linked to ranges and stops. Transport fine due date is the 1st of each selected month. Assigning a student stores stop or fee structure or route range, start, end, and the months in between.
- **Discounts** are not open to every user. A staff member is authorized for a primary (recurring) cap and an extra cap, each with a max average.
- **Ledger collections** are not fee invoices. A collection has a head, sub-head, date, a paying person who is a student or staff or firm, and line items (UOM, qty, rate, discount). Expenses are either already paid or submitted for approval, with a payment mode of cash, UPI, NEFT, cheque, or card.
- **Payroll** statuses seen on the list include Requested, Approved, Paid, Not Created, and Rejected. Bank details on the staff form are optional and exist for payroll. Opening leave balances are privilege, sick, and casual.
- **Staff primary roles** on the create form: Principal, Other-Staff, Teacher, Receptionist, Accountant, HR. Designations are a separate list (Other, Accountant, Admin, Driver, Junior Teacher, Primary Teacher, Principal, Secondary Teacher). Departments seen on that form: Academic, Accounts, Administration, Service.
- **Exams in the reference are two products** (Exam Control and Exam V2) plus a Design Studio for print layouts. Our version has **one exam system**. It must still cover tests, exam form, admit card, desk slip, marks, rank, report card (by exam, by term, and combined), grading (including CBSE and UP Board presets plus custom), grade bands, and passing rules. Design Studio stays, because ID cards, receipts, certificates, gate passes, and joining letters share it.
- **Certificates** already specified: character, bonafide, school leaving, birth, fee, participation, excellence, teacher experience, plus custom. Transfer certificate is its own flow, including an offline TC that was issued outside the system.
- **Notices** go to the whole school, a group, or a class, can be drafted, can expire, and can allow comments. SMS is a prepaid wallet with a sender ID and templates. WhatsApp is template plus delivery report.
- **Permissions** run in two directions: permissions of one staff member, and staff members who hold one permission. There is also a role map and a school-level permission set.
- **Biometric** devices are Essl or Camsunit. Punch logs and user mapping cover both staff and students.
- **Website builder** is content for a public site (theme, documents, home popup/sliders, gallery, about, labs, toppers). It is not the ERP itself.
- **Online fees** in the reference go through Razorpay, HDFC Smart Gateway, or Easebuzz. Orders are separate from the gateway configuration.

## What “better” already means

Do these even when a screen is otherwise a faithful clone.

- One exam system, not two menus that do the same job.
- Fee fine dates and the fine rule stay visible while the fee structure is filled in. In the reference, steps 2 and 3 stay hidden until step 1 is valid.
- A billing or subscription reminder must not block admission, staff creation, or profile edit. In the reference, a payment modal sat on top of those forms. A dismissible banner is enough.
- Subscription status (the reference shows a red “Subscription expired” chip) is separate from the academic session. Do not mark the session expired because the bill is unpaid.
- Dashboard card layout can stay per user. Fee totals can stay hidden until the user chooses to show amounts.

Do not add modules the notes do not describe unless the user asks. Firm, library, and task management are unnamed gaps, not a license to invent them.

## What the notes do not specify

Leave these unimplemented until someone walks them or the user decides.

- Header **Payment** screen and header **Settings** screen. Their buttons exist. Their contents were not opened.
- Collect-fee **after** a student is selected (payment mode, discount, fine, and the receipt fields on that screen).
- The edit dialogs on an existing student profile.
- Payroll create screen, the blank timetable editor, and the counselor form after choosing “link an existing staff member” or “create a new counselor.” The list screens and the choice copy are known; the inner forms are not.
- Tuition fee-structure steps 2 and 3 (fine dates, fine rule) and ledger collection step 2. Step 1 fields are known.
- Parent and student mobile apps. The only trace is an “App Download” tab on the student report.
- The three modules named only inside the vendor ticket form: Firm Management, Library, Task Management.

## Roles we know about

The walked account was **Admin**. Staff records also carry a primary role: Principal, Other-Staff, Teacher, Receptionist, Accountant, or HR. Access control then grants finer permissions per staff member and per role. Assume Admin can do everything the notes describe. Do not invent a parent or student login until that app is specified.

## API and UI expectations for the next AI

- Multi-tenant from the start: every academic record is scoped by school and by session, except masters that are clearly school-wide (departments, roles) or global (the user account).
- The UI shell matches the reference: school switcher, session switcher, sidebar groups above, global search across students, staff, and pages.
- Lists follow the same pattern: search, filter, export, column visibility, pagination.
- Validation and required fields are the asterisks in the notes. Do not relax them for convenience.
- Money is decimal, not float. Dates are real dates. Aadhaar, PAN, and phone are strings.
- Seeds may use obviously fake people. Do not copy the reference school’s staff or students.

## Current scaffold

`school-ui` and `school-api` are empty application shells. There is no domain module and no entity yet.

- UI dev server: `school-ui`, port 3000 (`npm run dev`).
- API dev server: `school-api`, port 3001 (`npm run start:dev`). CORS allows `http://localhost:3000`.
- Copy `school-api/.env.example` to `school-api/.env` and point `DATABASE_URL` at PostgreSQL. Until `DATABASE_URL` is set, the API boots and does not open a database connection. `synchronize` is off. Add entities with `TypeOrmModule.forFeature` in a feature module, then add a migration. Do not turn `synchronize` on against a database that already has data.
- The next task is the system design for step 1 of the build order (identity, school, session, class, permission), using this file and `docs/feature-notes.md`, not a rewrite of the spec.
