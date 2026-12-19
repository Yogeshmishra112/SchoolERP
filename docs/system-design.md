# SchoolERP system design

Written 15 Dec 2026. Read `CONTEXT.md` (product rules) and `docs/msm-reference-notes.md` (the backend architecture we copy) first. This file turns them into a concrete system and a build plan.

## 1. Shape

```
Browser ──► school-ui (Next.js 16, :3000) ──HTTPS/JSON──► school-api (NestJS 12, :3001) ──► PostgreSQL 17
                 │  access token in memory                    │  /api/v1, Swagger at /api/docs
                 │  refresh token = httpOnly cookie            └─ one database, one schema, row-level tenancy
```

- **Modular monolith.** One API process, strict feature modules. No microservices until load proves a need.
- `school-ui` never talks to Postgres. It calls `school-api` only.
- Postgres runs in Docker for development (`school-api/docker-compose.yml`).

## 2. Tenancy and scopes

| Scope | Key | Where it comes from | Tables |
|---|---|---|---|
| Platform | — | super admin token (`sa=true`) | `schools`, `plans`, `subscription_payments`, `tickets`, `users` |
| School (tenant) | `school_id` | **verified JWT** `tid`, set by `POST /auth/select-school` | departments, classes, subjects, staff, students, enquiries, fee types, … |
| Academic session | `session_id` | `x-session-id` header, validated against the school; falls back to the active session | enrolment, fee structures, invoices, receipts, attendance, exams, … |

- One user (email or mobile + password) can belong to many schools through `school_memberships` (role, permissions, status, optional `staff_id`).
- `TenantScopedRepository` is the only place school filtering happens; a forgotten scope throws.
- Another school's id answers **404**, never 403.
- A **suspended / inactive** school is blocked (403 `SCHOOL_SUSPENDED`). An **expired subscription never blocks**; `/me` returns it so the UI shows the banner.

## 3. Security

| Concern | Measure |
|---|---|
| Passwords | `scrypt` (N=2^15, r=8, p=1, 64-byte key, random salt) from `node:crypto`, constant-time compare; unknown users are checked against a dummy hash so timing does not reveal accounts. |
| Tokens | Access JWT (HS256, 15 min, secret ≥ 32 bytes, validated at boot). Refresh token: random 256-bit, stored **SHA-256 hashed**, 7 days, **rotated on every use**, reuse revokes the whole family. Sent as `httpOnly; Secure (prod); SameSite=Strict; Path=/api/v1/auth` cookie. |
| Every request | User and membership re-loaded per request (role/permission changes and disabled users apply at once). |
| Rate limits | `@nestjs/throttler`: global 300 req/min per IP+user; sign-in 10/min and 5 failed attempts lock the account for 15 min; refresh 30/min; heavy exports 10/min. |
| Headers | `helmet` (CSP for the JSON API, HSTS in prod, no `x-powered-by`), strict CORS allow-list with credentials. |
| Input | Global `StandardSchemaValidationPipe` with **Zod**. Strict objects reject unknown keys (so `schoolId` can never be smuggled in a body). Body size 1 MB. UUID params validated. |
| Output | Entities never leave the service layer; mappers build response DTOs. `passwordHash` is `select: false`. |
| Errors | One filter, one shape: `{ statusCode, code, message, details, requestId, timestamp, path }`. Stack traces never leave the server. |
| Audit | `audit_logs` row for every create/update/delete/sign-in (who, school, entity, id, diff, ip, requestId). |
| SQL | Parameterised TypeORM queries only; `synchronize` off; reversible migrations. |
| Secrets | `.env` only, validated by a Zod schema at boot; the app refuses to start with a weak or missing secret. |

## 4. Authorization

- Roles: `super_admin` (platform), `admin` (school owner, short-circuits), `principal`, `teacher`, `receptionist`, `accountant`, `hr`, `other_staff`.
- Permissions are one `const` catalogue (`src/common/auth/permissions.ts`), mirrored by the UI, grouped by sidebar module: `students.view`, `students.manage`, `fees.collect`, `fees.discount`, …
- Each role has defaults; a membership stores its own list, so Access Control can grant or revoke one at a time.
- Decorators: `@Public()`, `@Platform()` (super admin only), `@RequirePermissions(...)`, `@CurrentUser()`.
- Guard order: Throttler → Auth (JWT) → Scope (school + session + suspension) → Permissions.

## 5. Data rules

- IDs: UUIDv7 generated in app code (time-ordered, index friendly).
- Money `numeric(12,2)` through a transformer to string/number; percentages `numeric(5,2)`. Never floats.
- Business dates are `date`; timestamps `timestamptz`.
- Soft delete (`deleted_at`) for masters and people; hard rows for ledgers.
- Document numbers (receipts, invoices, admission numbers, tickets) come from `document_sequences` locked `FOR UPDATE` inside the writing transaction.
- Every multi-row write runs in one transaction (`TransactionService.run`).
- Update (PATCH) schemas are built with `patchOf(createSchema)`, never `.partial()`: Zod's `partial()` keeps `.default()`, so an edit would silently reset every defaulted field it did not send.
- Every list endpoint: `?q=&page=&pageSize=&sort=&order=` plus module filters, `pageSize` capped at 100, response `{ items, total, page, pageSize }`.

## 6. Folder structure (`school-api/src`)

```
main.ts                      bootstrap: helmet, cookies, CORS, prefix, Swagger, shutdown hooks
app.module.ts                imports core + feature modules, global guards/filters/interceptors
config/                      env.schema.ts (Zod), app.config.ts
common/                      stateless, no Nest module imports from modules/
  auth/                      permissions.ts, roles.ts, decorators (Public, Platform, RequirePermissions, CurrentUser)
  database/                  base.entity.ts, tenant.entity.ts, session.entity.ts, transformers.ts
  errors/                    app-error.ts (domain exceptions + codes), all-exceptions.filter.ts
  http/                      pagination.ts (schema + helpers), zod.ts (shared schemas), request-id.middleware.ts
  utils/                     id.ts (uuidv7), crypto.ts (hash, tokens), dates.ts, strings.ts
core/                        stateful infrastructure modules
  context/                   RequestContext (AsyncLocalStorage)
  database/                  DatabaseModule, data-source.ts, migrations/, seeds/
  security/                  AuthGuard, ScopeGuard, PermissionsGuard, throttler config
  tenancy/                   TenantScopedRepository, SessionScopedRepository, providers
  sequences/                 DocumentSequenceService
  audit/                     AuditService + entity
  health/                    /health
modules/                     one folder per feature, never per layer
  auth/                      login, refresh, logout, me, select-school, change-password
  platform/                  schools, plans, subscriptions, tickets (super admin side)
  sessions/                  academic sessions
  school-setup/              departments, classes + sections, subjects, settings
  staff/                     staff + memberships, access control
  admissions/                enquiries, follow-ups, counselors, previous schools, form fees
  students/                  students, enrolment
  fees/                      fee types, structures, invoices, receipts, dues
  dashboard/                 aggregates
  support/                   school-side tickets
```

Each feature module:

