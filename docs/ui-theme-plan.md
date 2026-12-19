# UI plan: one table theme and wide-screen layouts

Goal: every list, register and report in SchoolERP looks and behaves like the purchases table in the MSM medical store
app: a clean grid with column lines, small uppercase headers, right-aligned money, a status tag beside the main value,
and compact action buttons. The app also uses the full width of big monitors (1920 px and 2560 px) instead of leaving a
third of the screen empty.

Status: **all 7 phases done** (18 Dec 2026). Decisions taken: full width on big monitors, 40 px rows (compact 32 px for long registers), glass panels kept.

## 1. What we are copying from MSM

Source: `medi-store-management-dashboard/components/ui/table.tsx` and `components/shared/data-table.tsx`.

| Part | MSM rule |
|---|---|
| Grid | `border-collapse`, a 1 px border on every cell, so headers and values line up in columns |
| Container | rounded-xl outer border, card background, `overflow-hidden`; scrolls sideways inside the box, never the page |
| Header | muted background (`bg-muted/60`), 10 px uppercase semibold, wide letter spacing, muted colour, 40 px tall, no wrap |
| Cells | 10 px side padding, 8 px top and bottom, no wrap; numbers `tabular-nums` and right-aligned |
| Rows | light hover tint; clickable rows show a pointer |
| Sorting | small up-down icon beside sortable headers; click cycles ascending, descending, off |
| Status | a short coloured word next to the main value ("Partial return", "Draft"), not a separate column |
| Money due | red and medium weight when above zero, grey ₹0.00 when settled |
| Actions | last column "ACTIONS": small pill buttons (32 px tall); the main action filled (Pay), the rest outlined (View, Return) |
| Paging | "Showing 1–10 of 42" with Previous / Next under the table |
| Phone | the table turns into one card per row: title, label/value pairs, action buttons at the bottom (44 px touch targets) |
| States | the same box for loading (skeleton rows), empty ("No records found") and error (Retry) |

## 2. Where SchoolERP stands today

- **Three kinds of table.** `ui/table.tsx` (12 screens) draws only row lines, with normal-case headers. `DataGrid` (all
  registry screens: students, staff, enquiries…) wraps that. **37 components build their own `<table>`** with
  hand-written classes, so padding, header style, borders and number alignment differ from screen to screen.
- **Content is capped at 1440 px** (`max-w-[90rem]` in `components/layout/app-shell.tsx`). Measured with the sidebar open:

  | Screen width | Space for content | Used | Empty |
  |---|---|---|---|
  | 1920 px | 1,664 px | 1,440 px | 224 px (13%) |
  | 2560 px | 2,289 px | 1,440 px | 849 px (37%) |

  Every page measured (syllabus, students, fee report, day book, payroll, due slip, dashboard) stops at 1440 px.
- **Some panels are narrower still:** messaging compose (`max-w-3xl`), the certificate, receipt and payslip views (A4 on
  purpose: these stay).
- **Editable tables** (syllabus plan, marks entry, fee structure, bulk edit) put inputs with their own rounded borders
  inside cells, which looks busy next to a grid.
- Phones are fine already (Phase 8 mobile pass): tables scroll sideways inside their box.

## 3. The theme: rules every table follows

### 3.1 Components (built once, used everywhere)

| Component | What it does |
|---|---|
| `ui/table.tsx` (restyled) | the MSM grid look; every existing user changes at once |
| `DataTable` (new, `components/shared/data-table.tsx`) | columns as config (`header`, `cell`, `align`, `sortValue`, `width`, `hideBelow`, `sticky`), sorting, paging, loading/empty/error, phone cards, optional row selection with checkboxes |
| `RowActions` | the ACTIONS cell: up to 3 pill buttons, the rest in a "⋯" menu; the main action filled |
| `MoneyCell` | ₹ with Indian grouping, right-aligned, tabular; `tone="due"` makes it red above zero |
| `StatusTag` | the small coloured word beside a value; same colours as `StatusBadge` |
| `TableToolbar` | one row above the table: search, filters, the page's buttons (Excel, Print, Add) on the right |
| `GridInput` | a borderless input that fills a cell (for editable tables); shows a ring only on focus or error |
| `.erp-table` CSS class (in `globals.css`) | the same look for a plain `<table>`, so print layouts (report card, due slip) can share it |

