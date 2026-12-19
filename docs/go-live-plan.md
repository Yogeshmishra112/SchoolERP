# Go-live plan: one school, admission to next class

Status on 16 Dec 2026, and the phases that make SchoolERP ready for a new school's full year.

## 1. Where we stand

**Live (saved in the database, tested by the smoke test):**

| Area | Live screens |
|---|---|
| Admission | Enquiry, follow-ups, counselors, previous schools, form fee, visuals, convert to admission |
| Students | Students list and profile, Check Aadhar / re-admit, Student Report, Bulk Edit (rolls, houses, CSV admission, CSV edit), ID cards, Promotion & Migration, Transfer and Misc. certificates |
| Classes | Classes, sections, streams (School Management › Classes) |
| Attendance | Class teachers, daily register, dashboard, absentees, monthly sheet |
| Fees | Fee types, class-wise fee structure, collect fee (dues till today, pay ahead, credit, discount, fine waiver, cheque bounce), receipts, due list, transport fee periods |
| Academics | Subjects per class, subject teachers, syllabus and progress tracker, timetable (bell, class grid with conflict checks, teacher day view, substitutes) |
| Exams | Exams and marks entry, grading, results and final result, report card, date sheet, invigilation, admit cards and desk slips |
| Sessions | Session Setting, year end (prepare next session, promote by result, roll numbers, activate), old dues |
| Staff | Staff list, logins, payroll (heads, salary, payslips, advances, security money), staff attendance, leave with balances, joining approval, teacher's My day |
| Accounts | Due slips, fee report and visuals, scholarships and concessions, discount report, fee reminders by SMS/WhatsApp, expenses with bills, other income, day book with cash and bank, ledger report |
| Transport | Vehicles with paper expiry, routes with stops, times and stop fees, route-wise students, putting students on a stop (sets their fee) |
| Go-live | Getting started checklist, student and staff import from a spreadsheet, health checks, error alerts, daily backups with a tested restore, production guide and trial-day checklists |
| Communication | Notice board with attachments and read counts, SMS and WhatsApp through the school's own gateway (preview, history, retry), homework with checking, student complaints |
| Platform | Schools, plans, subscriptions, support tickets |

**Still sample data.** The ones a school needs in its first year:

| Gap | Why it blocks a real year |
|---|---|

Not needed to go live (later): website builder, payment gateway, biometric devices, design studio, parent/student app.

**Answer: yes, ready for a first school.** A school can admit, keep students, take attendance, collect fees, pay staff, plan teaching, run the timetable, hold exams, publish results, post notices, set homework, message parents and start the next session today. They can also keep the accounts (due slips, reminders, expenses, day book, ledger) and run transport routes. Go-live hardening is done: a Getting started checklist, student and staff import, a mobile pass on teacher screens, backups with a tested restore, health checks, error alerts and a production setup guide (`docs/deployment.md`). What remains is running the first school: deploy it, let its admin finish Getting started, and pass the trial-day checklists (`docs/uat-checklists.md`). SMS and WhatsApp go out only once the school connects its own gateway.

## 2. Phases

Each phase ends with: migration (reversible), API with tests, smoke checks on smoke-only data, browser test, guide and design doc updates.

| Phase | Builds | Connects to |
|---|---|---|
| **1. Academics foundation** (done, Dec 2026) | Subjects per class screen, **subject teachers** (who teaches which subject in which section), **syllabus** per class and subject (units → chapters, periods, target month), **teacher progress** (chapter started / completed, periods taken, note), principal's **syllabus tracker** (done vs expected by now, behind flags), teacher's "My subjects" | Classes, staff logins, sessions (copy syllabus to the next session) |
| **2. Exams and results** (done, Dec 2026) | Exam setup (term, classes, subjects, max marks theory/practical), marks entry by subject teacher (max-mark validation, absent), lock and approve, grades, report card PDF, result (pass / fail / compartment) | Subject teachers (who enters marks), attendance (days present on the report card), Promotion (pre-fill pass → next class, fail → same class), TC (last exam result) |
| **3. Session lifecycle** (done, Dec 2026) | Session Setting screen, **new-session wizard**: create session, copy fee structure, syllabus, class teachers and subject teachers, promote by result, set rolls, carry-forward list of old dues | Fees, Promotion, Bulk Edit, Phase 1–2 data |
| **4. Timetable and exam date sheet** (done, Dec 2026) | Periods and bell timing, class-wise timetable from subject teachers with conflict checks (teacher double-booked, room busy), teacher's day view and free periods, substitutes; exam date sheet generator (date range, gap, one paper a day per class) and invigilation duties | Subject teachers, staff leave (substitutes), exams |
| **5. Staff** (done, Dec 2026) | Staff attendance, leave apply / approve with balance, joining approval, teacher dashboard (today's periods, pending attendance, syllabus behind, exam duties) | Payroll (leave without pay), timetable (substitutes) |
| **6. Communication and student welfare** (done, Dec 2026) | Notices and circulars, homework (class + subject, due date, attachments), student complaints / behaviour records (teacher raises, principal assigns and closes, confidential history), SMS/WhatsApp provider hook | Student profile (behaviour tab), subject teachers |
| **7. Accounts and transport** (done, Dec 2026) | Due slip, fee report, discount / scholarship screen, fee reminders, expenses and day book, routes, vehicles, stops, route-wise students | Fees, transport periods |
| **8. Go-live hardening** (done, Dec 2026) | New-school onboarding checklist (profile → classes → subjects → fee structure → staff import → student CSV import), UAT checklist for teacher / principal / accountant (the "do it without help" tasks), mobile layout pass, backups and restore drill, production config, monitoring | Everything |

## 3. Rules that stay true in every phase

- One student record, one staff record: every module links to them, never copies them.
- Every change is audited (who, when, what).
- A teacher sees and changes only their own classes and subjects; principal and admin see all.
- Nothing silently deletes history: things in use are cancelled or deactivated, not removed.
- A new session never loses the old one: old dues, results and records stay readable.