```
<feature>.module.ts      TypeOrmModule.forFeature + repository providers
<feature>.controller.ts   HTTP only, @RequirePermissions, Zod schemas
<feature>.service.ts     rules, transactions, sequences, audit
<feature>.schemas.ts     Zod request schemas + inferred types
<feature>.mapper.ts      entity → response
entities/                entities this module owns
*.spec.ts                unit tests
```

## 7. API map (v1)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/schools`, `POST /auth/select-school`, `POST /auth/change-password` |
| Platform | `GET/POST /platform/schools`, `GET/PATCH /platform/schools/:id`, `POST /platform/schools/:id/renew`, `POST /platform/schools/:id/status`, `GET/POST/PATCH /platform/plans`, `GET /platform/payments`, `GET /platform/dashboard`, `GET /platform/tickets`, `POST /platform/tickets/:id/reply`, `PATCH /platform/tickets/:id`, `GET/PUT /platform/settings` |
| School | `GET /school/profile`, `GET /school/billing` |
| Sessions | `GET/POST /sessions`, `PATCH /sessions/:id`, `POST /sessions/:id/activate` |
| Year end | `GET /rollover/sessions`, `POST /rollover/next-session`, `POST /rollover/promote-all`, `POST /rollover/roll-numbers` (each previews unless `dryRun: false`), `GET /rollover/old-dues?fromSessionId=` |
| Setup | `GET/POST/PATCH/DELETE /departments`, `/classes`, `/subjects` |
| Staff | `GET/POST /staff`, `GET/PATCH /staff/:id`, `PUT /staff/:id/permissions` |
| Admissions | `GET/POST /enquiries`, `GET/PATCH /enquiries/:id`, `GET /enquiries/stats`, `GET /enquiries/visuals?date=`, `POST /enquiries/:id/followups`, `POST /enquiries/:id/convert`; `GET/POST/PATCH/DELETE /previous-schools`, `/counselors` (+ `GET /counselors/staff-choices`), `/admission-form-fees` |
| Students | `GET/POST /students`, `GET/PATCH /students/:id`, `GET /students/:id/fees`, `GET /students/aadhaar-check?aadhaar=`, `GET /students/:id/history`, `GET/PUT/DELETE /students/:id/photos/:kind`, `POST /students/:id/enrol`, `GET/PUT /school/id-card`, `GET/PUT/DELETE /school/images/signature`, `GET /students/report`, `GET /students/deleted`, `POST /students/:id/restore`, `POST /students/bulk` (Bulk Admission, `dryRun`), `POST /students/bulk-update`, `POST /students/promote`, `GET /students/promotion-targets`; list filters `verified`, `studentType`, `withSessions` |
| Certificates | `GET/POST /certificates`, `GET /certificates/:id`, `POST /certificates/offline`, `POST /certificates/:id/cancel` |
| Academics (syllabus) | `GET/PUT /academics/subject-teachers`, `GET/PUT /academics/syllabus`, `POST /academics/syllabus/copy`, `GET/PUT /academics/syllabus/progress`, `GET /academics/syllabus/tracker` |
| Examinations | `GET/PUT /exams/settings`, `GET/POST /exams`, `GET/PUT/DELETE /exams/:id`, `PATCH /exams/:id/status`, `POST /exams/:id/copy`, `GET/PUT /exams/:id/marks`, `GET/PUT /exams/:id/remarks`, `GET /exams/my-papers`, `GET /exams/results`, `GET /exams/final-results`, `GET /exams/report-card/:studentId` |
| Timetable | `GET/PUT /timetable/bell`, `GET/POST /timetable/rooms`, `PUT/DELETE /timetable/rooms/:id`, `GET /timetable/overview`, `GET/PUT /timetable/class?classId&section[&timing]`, `GET /timetable/class/suggest?classId&section[&timing]`, `GET /timetable/teacher?staffId&date`, `GET/PUT /timetable/substitutions?date`, `GET /timetable/substitutions/plan?date&absentStaffId` |
| Exam plan | `GET /exam-plan/date-sheet?name`, `POST /exam-plan/date-sheet/generate` (previews unless `dryRun: false`), `GET/PUT /exam-plan/duties`, `POST /exam-plan/duties/auto`, `GET /exam-plan/admit-cards/:examId?section` |
| HR | `GET /hr/me`, `GET/PUT /hr/attendance?date`, `GET /hr/attendance/monthly?month&staffId`, `GET/POST /hr/leave`, `GET /hr/leave/balance[/:staffId]`, `POST /hr/leave/:id/approve|reject|cancel`, `GET/POST /hr/joining`, `GET/PUT /hr/joining/:id`, `POST /hr/joining/:id/approve|reject`; `GET /timetable/away?date` |
| Communication | `GET/POST /notices` (`?view=board|all`), `GET/PUT/DELETE /notices/:id` (GET marks read), `POST /attachments`, `GET /attachments/:id`, `GET/PUT /messaging/settings`, `POST /messaging/test`, `POST /messages/preview`, `GET/POST /messages`, `GET /messages/:id`, `POST /messages/:id/retry` |
| Homework | `GET/POST /homework`, `GET /homework/summary?date`, `GET/PUT/DELETE /homework/:id`, `GET/PUT /homework/:id/checks`, `POST /homework/:id/notify` |
| Complaints | `GET/POST /complaints`, `GET/PUT /complaints/:id`, `POST /complaints/:id/action` (note, start, resolve, close, reopen, assign) |
| Fee desk | `GET/POST /fees/concessions`, `POST /fees/concessions/:id/end`, `GET /fees/due-slips?classId&section&studentIds&upto&minDue`, `GET /fees/reports/summary?from&to`, `GET /fees/reports/discounts?from&to`, `POST /fees/reminders/preview`, `POST /fees/reminders` |
| Accounts | `GET/POST /accounts/heads`, `POST /accounts/heads/defaults`, `PATCH /accounts/heads/:id`, `GET/POST /accounts/entries`, `POST /accounts/entries/:id/cancel`, `GET/PUT /accounts/opening`, `GET /accounts/day-book?date`, `GET /accounts/ledger?from&to` |
| Transport | `GET/POST /transport/vehicles`, `PUT/DELETE /transport/vehicles/:id`, `GET/POST /transport/routes`, `PUT/DELETE /transport/routes/:id`, `POST /transport/routes/import`, `POST /transport/routes/:id/apply-fees`, `GET /transport/riders?routeId`, `POST /transport/assign`, `POST /transport/unassign` |
| Fees | `GET/POST /fees/types`, `PATCH/DELETE /fees/types/:id`, `GET/POST /fees/structures`, `PUT/DELETE /fees/structures/:id`, `GET /fees/students/:id/dues?upto=`, `POST /fees/receipts`, `GET /fees/receipts`, `GET /fees/receipts/:id`, `POST /fees/receipts/:id/cancel`, `POST /fees/receipts/:id/bounce`, `GET /fees/students/:id/credit`, `POST /fees/students/:id/credit/refund`; advance discount rule in `PATCH /school/profile { advanceDiscount }` |
| Attendance | `GET /attendance/my-classes`, `GET/PUT /attendance/register`, `GET /attendance/summary`, `GET /attendance/absentees`, `GET /attendance/monthly`, `GET /attendance/students/:id`, `GET/PUT /attendance/class-teachers` |
| Payroll | `GET/POST /payroll/heads`, `PATCH/DELETE /payroll/heads/:id`, `GET /payroll/staff/:id`, `PUT /payroll/staff/:id/structure`, `GET /payroll?month=`, `POST /payroll/payslips`, `POST /payroll/payslips/bulk`, `POST /payroll/payslips/approve`, `GET /payroll/payslips/:id`, `POST /payroll/payslips/:id/reject`, `POST /payroll/payslips/:id/pay`, `GET/POST /payroll/advances`, `GET/POST /payroll/security`, `POST /payroll/security/:id/refund`, `GET /payroll/transactions` |
| Dashboard | `GET /dashboard` |
| Support | `GET/POST /tickets`, `POST /tickets/:id/reply` |
| Ops | `GET /health` (public) |