### 3.2 Visual rules

- **Density:** "comfortable" (40 px rows) by default; "compact" (32 px) for registers with many rows (marks, attendance,
  day book). One table prop, no per-page CSS.
- **Columns:** text left, numbers and money right, status and checkboxes centre. Dates as `16 Dec 2026`. Long text truncates
  with a tooltip; nothing wraps inside a row except remarks.
- **Header:** 10–11 px uppercase, `tracking-wide`, muted; the sort icon shows only on sortable columns.
- **Sticky parts:** the header sticks while scrolling long tables; the first column (student name) sticks on wide tables
  (marks entry, timetable, attendance month, fee report).
- **Totals:** a footer row in the same grid, bold, muted background (fee report, day book, payroll, ledger).
- **Colour use:** red only for money owed or failure; green for paid or pass; amber for pending or draft. Always with a
  word, never colour alone.
- **Dark mode:** borders `border-border`, header `bg-muted/40`; checked in both themes.
- **Print:** grids print with thin black lines and no hover or button columns (`.no-print` on ACTIONS).

## 4. Wide screens: rules

New breakpoints in `globals.css`: `3xl` = 1920 px and `4xl` = 2400 px (Tailwind already has `2xl` = 1536 px).

| Page type | Rule | Examples |
|---|---|---|
| **Lists, registers, reports** | full width (no cap); side padding grows (24 px, 32 px from `3xl`) | students, staff, enquiries, fee report, day book, payroll, due slip, homework, complaints |
| **Editors with a table** | full width; columns get sensible minimum widths, the free space goes to the text columns | syllabus plan, marks entry, fee structure, bulk edit, timetable |
| **Dashboard** | card grid grows: 3 columns on desktop, 4 from `3xl`, 5 from `4xl`; stat tiles 4 → 6 → 8 per row | dashboard, attendance dashboard, fee visuals |
| **Profiles and details** | header across the top; tab content in two columns from `2xl` (e.g. profile details beside fee summary), three from `4xl` | student profile, staff profile, exam detail |
| **Forms** | stay readable (max 1200 px) but switch to 2–3 field columns from `xl`; a summary or help panel sits beside the form on wide screens | admission form, add staff, settings |
| **List + detail** | from `3xl`, picking a row opens it in a right-hand panel instead of a new page | collect fee (student list + dues), complaints, enquiries |
| **Print views** | unchanged: A4 width | receipts, report cards, certificates, payslips, ID cards |

The shell gets a `width` setting per page (`full` default, `readable`, `print`) instead of the single 1440 px cap.

## 5. Phases

Each phase ends with the checks in section 6. The phases can ship one at a time; screens not yet converted keep working.

| Phase | Work | Screens |
|---|---|---|
| **1. Foundations ✅ done** | restyle `ui/table.tsx`; build `DataTable`, `RowActions`, `MoneyCell`, `StatusTag`, `TableToolbar`, `GridInput`, `.erp-table`; page `width` setting and the `3xl`/`4xl` breakpoints; full width for list pages | all 12 `ui/table` users and every registry screen through `DataGrid` (students, staff, enquiries, admission masters, classes, payroll…) change in one go |
| **2. Fees and accounts ✅ done** | convert to `DataTable` with money cells, totals rows, row actions (Collect, Receipt, Cancel) | collect fee, fee structure, due slip, fee report, discount, day book, expenses / other income, ledger, old dues |
| **3. Students and admissions ✅ done** | registry polish (sorting, sticky name column, row actions), bulk edit with `GridInput`, promotion | student list, bulk edit, promotion, ID cards, certificates lists |
| **4. Academics and exams ✅ done** | editable grids with `GridInput`, compact density, sticky first column | syllabus plan and tracker, marks entry, exams list and detail, date sheet, admit cards, report card screen, homework, timetable, attendance registers |
| **5. Staff, transport and the rest ✅ done** | conversion and row actions | staff attendance, leave, joining approval, payroll, vehicles, routes, riders, complaints, messaging history, session settings, settings |
| **6. Wide-screen layouts ✅ done** | dashboard grid, two-column profile tabs, list + detail panels, wider forms | dashboard, student and staff profiles, collect fee, complaints, enquiries, forms |
| **7. Clean-up and guard ✅ done** | delete the hand-built table classes; a lint check that fails on a raw `<table>` outside `components/ui` and print views; screenshots of every main screen at each width for the record | whole app |

