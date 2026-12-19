# Demo UI plan (school-ui)

Goal: a clickable demo of the **whole** ERP navigation in `school-ui`. It uses the MSM theme and shell ([msm-reference-notes.md](msm-reference-notes.md) part B) and mock data only. Backend integration comes later, module by module, by swapping hook `queryFn`s from mock to API.

Source of truth for screens: [feature-notes.md](feature-notes.md). Rules: [../CONTEXT.md](../CONTEXT.md).

## Ground rules

- The data layer matches MSM. Pages call `lib/queries/<module>.ts` hooks. During the demo those hooks read `lib/mock/<module>.ts`. Types live in `lib/types/<module>.ts` and are named to become the API contract.
- Mock people are obviously fake. Nothing comes from the reference school.
- Every list uses the spec's columns and tabs exactly, plus the standard toolbar: search, Filter, Export, column options, pagination.
- Every form uses the spec's fields, options and required marks (§23). Saving updates the in-memory mock store and shows a toast.
- Screens the spec does not describe (see CONTEXT.md, "What the notes do not specify") show the list or shell only, with a "Not specified yet" panel. Their insides are not invented.
- One **Examinations** module replaces Exam Control and Exam V2 (CONTEXT.md "better" rule). Design Studio stays.
- A billing reminder is a dismissible banner, never a blocking modal.

## Phase 0: Foundation

1. Dependencies, from MSM:
   - `@base-ui/react`, `shadcn`, `tw-animate-css`
   - `lucide-react`, `next-themes`, `sonner`
   - `clsx`, `tailwind-merge`, `class-variance-authority`
   - `@tanstack/react-query`, `recharts`, `date-fns`
   - `react-hook-form`, `zod`, `@hookform/resolvers`, `cmdk`
2. Theme: port the `globals.css` tokens, mesh background and glass utilities. Add `components.json`.
3. UI kit: copy `components/ui/*` from MSM.
4. Shared components:
   - Copy `PageHeader`, `GlassPanel`, `StatCard`, `StatusBadge`, `EmptyState`, `ErrorState`, `ConfirmDialog`, `ThemeToggle`.
   - Upgrade `DataTable`: column visibility, Filter and Export buttons, page size, numbered pages.
   - Add `TabbedPage`, `FormSection`, `Field` (shows the required mark), and `NotSpecified`.
5. Shell:
   - `AppShell` with a grouped sidebar.
   - School switcher brand.
   - Header with Ctrl+K search, session switcher, subscription chip, Tickets, Support, Settings and theme.
   - Billing banner.
   - Profile footer.
6. Demo auth:
   - `/login` (email or mobile plus password; any input works in the demo).
   - `/schools` ("Select institute" cards, Apply to institute, Join with invitation code).
   - A demo `AuthProvider` with an `admin` role, so `hasPermission` is already wired.
7. `lib/navigation.ts` holds the full sidebar below.

## Phase 1: Every route, with real lists

For each sidebar item:

- a page with `PageHeader`
- the spec's tabs
- a `DataTable` with the spec's columns and around 15–30 mock rows
- the spec's action buttons

This makes the whole ERP navigable end to end.

## Phase 2: Forms and dialogs from the field catalog

Build in the CONTEXT.md build order:

1. School Management: Session add/edit/activate, Add Class (standard class, stream, then sections), sections with class teacher, Add Subject, Department + Assign HOD. Access Control: by staff, by permission, role map.
2. Enquiry (full form, 6 sections). Counselor (both paths, choice step only). Form Fee Structure. Previous School.
3. Student: Aadhaar gate → Create Student (all groups, sibling quick-fill, documents checklist, Add / Preview & Register). Bulk Edit cards. Promotion. TC and Offline TC. Certificates.
4. Fees: Fee Type, Relaxation Category, New Fee Structure Group step 1, with steps 2–3 shown as not specified. Discount authority. Collect Fee search, with the post-select screen not specified.
5. Transport: Add Vehicle, Add Route, transport fee + fine dates, Add Transport Mapping. Ledger: Collection step 1 and Expense (both modes).
6. Academics: Homework, Syllabus, Weekly Off, Events. Exams: Create exam, Admit card (copy or new), Grading presets, Report card filters.
7. Reception: Complaint, Visitor. HR: Add Staff (all groups). Notice, SMS compose, WhatsApp template list. Biometric device. Website content forms. Payment gateway orders and config cards. Ticket form.

## Phase 3: Detail pages

- Student profile: tabs for Profile, Report Card, Fee, Attendance, Documents, Medical and Complaints, plus the Fee Ledger action. Profile blocks show a verification state.
- Staff profile `/hr/staff/[id]`.
- Dashboard: all 15 cards, the card-settings dialog (toggle and reorder, saved in localStorage), and fee figures masked until "Show amounts".