### Student attendance

- **Tables** (session-scoped): `attendance_registers` (one per class-section per day, with the present/absent/leave/half-day counts stored on it so the class-wise board reads one row per section), `attendance_marks` (one per student per register; date and class copied in for history and absentee queries), `class_teachers` (who takes each section's register this session).
- **Permissions:** `attendance.view` (dashboard, reports), `attendance.mark` (take a register), `attendance.manage` (any class, any past date in the session, assign class teachers). Teachers get view + mark; admin and principal get all three.
- **Rules** (`attendance.rules.ts`, unit-tested): no future dates; dates must be inside the session; a teacher marks only their own section and only today (school time zone, Asia/Kolkata); a register must list every active enrolled student exactly once; re-submitting replaces that day's marks. % = (present + half of half-days) / marked; leave counts as not present.
- **Concurrency:** saving takes `pg_advisory_xact_lock` on class+section+date, backed by unique indexes on the register and on (register, student).
- **UI:** Attendance › Mark Attendance (class cards → register with P/A/L/H per student, Mark all present, sticky Submit), Attendance › Dashboard (school totals, 7-day trend, class-wise table, absentees with parent numbers, monthly student × day register), Attendance › Class Teachers; the home dashboard card reads `/attendance/summary`.

### Classes master

Classes (name + stream) and their sections are school-wide and shared by every session; enrolments, class teachers, registers and fee structures point at them.

- `GET /classes/overview` (School Management) lists each class with per-section active students and class teacher for the selected session, and the number of fee structures billing it.
- A section with students enrolled in the selected session cannot be removed (422, detail path `sections`); its class-teacher row for the session is cleared when it is removed. Past sessions keep the section name on their own enrolments.
- A class with any enrolment, attendance register or fee structure, in any session, cannot be deleted (422). An unused class is soft-deleted with its class-teacher rows.
- Name + stream stays unique on create and rename.

### Mid-session admissions

Each school picks a fee rule in Settings › Fee Rules (`schools.fee_start_policy`): **ask** (default), **session** or **admission**.

- An admission dated after the session's first month is mid-session. Under **ask**, `POST /students` without `feeStart` is refused (422, detail path `feeStart`) and the Create Student form asks "Charge fees from: Session start / Admission month". Under the other rules the form pre-fills the school's choice, which can still be changed.
- The answer is stored on the enrolment (`enrolments.fee_start_month`, YYYY-MM or null), so it applies only to that session. The next session bills the full year.
- The ledger does not bill recurring fees (monthly, quarterly, transport) for months before the fee start. A fee charged once a session (annual charges) is still billed, and a month that already has a payment stays visible.
- Staff with `students.edit` can switch a student between the two choices from the profile (`PATCH /students/:id { feeStart }`).

### Payroll

Every route needs `hr.payroll` (admin, principal and HR by default). The rules are in `payroll-calculator.ts`, which is unit-tested.

- **Salary heads** (`salary_heads`, per school): earnings and deductions, each a fixed amount per person or a % of Basic, and marked whether unpaid days cut it. Defaults are made the first time payroll opens: Basic, HRA, Conveyance (not cut), Provident Fund (12% of Basic), plus two system heads, Advance recovery and Security money. System heads cannot be deleted or change how they work. A head used in any salary cannot be deleted; mark it inactive instead.
- **Salary structure** (`salary_structures`, one per staff member, staff profile › Salary): which heads apply and their amounts. Basic is required and must be above zero. Saving updates `staff.salary` to the gross.
- **Payslip** (`payslips`, session-scoped, one per staff member per month unless rejected): created for a month of the selected session that has started. Paid days = days in month − days before joining − unpaid days (half days allowed). Basic is always cut by paid days ÷ days in month; other heads only if marked. A % of Basic deduction is on the Basic earned. Advance recovery and security money come last, each min(monthly amount, still owed, what is left), so net pay is never negative. Amounts are whole rupees. The figures are copied into the payslip, so later salary changes do not alter it.
- **Workflow:** Requested → Approved → Paid, or Requested → Rejected (with reason; the month can then be created again). Nobody approves their own payslip. Approving books the recovery against the advance (closed when fully paid back) and the security deposit (Held at its total). Payment can be in parts; the slip is Paid when paid equals net. Every payout is a `salary_transactions` row (`ST/2627/00001`); payslips are `PS/2627/00001`.
- **Advances:** one open advance per person, recovered a fixed amount a month. **Security money:** deducted monthly up to a total, refunded once (no refund while a requested payslip still deducts it).
- **Concurrency:** every write for a staff member takes `pg_advisory_xact_lock` on that person; a partial unique index keeps one non-rejected payslip per person per month.
- **UI:** Human Resources › Payroll (tabs Payroll, Advance Salary, Salary Heads, Security Money, Salary Transactions; month picker, status chips, create one or all, approve selected, reject, pay, CSV export, bulk print), `/hr/payroll/slip` (printable payslip, or `?month=` for all of a month), staff profile › Salary.

### Admission Process

Reading needs `admission.view`; every change needs `admission.manage` (admin, principal and receptionist by default).

- **Enquiry** (`enquiries`, session-scoped, `ENQ-0001`…): status is Open → Follow Up → Closed, or Converted. Status moves through follow-ups, not by hand; a converted enquiry cannot be edited.
- **Follow-ups** (`enquiry_followups`): date (not in the future, not before the enquiry), what happened, and the outcome: *Follow Up* (needs the next date, on or after this one) or *Closed*. Saving one sets the enquiry's status and next follow-up. Only Open and Follow Up enquiries take follow-ups. Each write locks the enquiry (`pg_advisory_xact_lock`).
- **Counselor** (`counselors`): a staff member, the classes they handle (none = every class), an expense amount stored as entered, and active or not. A new enquiry with no counselor given is assigned to an active counselor who covers its class: one listing that class beats one covering all classes, then the fewest open enquiries. A counselor with enquiries cannot be deleted; mark them inactive.
- **Previous school** (`previous_schools`, per school, unique name): picked on the enquiry form. The list shows how many enquiries named it and their classes. A school used by an enquiry cannot be deleted.
- **Form fee structure** (`admission_form_fees`, one per class per session): form amount above zero, commission from zero up to the amount.
- **Convert to admission:** opens Create Student with `?enquiry=<id>`, pre-filled from the enquiry. After the student is saved, `POST /enquiries/:id/convert { studentId }` marks it Converted with the date.
- **Visuals** (`GET /enquiries/visuals?date=`): Counselor view = follow-ups due that day or overdue (only your own if you are a counselor); Principal view = new enquiries that day; Management view = everything that happened that day (new, follow-ups, admissions). Stats: enquiries that day, follow-ups due, converted this month, conversion rate this session.
- The enquiry page's Form Fee tab is not specified in the reference and says so.

### Student profile and ID cards

Reading needs `students.view`; every change needs `students.edit`.

- **Editing:** every block of the profile (admission, personal, parents, address, transport, house, hostel, previous school, medical, documents) has its own Edit. Any edit except status, verification and fee start marks the profile **Not verified** again. Medical details and hostel go in `students.extra`. "Same as current" copies the current address to the permanent one.
- **Parent Aadhaar** is stored in full but always sent out masked (`XXXX-XXXX-1234`). Sending the masked value back keeps the stored number; a new value must be 12 digits; an empty value removes it.
- **One record per child:** a second student with the same Aadhaar is refused (409). **Check Aadhar** (`/student-management/students/check-aadhaar`) searches every session: no match opens a fresh form with the Aadhaar filled in; a match opens the profile or, if the child is not enrolled this session, **re-admits** the old record (`POST /students/:id/enrol`: class, section, roll, date inside the session, fee start; the child becomes an *Old Student*, Active).
- **Photos** (`student_photos`): student, father, mother and guardian; PNG or JPEG, at most 512 KB, checked by magic bytes and stored in the database (`bytea`) so backups and every API instance have them. The browser shrinks bigger pictures before upload. Removing a photo deletes it.
- **Sibling quick-fill** on Create Student copies parents, guardian, address, community, category, caste and transport from a chosen student (never parent Aadhaar).
- **History:** the last 50 audit entries for the student, with who and which fields; the profile also shows how complete it is and what is missing.
- **ID cards** (`/student-management/id-card`): pick students (filters by class, section and search; the choice survives paging), then *Preview & Print* (A4, real card size 85.6 × 54 mm, or 54 × 85.6 mm for the vertical design) or *Print QR Stickers* (50 × 30 mm). **Frames** sets the school's design: Classic, Vertical or Minimal, a colour, which fields show, signatory, valid-till date and a note (`schools.id_card`). The QR code holds the school, student, admission number, class, session and the school's phone, never a family number.
- **Principal's signature** (`school_images`, one per school, PNG or JPEG up to 512 KB): uploaded in Frames and printed above the signatory name on every card. Anyone who prints cards can read it; changing it needs `students.certificate` (admin and principal by default), because the same signature will go on certificates. `GET /school/id-card` returns its version (`signature`) so browsers refetch only when it changes.
- **Files:** *Download PDF* lays the picked cards (or stickers) on A4 at real size, 300 dpi, with thin cut lines (10 landscape cards a page), built in the browser with jsPDF and html-to-image; nothing is uploaded. *Select all N* picks every student matching the filters (a class, a section or the whole school), not just the page. The profile's **ID card** button shows the card with *Image* (PNG, 300 dpi), *PDF* and *Print*.

### Fee structure

**Fee Management › Fee Structure** is planned class by class. Pick a class on the left. The right side shows its fees as a grid: one row per fee, one column per session month, the amount in each month it is charged, a *Due each month* total and the yearly fee for the General category.

- **A fee** (`fee_structures`) has a fee type, a name printed on receipts, an amount (plus tax %), the months it is charged in (presets: every month, quarterly, twice a year, once; or any months), an optional late fine (pay-by day; fixed, or per day with a cap), a % concession per relaxation category, the classes that pay it, *optional* and *active*. The months start from the fee type's frequency.
- **Shared fees:** one fee can belong to several classes. *Same fees as…* adds a class to another class's fees, so a later change applies to both. Removing a shared fee from one class leaves the others.
- **Guards (server):** a class cannot get the same fee type twice in one month (409). A month or class that already has money collected cannot be taken out, and a fee with collections cannot be deleted; mark it inactive instead (422). Writes take a per-session advisory lock. `GET /fees/structures` returns `collectedMonths` and `collectedClassIds`, so the screen locks those months and classes.
- Dues are computed from the structures, so a change shows on every student's dues straight away. A mid-session student still skips months before their fee start.
- **Fee types** (second tab): name and frequency (Monthly, Quarterly, Yearly, One Time). A type used by a fee cannot be deleted.

### Fee collection

Parents pay month by month, but often late, in part, or ahead. Collect Fee is built around what the cashier tells the parent: *this is due till today, you may also pay up to month X, and what you hand over is adjusted like this*.

- **Due till today** (`GET /fees/students/:id/dues`): every unpaid line up to the school's current month (`dueTillToday`), **paid till** (the last month with nothing left), the **advance credit** balance, and the advance-discount rule.
- **Pay ahead:** one dropdown, *Till <month>* or *Full session*, adds the later months.
- **Amount received:** the screen fills in the total, and the cashier types what was actually handed over. The money is spread oldest first: one-off charges, then each month (fine first). Too little leaves the last month part-paid and shows *Still due after this*. Too much is kept as **advance credit**. The server repeats the same arithmetic and refuses a receipt that is short (422).
- **Receipt** (`fee_receipts`): `total` is the cash received; `credit_used` and `credit_added` record credit moved; `summary` (jsonb) keeps the parent's *fee position* printed on the receipt: due before and after, paid till, next due month and amount, credit after, advance discount, fine waived and why.
- **Advance credit** (`student_credits`, a ledger of `advance` / `used` / `refund` / `reversal` entries): it belongs to the student, not the session, so it carries into the next session. Collect Fee offers it (*Use advance credit*). The profile's Fee tab shows the balance and history, with **Refund** (needs `fees.collect` and `fees.discount`, a reason, never more than the balance).
- **Advance-payment discount** (`schools.advance_discount`, off by default): a % (up to 50) off the advance months of chosen fee types, optionally until a last date. It applies only when the receipt clears every remaining month of that fee, and only to fees charged more than once a session (plus transport). The server works it out, so the cashier cannot type it.
- **Fine waiver:** in *Discount or waive fine* (needs `fees.discount`), with a required reason that goes on the receipt and the audit log.
- **Cancel / cheque bounced:** both keep the receipt (status Cancelled or Bounced) and put its fees back as due. Any credit it used comes back, and any credit it added is taken away. If that added credit was already spent on a later receipt, the later one must be cancelled first. *Cheque bounced* exists only for cheque receipts and can add a **bounce charge** (`student_charges`, a one-off line *Cheque bounce charge* that Collect Fee shows first).
- **Transport fee** is billed only in the months the student used transport. The student keeps a list of periods `{from, until, fee}` (`students.extra.transportPeriods`; `until` null = still using). Each month is charged at the fee of the period covering it, still subject to the fee start month.
  - Turning transport on takes `transport.from` (default: the admission month on create, this month on edit). A new fee from a month closes the old period the month before, so earlier months keep the old fee. The same fee with another month corrects the start.
  - Turning it off (`transport: null`) takes `transportUntil`, the last month charged (default: this month). An earlier month corrects a stop.
  - A month that has a payment always stays on the ledger, as paid, whatever the dates say. Months must fall inside the current session (422).
  - Rows saved before periods existed (no `transportPeriods`) are read as one open period from the start, as they were billed before.
- Promotion does not move unpaid dues: they stay on the session they belong to and are collected from that session (switch session at the top). The Promotion screen shows each student's dues and can leave out students who owe money.

### Student Management screens

- **Student Report** (`/student-management/student-report`): everyone enrolled this session, any status, with first admission date, verification, status and the sessions the child studied in. Row actions call the API: Suspend, Make active, Mark inactive, Mark as left, Delete record (refused once fees were collected). Tabs: **Summary** (active students per class-section: boys, girls, new, old, totals, `GET /students/report`), **Profile Status** (completion % and missing fields, the same check as the profile header), **Deleted Students** with Restore (a restore is refused if another record now has the same Aadhaar or numbers).
- **Bulk Edit** (`/student-management/bulk-edit`): Roll Number (per section, number A–Z or by admission no), House Information (tick students, apply house/colour/role), Bulk Admission (CSV template → Check (`dryRun`) → Admit; all rows are validated first and created in one transaction, errors name the row and field; at most 300 rows), Student Bulk Edit (download a section as CSV, edit, upload, see every change before saving). `POST /students/bulk-update` applies items in one transaction; a roll number that clashes with another student of the same section is refused (409) and nothing is saved. Roll, house, class and section changes do not reset profile verification.
- **Promotion & Migration** (`/student-management/promotion-and-migration`): Promotion moves a class-section into a **later** session only (422 otherwise); next class is pre-picked, each row can be changed (repeat a class) or left out; already-placed students show where they are. If no later session exists, the screen offers to create it (inactive). Migration changes class or section inside this session through `bulk-update`.
- **Certificates** (`certificates` table): one register for TC (issued or *offline*: paper TCs entered with their printed number) and Bonafide, Character and Fee certificates. Numbers per type and session: `TC/2627/0001`, `BC/…`, `CC/…`, `FC/…`; a number never repeats (unique index). Details are frozen on the row so a reprint matches the paper. Issuing a TC refuses while fees are due till today unless `allowDues` (the amount is stored as `duesAtIssue`), marks the student Left, and only one active TC per student is allowed (409). Cancelling keeps the number used; cancelling a TC makes a Left student Active again. TC actions need `students.tc`; other certificates need `students.certificate`. The print view (`/student-management/certificate/:id`) uses the school header and the principal's signature.

### Syllabus and teaching progress

Phase 1 of `docs/go-live-plan.md`. Screen: `/academics/syllabus` (tabs My subjects, Tracker, Syllabus plan, Subject teachers, Subjects) and `/academics/syllabus/progress?classId&section&subjectId`.

- **Subjects** (existing `subjects` table) now have a screen. A subject with no classes ticked is taught in every class. Creating, editing and deleting needs `academics.manage`; a subject with a syllabus or subject teachers cannot be deleted, and a class cannot be unticked while it has them.
- **Subject teachers** (`subject_teachers`, per session): one teacher per class, section and subject. It is the link the next phases reuse (marks entry, timetable, homework).
- **Syllabus plan** (`syllabus_chapters`, per session, shared by all sections of a class): units, chapters in teaching order, topics, planned periods and a *finish by* month inside the session. Saving replaces the list but keeps chapter ids, so progress survives edits; a chapter any section has started cannot be removed (422). A chapter list can be pasted from a textbook's contents page. *Copy from last session* fills only class-subjects that are still empty and moves the months forward by the session gap; progress is never copied.
- **Progress** (`syllabus_progress`, one row per chapter and section): Not started (no row) → Teaching → Completed, with start and completion dates (not in the future, inside the session), periods taken and a note. Only the section's subject teacher or someone with `academics.manage` can change it (403 otherwise); every change is audited.
- **Tracker**: per class, section and subject: chapters done, going on, *should be done by now* (chapters whose finish-by month is this month or earlier) and *behind* (= should be done − done). Users without `academics.manage` (teachers) only get rows they are the subject teacher of.
- **Permissions**: new `academics.manage` (admin always; added to existing principals by the migration). Teachers keep `academics.view`.

### Examinations

Phase 2 of `docs/go-live-plan.md`. One exam system (the reference product's two are merged). Screens: `/exams/exams` (tabs Exams, My marks entry, Grading & passing), `/exams/exam?id`, `/exams/marks?examId&section&subjectId`, `/exams/report-card`, `/exams/report-card/print?studentId | classId&section`, and the Report Card tab of the student profile.

- **Tables** (all per session): `exam_settings` (pass %, compartment limit, grade bands, show rank: one row per session, defaults 33%, 2, CBSE A1–E, rank on), `exams` (one per class: name, type, sections, dates, status, weight in the final result), `exam_subjects` (papers: max theory, max practical, own pass marks or null = pass %, date), `exam_marks` (one per paper and student: theory, practical or absent), `exam_remarks` (one per exam and student).
- **Workflow**: Draft → Open (marks entry) → Locked → Published, and back one step (Unpublish, Reopen; back to Draft only without marks). Setup changes only in Draft or Open, and never below marks already entered or dropping a subject or section that has marks. Publishing needs every mark (or Absent) of every non-Left student.
- **Who**: setup, status and grading need `exams.manage` (admin always; principals got it in the migration). Marks: the section's subject teacher (Phase 1 `subject_teachers`) or `exams.manage`, only while Open, each mark 0..maximum (422 with row details otherwise). Remarks: the section's class teacher or `exams.manage`, until published.
- **Rules** (`exams.results.ts`, unit-tested): a paper passes at its pass marks (or pass % of its maximum); Absent is 0 and fails; any missing mark makes the result Pending. Failing 1..compartment-limit papers is Compartment, more is Fail. Rank is competition ranking (1, 2, 2, 4) on percentage across the whole class. The **final result** weighs every exam of the class with a weight, overall and subject by subject (a subject passes at the pass %), and stays Pending until the weights add up to 100% and those exams are locked.
- **Connections**: Promotion shows each student's final result (Published exams only) with *Keep failed students in this class*; issuing a TC fills result and attendance from it and stores `lastResult`; the report card shows attendance from the registers and the principal's signature; the student profile's Report Card tab lists locked exams and the final result.

### Session Setting and year end

Phase 3 of `docs/go-live-plan.md`. Screens: `/school-management/session-settings` (sessions with what each holds, edit timings and student limit, activate, view; the five year-end steps) and `/fee-management/old-dues`. Code: `modules/rollover`.

- **Always from the session being viewed** to a later one. Every step runs in one transaction; a preview (`dryRun`, the default) runs it for real and rolls back, so the preview counts are exact.
- **1. Prepare next session** (`school.manage`): creates the session (refused when the name exists or the dates overlap another session; same timings and limit) or uses a later one, then copies fee structures (same amounts, months moved by whole years, dropped when no month falls in the new year), admission form fees, syllabus chapters (finish-by month moved; progress not copied), subject and class teachers (only active staff and sections that still exist) and exam rules. Each part is copied only into an empty target, so running it twice changes nothing.
- **2. Promote students** (`students.promote`): every active student without a place in the target goes to the next grade by the final result of *published* exams: Pass, or a class without weighted exams, goes up; Fail stays in the class (or waits); Compartment and Pending wait unless chosen to promote. The next grade is the first later class with another name, same stream where it has one; when the next grade has several streams and none matches (10th to 11th Science/Commerce) the student waits for a stream. The last grade passes out (no enrolment). Section is kept where the next class has it. Waiting students are placed one by one in Promotion & Migration. Rules are pure functions in `rollover.service.ts` (`placementFor`, `nextClassOf`), unit-tested.
- **3. Roll numbers** (`students.promote`): students without a roll number get the next numbers of their section, by name or admission number; numbers already given never change.
- **4. Activate**: the existing `POST /sessions/:id/activate`; other sessions stay reachable from the header.
- **5. Old dues** (`fees.report`): students (Left and TC included) still owing fees of an earlier session, with the class they are in now. Fees are collected in that session (switch the header), so receipts stay in that year's books. A session with no fee structures and no receipts shows nothing, because old transport rows bill every month and would show made-up dues.

### Timetable, substitutes and date sheet

Phase 4 of `docs/go-live-plan.md`. Screens: `/academics/timetable` (tabs My timetable, Class timetable, Teachers, Substitutes, Bell & rooms), `/exams/date-sheet` (Date sheet, Invigilation) and `/exams/admit-card`. Code: `modules/timetable`, `modules/exams/exam-plan.*`. Tables: `bell_schedules`, `rooms`, `timetable_slots`, `substitutions`, `exam_duties`; `exam_subjects` gains `start_time`/`end_time` (migration `1797430000000-Timetable`).

- **Bell**: one list of periods and breaks per session, each with summer and winter times; the session's timing picks which set shows. Until saved, a suggested 8-period day is shown. A day, period or break that lessons use cannot be removed. A period can be held in one timing only (`inSummer` / `inWinter` in the period JSON, missing = held), e.g. 8 periods in summer and 6 in winter. Lessons keep their period number: in winter a summer-only period drops out of the grid, today's schedule, substitutions and the overview counts, and its lessons come back in summer. `GET/PUT /timetable/class` take an optional `timing` to show or edit the other timing's grid; a save keeps the section's lessons in periods that timing does not hold.
- **Class timetable**: a section's week is saved as a whole (`academics.manage`). Picking a subject fills in that section's subject teacher (Phase 1); the teacher and room can be changed. Saved means live; there is no approve step.
- **Subject allocation** (Time Table › Subject allocation, `GET/PUT /academics/allocation`): `subject_teachers` rows with `periods_per_week`, edited teacher-wise or class-wise. The cell editor pre-selects the allocated teacher; the class grid shows placed / allocated per subject; **Suggest week** fills only empty cells (spread over days and periods, never twice in a row, never where the teacher is in another section) as unsaved edits. See `docs/teacher-allocation-plan.md`.
- **Conflicts** are refused, never warned: a teacher or a room in two sections in the same period (422 with `details` per cell, which the grid paints red), a lesson in a break, a day or period the bell does not have. Unique indexes back the rules; saves take an advisory lock per school.
- **Teacher's day**: own periods and free periods for a date, plus substitutions taken that day. A teacher sees only their own; `academics.manage` sees anyone's.
- **Substitutes**: there is no staff leave module yet, so a teacher is marked absent here for one date. Each of their periods gets a list of teachers free in that period, ranked by: teaches that section, then fewest periods that day, then name. Nobody can substitute for themselves or be in two places at once. "Not absent after all" clears the day.
- **Date sheet** (`exams.manage`): from one exam name (e.g. Half Yearly) across classes, papers get dates from a start date in their set order, one paper a day per class, a gap of 0–5 open days between papers, skipping off days (Sunday by default) and listed holidays, with one start and end time. Classes run side by side on the same dates. Locked or Published exams refuse ("reopen it to change dates"); papers that do not fit by the last date or the session end are refused. Preview rolls back. A paper's date and time can also be edited on the exam itself, and the exam refuses two papers on one date.
- **Invigilation**: per sitting (date and start time), rooms × teachers per room. Auto-assign takes active staff who teach (subject teachers, class teachers or with timetable periods), fewest duties first, and never puts a teacher in a room while their own subject (for any section sitting it) is being written. Duties can be edited by hand.
- **Admit card**: per exam and section, the date sheet with photo, roll and admission number, and the principal's signature from ID card settings; papers without a date say "To be announced". Desk slips (roll number cards) print from the same page.

### Staff attendance, leave and joining

Phase 5 of `docs/go-live-plan.md`. Screens: `/hr/staff-attendance` (also `/reception/staff-attendance`; Daily register, Monthly sheet), `/hr/staff-leave` (Applications for HR, My leave for any staff login), `/hr/joining-approval`, and the dashboard's **My day** panel. Code: `modules/hr` (rules in `hr.rules.ts`, unit-tested). Tables: `staff_attendance`, `leave_applications`, `joining_requests` (migration `1797440000000-StaffHr`).

- **Who**: the register is kept by `hr.view` or `reception.view`; leave is decided and joining requests are kept by `hr.view`. Every staff login (`actor.staffId`) sees and applies for its own leave and its own month; nobody but the admin decides their own leave. The routes carry no permission decorator; the service checks.
- **Register**: P present, A absent, H half day, with in/out times and a note, for staff who had joined by that date; never a future date. Approved leave is not stored as a mark: the register shows it, and a full day of leave cannot be marked (cancel the leave first). Clearing a status removes the mark.
- **Leave**: CL, SL and PL come out of the yearly allowance on the staff profile (`leaveBalance`); LWP has no limit and is unpaid. Days are school days from the bell schedule (Mon–Sat until one is saved), or 0.5 for a half day (first or second half, one date only). Refused: no school days in the range, overlap with pending or approved leave, more than is left (pending counts when applying). Approving re-checks the balance, removes absent marks on those days and refuses if they were marked present. The applicant or HR can cancel pending leave, or approved leave that has not started.
- **Payroll**: the month view shows `unpaidSuggested` per staff = LWP days + absent days + ½ per half day, never counting a leave day twice. A payslip created without `unpaidDays` (and Create all) uses it; the dialog fills it in.
- **Substitutes**: `/timetable/away` lists staff on approved leave or marked A/H that day with their periods; the Substitutes tab offers each one with periods to cover, and full-day absentees are never suggested as substitutes.
- **Joining**: a request (JR-0001…) holds the candidate's contact, role, designation, department, qualification, experience, expected joining and salary offered. Approve opens Add Staff with these filled in (`?joining=<id>`); saving the staff record then calls approve with the new staff id, which links it (one request per staff member). Reject keeps a reason.
- **My day** (dashboard, any login linked to a staff record): today's periods and substitutions, registers still to take, syllabus subjects behind, upcoming exam duties, leave and balances.

### Notices, messaging, homework and complaints

Phase 6 of `docs/go-live-plan.md`. Screens: `/communication/notice-board`, `/communication/text-sms` and `/communication/whatsapp` (Compose, Sent, Gateway), `/academics/homework` (Homework, Day summary), `/reception/complaints`, the student profile's Complaints tab, the dashboard Notice Board card and two lines on **My day**. Code: `modules/communication` (rules in `communication.rules.ts`, unit-tested), `modules/homework`, `modules/complaints`. Tables: `notices`, `notice_reads`, `attachments`, `messaging_settings`, `message_batches`, `messages`, `homework`, `homework_checks`, `complaints`, `complaint_notes` (migration `1797450000000-Communication`).

- **Attachments**: PDF, PNG or JPEG up to 2 MB, told by their first bytes, kept in Postgres (`bytea`). The browser uploads first (`POST /attachments`, which alone accepts a 3 MB JSON body) and the notice or homework claims the files when it is saved; a file on one record cannot be claimed by another. Downloads need a sign-in. Files uploaded and never saved stay unowned (a clean-up job is for later).
- **Notices**: whole school, staff only, or students (all classes or chosen ones), with a publish date (later = scheduled), optional expiry, pin and attachments. Every staff login sees live notices; `communication.notice` holders also see scheduled and expired ones and post. Only the poster, the admin or the principal edits or deletes one. Opening a live notice records a read; the board shows reads out of active logins. Families get a notice by SMS/WhatsApp from the board.
- **SMS and WhatsApp**: no provider is built in. The school either has none (`provider: none`: every message is saved as *Not sent* so the office can call instead) or its own gateway behind a webhook: one POST per message, JSON `{event, id, school, channel, to (+91…), sender, body}`, header `X-Signature: sha256=<HMAC-SHA256 of the body>` with the school's secret (never returned by the API), 8-second timeout, 8 at a time, no redirects. The URL must be https (http to localhost only outside production). Audiences: whole school, chosen classes/sections, students absent on a date, chosen students, or all staff. `{name}`, `{class}`, `{father}`, `{school}` fill in per person; one message per mobile and text, so siblings sharing a phone get one unless their texts differ. Preview counts people and SMS parts before sending; at most 5,000 per send; failed ones can be retried. Sending needs `communication.sms` or `communication.whatsapp`; the gateway needs `settings.manage`. Message rows are written after the sends finish, so a crash mid-send loses that log (a queue is for later).
- **Homework**: one section, one subject, set on/due on (due ≥ set, inside the session, at most 30 days ahead), details and up to 5 files. Set, edited and checked by the subject teacher of that section, its class teacher, or `academics.manage`; everyone with `academics.view` reads all. Checking marks each student Done / Partly / Not done / Absent (only students of that section, only once it has been set). The day summary shows, per section, which subjects got homework. Send to families builds a personalised message for the section. My day counts homework I set that is due and unchecked.
- **Complaints**: about one student: category, who reported it, severity, incident date (not in the future), confidential flag, CMP-0001 numbers. Anyone with `students.view` raises one; the office (`reception.view`), admin and principal see all, assign (with a follow-up date), close and reopen; others see the ones they raised or were given. The assignee can take it up and resolve it (a note is required). Confidential ones never appear to anyone else, including on the profile. Every change is a note in its history. Complaints cannot be deleted. My day counts open ones given to me.

### Accounts and transport

Phase 7 of `docs/go-live-plan.md`. Screens: `/fee-management/due-slip`, `/fee-management/fee-report`, `/fee-management/visuals`, `/fee-management/discount`, `/ledger-account/collections` (Day book, Other income), `/ledger-account/expenses` (Expenses, Heads), `/ledger-account/ledger-report`, `/transportation/transport-detail` (vehicles), `/transportation/route-detail`, `/transportation/fee-structure` (stop fees), `/transportation/transport-student`. Code: `modules/accounts` (`fee-desk.service.ts`, `books.service.ts`), `modules/transport`, `concessionOff` in `fees/fee-calculator.ts` (unit-tested). Tables: `fee_concessions`, `account_heads`, `ledger_entries`, `ledger_openings`, `vehicles`, `transport_routes` (migration `1797460000000-AccountsTransport`, which also lets an attachment belong to a ledger entry).

- **Scholarships and concessions**: a percent or a fixed amount off one fee type (or transport) each month from a month to a month (or the session end), with a reason and who approved it. The calculator lowers the month's charge before anything else, so dues, due slips, reminders and reports all agree. A month that already has a payment keeps the amount it was charged at. The largest concession covering a month wins; two on the same fee may not overlap. Giving one needs `fees.discount`. Ending one keeps it for the months up to the end month; removing it charges every unpaid month in full.
- **Due slips**: every active student owing at least a set amount up to a month, per class and section or chosen students, with the fee lines, fine, advance credit held and what is left to pay. Printed two to an A4 page, many months of one fee folded into one row; also downloadable for Excel.
- **Fee reminders**: the due list's families by SMS or WhatsApp through Phase 6 messaging, with `{due}` and `{months}` worked out per student on top of the usual placeholders. Preview first; needs `fees.report` and the channel's permission.
- **Fee report and visuals**: collection in a date range (by day, mode, fee, person who collected), and each class's annual fee, paid, due now and students owing for the session. Visuals draws collection by month and paid against due per class. Discounts given lists counter discounts, advance-payment discounts and waived fines receipt by receipt and per person.
- **Books**: one money flow is built from fee receipts (paid ones), fee refunds, salary payments (salary, advance, security refund), and the entries typed here: expenses and other income under heads (common heads can be added in one click). An entry has a voucher number (EXP-/INC-), date inside the session and not ahead of today, mode, party, reference, note and up to 5 bill files (bills open only for `ledger.view`). Entries are never edited or deleted; a wrong one is cancelled with a reason. Cash is mode Cash; UPI, NEFT, cheque and card are the bank. The school sets the session's opening cash and bank; the day book shows opening, received, paid and closing in cash and bank for a day, and the ledger report shows income and spending by head and month with opening and closing balances. Reading and typing entries need `ledger.view`; heads, cancelling, the opening balance and the ledger report need `ledger.report`.
- **Transport**: vehicles with seats, driver, attendant and paper dates (insurance, fitness, permit, pollution; flagged when expired or within 30 days). Routes have a vehicle and stops in order with pickup and drop times and a monthly fee. Putting students on a stop sets their transport fee from a month through the student's transport periods (moving to a stop with the same fee keeps the months already charged); stopping transport ends it after a month. Renaming a route, stop or vehicle carries to the students; a stop fee change waits until "apply stop fees" from a month. A stop with riders, a route with riders and a vehicle on a route cannot be removed. Students whose route and stop were only typed on their record can be turned into routes and stops in one go without changing anyone's fee. Lists need `transport.view` or `transport.fee`; every change needs `transport.fee`.

## 8. Demo data (seed)

`npm run seed` is idempotent (it wipes demo tenants first) and only uses fictional people (phones `90000…`, emails `*.test`).

| Login | Password | Lands on |
|---|---|---|
| `superadmin@schoolerp.test` | `SuperAdmin@123` | Super admin (all schools) |
| `admin@greenfield.test` | `Admin@123` | Greenfield Public School (Admin); also member of Sunrise |
| `principal@sunrise.test` | `Principal@123` | Sunrise Convent School (Principal) |
| `accounts@greenfield.test` | `Accounts@123` | Greenfield (Accountant: fees only) |
| `teacher@greenfield.test` | `Teacher@123` | Greenfield (Teacher: views students, marks attendance for class 5th A) |

Seeded: 9 schools (one suspended, two with expired subscriptions), 3 plans, payments, tickets, two sessions per school, classes Nursery–12th, subjects, departments, ~240 students for Greenfield, staff, 36 enquiries with follow-ups, three counselors, six previous schools and form fees per class, fee types, fee structures and a few months of receipts, and payroll: a salary for every staff member, payslips from April to last month (last month partly waiting for approval or payment), one advance being recovered and one security deposit.

`npm run seed:exams` (after a seed; safe to run again, never in production) adds report-card data: for every class of the current session Unit Test 1 (10%, Published), Half Yearly (30%, Published, with class-teacher remarks), Unit Test 2 (10%, Locked) and Annual (50%, Draft: papers planned, so the final result shows Pending); the past session gets the same four exams all Published, so a finished year with its final result can be shown. Each exam has a paper for every subject the class studies (unit tests 25 marks, pre-primary 20; half yearly and annual 100, pre-primary 50, senior science with practicals). Marks are deterministic: each student has an ability, a strength per subject and small exam-to-exam changes; about 1 paper in 60 is absent and a few weak students fail a subject. Exams that already exist for a class are left untouched.

## 9. UI integration

- `src/lib/api/client.ts`: one `fetch` wrapper. Access token in memory, `credentials: 'include'` for the refresh cookie, automatic single-flight refresh on 401, `x-session-id` header, typed `ApiError`.
- `src/lib/api/<module>.ts` (HTTP) + `src/lib/queries/<module>.ts` (React Query hooks). Pages call hooks only.
- `AuthProvider` switches from localStorage demo to the API; the platform store reads and writes through the API.
- Config-driven list screens get an optional `source` (endpoint + row mapper) so a registry screen moves from mock rows to live data by adding one line. Screens whose module is not built yet keep their mock rows and say so.
- `NEXT_PUBLIC_API_URL` (default `http://localhost:3001/api/v1`).

What reads and writes the API today:

| Area | Screens |
|---|---|
| Sign-in | Login, institute picker, `/change-password` (forced when `mustChangePassword`), Settings › Security |
| Home | Dashboard cards: students, staff, pending actions, fee position, day book, admissions, fee payment status, promotion, attendance, birthdays, monthly collection |
| Students | Students list (server-paged, class/section/gender filters), inactive list, profile (edit every block, photos, verify, subjects, history, documents, medical, fee ledger, receipts, attendance), Create Student form (photos, sibling quick-fill), Check Aadhar with re-admission, Id Card (Frames, print cards and QR stickers), global search |
| Student Management | Student Report (table, class summary, profile status, deleted with restore), Bulk Edit (roll numbers, houses, bulk admission CSV, spreadsheet edit), Promotion & Migration, Transfer Certificate (issued + offline register), Misc. Certificate (Bonafide, Character, Fee), certificate print view |
| Admissions | Enquiry (stats, filters, view with history, edit, follow-up, convert to admission, CSV), New Enquiry form, Visuals, Counselor, Form Fee Structure, Previous School |
| Fees | Collect Fee list and due list, `/fee-management/collect` (pick months, part payment, discount with `fees.discount`, mode and reference), `/fee-management/receipt` (print, cancel with reason), Fee Invoice / Receipt list |
| Staff | Active and de-active lists, profile (de-activate, login and access), Add Staff form |
| Attendance | Mark register, dashboard, class teachers |
| Settings | School profile, users with logins, subscription, fee rule for mid-session admissions |
| School setup | School Management › Classes: classes, streams and sections with this session's students, class teachers and fee structures; add, edit, delete |
| HR payroll | Payroll month, payslips (create, approve, reject, pay, print), advance salary, salary heads, security money, salary transactions, staff profile › Salary |
| Platform | Super admin schools, plans, payments, tickets |

Still on demo data, marked in the UI where a screen shows numbers: exams, academics, transport, ledger and expenses, leave and staff attendance, communication, calendar events and notices, receipt/printer/SMS settings.

## 10. Build phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Core: config, security, context, tenancy, errors, sequences, audit, health, migrations, seed runner | this change |
| 1 | Auth, platform (schools, plans, subscriptions, tickets), sessions, departments, classes, subjects, staff + permissions | this change |
| 2 | Enquiries, students, dashboard | this change |
| 3 | Fee types, fee structures, collect fee + receipts, dues | this change |
| 4 | Transport, ledger (collections, expenses), academics (timetable, homework, syllabus, calendar) | syllabus, subject teachers, timetable, substitutes, transport routes and vehicles, due slips, fee reports, concessions, expenses, day book and ledger done; academic calendar next (see `docs/go-live-plan.md`) |
| 5 | Exams (one system), certificates, Design Studio templates | exams, date sheet, invigilation, admit cards and certificates done; Design Studio next |
| 6 | Reception, HR & payroll, communication (notices, SMS, WhatsApp) | payroll, staff attendance, leave, joining approval, notices, SMS/WhatsApp hook, homework and complaints done; visitor control next |
| 7 | Website builder, payment gateway, biometric | next |
| 8 | Go-live hardening (go-live plan phase 8) | onboarding checklist, staff import, health and alerts, production checks, backups and restore drill, mobile pass, UAT lists done |

Every later phase uses the same module template, scoped repositories, Zod schemas and list utility, so each module is mostly entity + schema + service rules.

## 11. Operations

- `docker compose up -d` (Postgres 17 with a named volume), `npm run migration:run`, `npm run seed`, `npm run start:dev`.
- Graceful shutdown. `GET /health/live` (process only), `GET /health` and `/health/ready` (database up and every migration in the build applied; 503 otherwise). Idle keep-alive 65 s for load balancers.
- Logs: JSON lines in production (`LOG_FORMAT`), with `requestId` (also returned as `x-request-id`; the UI shows its first 8 characters on unexpected errors). Slow requests (`SLOW_REQUEST_MS`) and every 500 are logged; 500s are also posted to `ALERT_WEBHOOK_URL` (one per error and route every 10 minutes, no bodies, SQL or personal data).
- Production start refuses the development JWT secret, http or localhost CORS origins, default database passwords and an http alert hook (`productionProblems` in `config/env.ts`, unit-tested).
- Backups: `npm run db:backup` (pg_dump custom format + sha256, keeps `BACKUP_KEEP`), `npm run db:restore -- --drill` (restores into a temporary database, checks checksum, tables, rows and migrations, drops it) and `--into <new db>` (never overwrites). `npm run create-super-admin` makes the first platform account on an empty production database. Full guide: `docs/deployment.md`.
- Go-live: `GET /onboarding/checklist` (`school.manage`) works out the setup steps from the school's data: profile, session, classes, subjects, staff, teacher logins, class teachers, fee structure, students, opening balance (required); timetable and SMS gateway (can wait). Screen: School Management › Getting started, plus a dashboard strip until done. `POST /staff/bulk` imports staff (dry run checks fields, duplicates in the file and against existing staff; then all rows in one transaction). Trial-day lists: `docs/uat-checklists.md`.