Rough size: phase 1 is the biggest single piece (about a day and a half); phases 2–5 are about a day each; phase 6 about
a day and a half; phase 7 half a day.

### Phase 1: what was built

- `components/ui/table.tsx`: the grid look (cell lines, 11 px uppercase headers, `framed` and `density` props, print lines).
- `components/shared/data-table.tsx`: `DataTable` (sorting, paging with "Showing 1–25 of 285", loading / empty / error, selection, totals footer, sticky first column, phone cards). Screens move to it from phase 2.
- `components/shared/table-parts.tsx`: `MoneyCell`, `StatusTag`, `RowActions`, `TableToolbar`, `GridInput`.
- `globals.css`: breakpoints `3xl` (1920 px) and `4xl` (2400 px), the `.erp-table` class for plain tables, print rules.
- Shell: no 1440 px cap; side padding 32 px from `3xl`. Registry forms cap themselves at 1200 px. Dashboard cards: 4 columns from 1920 px, 5 from 2400 px.
- Registry lists (`DataGrid`): the grid look, an "Actions" column with the first two everyday actions as pill buttons and the rest in the "⋯" menu.
- Measured: students list 1,600 px wide at 1920 (was 1,440) and 2,240 px at 2560; no sideways page scroll at 375 px.

### Phase 2: what changed

- Fee report: class-wise table sortable, sticky class column, totals row, dues in red; "by fee / mode / person / day" tables share `AmountShareTable` (amount, share %, total). Stat tiles 8 in a row from 1920 px.
- Due slip: `DataTable` with the checkboxes kept (print and reminders use the ticked students), selected total under the table, cards on phones. The printed A4 slips are unchanged.
- Old dues: `DataTable` with totals and a sticky student column.
- Day book (Collections), other income and expenses: compact `DataTable`; receipts link in blue; In green, Out red; Cancel is a red action button and cancelled entries carry a "Cancelled" tag.
- Ledger report: income and expense heads through `AmountShareTable`; month-by-month with a totals row.
- Collect fee: the months due are a grid (month, fees, fine, due, "Part paid" tag); the discount table uses borderless `GridInput`s.
- Fee structure: the month grid and fee types in the new grid; Edit / Remove are pill buttons in an Actions column.
- Discount: concessions, by-person and discounts-given tables in the grid; End is a red action button.
- Not changed: the receipt print view (A4).

### Phase 3: what changed

- List screens (`DataGrid`): click a column header to sort (arrow shows the direction; third click clears). Live lists sort through the API across every page, using the sort keys each endpoint already allows: students (roll, admission no, name, admission date, class), staff (code, name, joining date), enquiries (date, follow-up, name), receipts (date, total), certificates (number, issue date). Sample-data screens sort any column. The name column stays in place while the grid scrolls sideways.
- Bulk edit: roll numbers, houses and the "what will change" preview are grids; roll and house fields are borderless cell inputs; a repeated roll number turns red.
- Promotion and migration: both student tables are grids with ticked rows highlighted and dues in red (grey at zero).
- ID card list: grid header; certificates (TC, misc.) get sortable number and date columns.
- Not changed: printed certificates and ID cards.

### Phase 4: what changed

- Syllabus plan: the chapter grid uses borderless cell inputs and a borderless "Finish by" month picker (`NativeSelect bare`), with minimum widths so chapter names stay readable at 1280 px; the up / down / remove buttons sit in an "Order" column. Tracker and "My subjects" use the grid; Subjects has Edit / Delete action pills.
- Marks entry: compact rows, the student column stays put while scrolling sideways, mark boxes are cell inputs (red when invalid), Absent is a proper checkbox, the total is bold and the last column is headed "Result". Enter and the arrow keys still move up and down.
- Exams list, exam detail (per-section progress), new-exam papers grid and grade scale: grid look, cell inputs in the editable ones.
- Class results (report card screen): compact, student column pinned.
- Date sheet, profile report card, homework (Check / Send / Edit / Delete as action pills), timetable (class and teacher weeks, bell times), attendance class-wise, absentees and the monthly register (compact, pinned student column).
- Timetable: the narrow break columns ("Short break", "Lunch") wrap their header so they don't run into the next period.
- Not changed: admit cards and the printed report card (A4 layouts).