## Route map (sidebar → `app/(school)/...`)

| Group | Module | Item → route |
|---|---|---|
| Overview | Dashboard | `/dashboard` |
| Overview | Tickets | `/tickets` |
| Admissions & Students | Admission Process | Visuals `/admission-enquiry/visuals` · Enquiry `/admission-enquiry/enquiry` (+ `/new`) · Counselor `/admission-enquiry/counselor` · Form Fee Structure `/admission-enquiry/form-fee-structure` · Previous School `/admission-enquiry/previous-school` |
| Admissions & Students | Student Management | Students `/student-management/students` (+ `/create-student`, `/[id]`) · Student Report `/student-management/student-report` · Bulk Edit `/student-management/bulk-edit` · Id Card `/student-management/id-card` · Promotion & Migration `/student-management/promotion-and-migration` · Transfer Certificate `/student-management/alumni` · Misc. Certificate `/student-management/certificate` |
| Operations | Transportation | Transport Detail `/transportation/transport-detail` · Route Detail `/transportation/route-detail` · Fee Structure `/transportation/fee-structure` · Transport Student `/transportation/transport-student` |
| Finance | Fee Management | Visuals `/fee-management/visuals` · Fee Structure `/fee-management/fee-structure` · Collect Fee `/fee-management/collect-fee` · Due List `/fee-management/due-list` · Due Slip `/fee-management/due-slip` · Fee Report `/fee-management/fee-report` · Fee Invoice/Receipt `/fee-management/fee-invoice` · Discount `/fee-management/discount` |
| Finance | Ledger / Accounts | Collections `/ledger-account/collections` · Expenses `/ledger-account/expenses` · Ledger Report `/ledger-account/ledger-report` |
| Academics | Academics | Time Table `/academics/timetable` · Homework `/academics/homework` · Syllabus `/academics/syllabus` · Academic Calendar `/academics/academic-calendar` |
| Academics | Examinations (merged) | Exams & Tests `/exams/exams` (tabs: Exams, Exam Form, Grading) · Admit Card `/exams/admit-card` (tabs: Admit/Attendance, Desk Slip) · Report Card `/exams/report-card` (tabs: Report Cards, Marks by Subject, Templates, Grade Bands, Passing) |
| Academics | Design Studio | Templates `/design-studio/templates` |
| Administration | Reception | Complaints `/reception/complaints` · Staff Attendance `/reception/staff-attendance` · Visitor Control `/reception/visitor-control` |
| Administration | Human Resources | Joining Approval `/hr/joining-approval` · Staff Management `/hr/staff-management` (+ `/hr/staff/new`, `/hr/staff/[id]`) · Staff Leave `/hr/staff-leave` · Payroll `/hr/payroll` |
| Administration | Communication | What's New `/communication/whats-new` · Notice Board `/communication/notice-board` · Text SMS `/communication/text-sms` · WhatsApp Message `/communication/whatsapp` |
| Administration | School Management | Session Setting `/school-management/session-settings` · Bills & Usage `/school-management/bills-usage` · Classes `/school-management/classes` · Departments `/school-management/departments` |
| Administration | Access Control | Permission `/access-control/permission` |
| Administration | Bio-Metric | Device Detail `/bio-metric/device-detail` · Punch Log `/bio-metric/punch-log` · User Detail `/bio-metric/user-detail` |
| Tools | Website Builder | Theme Setting `/website-builder/theme` · School Information `/website-builder/school-information` · Home Page `/website-builder/home-page` · Gallery And Links `/website-builder/gallery` · About Us `/website-builder/about-us` · Academics `/website-builder/academics` · Achievements Hub `/website-builder/achievements` |
| Tools | Payment Gateway | Orders `/payment-gateway/orders` · Configuration `/payment-gateway/configuration` |

Outside the shell: `/login`, `/schools`.

## File layout (school-ui)

```
src/
  app/
    login/  schools/
    (school)/layout.tsx          AuthGate + AppShell
    (school)/<routes above>
  components/
    ui/                           from MSM
    shared/                       PageHeader, DataTable, StatCard, FormSection, ...
    layout/                       AppShell, SidebarNav, SchoolSwitcher, AppHeader, GlobalSearch, SessionSwitcher, BillingBanner
    features/<module>/            forms and dialogs per module
  lib/
    navigation.ts  utils.ts  format.ts
    types/<module>.ts
    mock/<module>.ts             fake data + in-memory store
    queries/<module>.ts          React Query hooks (mock now, API later)
    auth/auth-context.tsx         demo auth, same API as MSM
```

## Done means

- `npm run build` and `npm run lint` pass in `school-ui`.
- Every sidebar link opens a page that renders in light and dark.
- Phase 2 forms validate their required fields and save to the mock store.