### Phase 5: what changed

- Staff attendance: the daily register's in / out / note boxes are borderless cell inputs; the monthly sheet is compact with the staff name pinned (all 31 days fit at 1920 px).
- Joining approval and staff leave: Approve (filled), Reject (red), Edit / Cancel leave are pill buttons in an Actions column; long notes and reasons wrap instead of stretching the row.
- Vehicles: Edit / Remove pills. Riders, complaints, messaging history (View pill) and the recipient list, session settings (Activate / View / Edit pills, roll-number preview), settings and the tables inside registry forms all use the grid.
- Payroll, staff salary and routes already used the shared table from phase 1.
- Not changed: payslip and certificate print views (A4).

### Phase 6: what changed

- Dashboard: cards in a row take the row's height (no ragged gaps) and the grid back-fills holes left by wide cards.
- Student and staff profiles: info cards in two columns from 1024 px and three from 1920 px; the student's Fee tab puts "Fees this session" and "Receipts" side by side from 1920 px.
- List + detail from 1920 px (below that, nothing changes):
  - Collect Fee: clicking a student (or Collect) opens their dues and the payment form beside the list; the open student is kept in the address (`?student=`), so a reload or a shared link reopens it. "Full page" opens the old screen. Any registry list can do the same with `detail` on its tab.
  - Complaints and enquiries: the detail that used to open as a pop-up opens beside the list (`components/shared/detail-view.tsx`: the same component is a dialog on smaller screens and a panel on wide ones). The open row is highlighted.
- Long forms (create student, add staff, new enquiry): from 1920 px a "Sections" guide sits beside the form, with how many required fields each section has filled; a click jumps to that section.
- Checked at 2560, 1920, 1440 and 375 px; no sideways page scroll on phones.

### Phase 7: what changed

- Removed: the `.erp-table` CSS class (no screen used it after phases 2–5), the unused `TableToolbar` part, and nine extra scroll wrappers around tables (the shared table scrolls by itself).
- Guard: `eslint.config.mjs` fails on a raw `<table>` anywhere in `src` except `components/ui` and the six A4 print views (receipt, payslip, certificate, admit card, printed report card, due slips). New screens must use `Table`, `DataTable` or `DataGrid`.
- Record: full-page screenshots of 14 main screens at 375, 1440, 1920 and 2560 px in `docs/screenshots/ui-theme/<width>/` (taken in dark mode, demo school admin).

## 6. Checks for every converted screen

- Looks right at **375, 768, 1280, 1440, 1920 and 2560 px**, light and dark. No sideways page scroll; a wide table
  scrolls inside its own box.
- At 1920 and 2560 px the page uses the full width (or its two/three-column layout); no strip of empty space beside it.
- Headers line up with their values; money right-aligned with ₹ and Indian grouping; dues red only above zero.
- Sorting, paging, search and filters still give the same rows as before; Excel downloads unchanged.
- Loading, empty and error states show inside the table box.
- Keyboard: Tab moves through row actions; in editable grids Enter moves down a row (marks, syllabus).
- Print views still fit A4.
- Typecheck, lint and the smoke test pass.

## 7. Risks and how we handle them

- **Inputs inside a bordered grid look heavy:** `GridInput` has no border of its own; the cell border is the box.
- **Very wide tables on 1280 px laptops** (marks entry with 10 subjects, the monthly attendance register): sticky first
  column and sideways scroll inside the box; nothing squeezes below its minimum width.
- **Full width makes short tables look stretched:** text columns take the extra space, number columns keep a fixed width,
  and the toolbar sits on the same line as the title.
- **Mock screens still using demo data** keep working: they render through `DataGrid`, which phase 1 converts.

## 8. Decisions for you

1. **Width on big monitors:** full width (recommended), or a softer cap such as 1920 px of content?
2. **Default row height:** comfortable 40 px (recommended, closest to MSM) or compact 32 px everywhere?
3. **Glass background:** keep the glass panels around tables (current look), or plain white cards like MSM for a
   cleaner, more "accounting" feel? MSM uses plain cards behind its tables.
