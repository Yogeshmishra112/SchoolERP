# Teacher allocation and timetable suggestion: plan

**Goal:** the admin decides once who teaches what: "Anil Verma takes Maths in 5th A, 6th A and 7th B, 6 periods a week each". Everything else follows from that:

- the timetable fills in the teacher when a subject is picked;
- the class timetable shows what is still to place;
- the system can suggest a whole week;
- the teacher's dashboard shows their next class and what they teach.

Status: **phases 1–4 built** (see the end).

## What already existed

- **The `subject_teachers` table:** one teacher per class, section and subject. It was edited class by class under Academics › Syllabus › Subject teachers.
  - Syllabus progress, marks entry and homework already use it.
  - The timetable's cell editor already fills in that teacher when a subject is picked.
- **"Today's periods"** on a teacher's dashboard (My day), and the teacher's own week (Time Table › My timetable).

What was missing: a teacher-wise view, how many periods a week each subject needs, a "next class" for the teacher, and a suggestion.

## Phase 1: Subject allocation (one screen for who teaches what)

- **Data:** `subject_teachers.periods_per_week` (whole number, optional). Reversible migration; nothing else changes.
- **New tab:** Academics › Time Table › **Subject allocation**. It replaces the Syllabus › Subject teachers tab, which now links to it. Two views:
  - **By teacher:** every teacher with their load, e.g. "Anil Verma: 4 sections · 24 periods a week".
    - Open a teacher to see a table of Class · Section · Subject · Periods a week, where each row can be changed or removed.
    - **Assign classes**: pick a subject, tick the sections (5th A, 6th A, 7th B…), set the periods a week, then save. If a section already had another teacher for that subject, the dialog says who is being replaced.
  - **By class:** pick a class and section to get Subject · Teacher · Periods a week. Underneath: "34 of 36 periods a week planned".
- **A new teacher's first day:** the admin opens By teacher, clicks Assign classes, and is done. The teacher sees it on their dashboard and My timetable (phase 3).

## Phase 2: Timetable uses the allocation

- **Class timetable**, "Periods per week" panel: each subject shows placed / needed with its teacher, e.g. "Maths 4 / 6 · Anil Verma".
  - Short subjects are amber; complete ones are green.
- **Cell editor:** the subject's allocated teacher is pre-selected and labelled "(allocated)". Changing it stays possible, e.g. for a combined or games period.

## Phase 3: Teacher portal

- **My day** (dashboard): a "Next class" line, e.g. "Next: Period 3 at 10:20 · 6th A · Mathematics · Room Science Lab". It changes as the day goes on, and becomes "No more classes today" after the last one.
- **My timetable** (and a teacher opened in the Teachers tab): a "Classes and subjects" table of Class · Subject · Periods a week (allocated) · In the timetable.

## Phase 4: Suggest a week

- **The Suggest button** on the class timetable fills the section's **empty** cells from the allocation:
  - Each subject is placed up to its periods a week.
  - It is spread over the days: no subject twice in a day until every day has it once.
  - The same subject is never put in two periods in a row.
  - The allocated teacher is never put where they already teach another section at that day and period.
- **Nothing is saved:** the suggestion appears as unsaved changes. The admin can look it over, change any cell, then save, or undo.
- A summary says what could not be placed and why, e.g. "Maths × 2: Anil Verma is busy in every free period left".
- **Whole school:** work section by section. Each saved section makes its teachers busy for the next one, so clashes never happen.

## Not in this plan (later, if wanted)

- Teacher preferences ("no first period", "max 6 periods a day").
- Lab or double periods.
- Room allocation in the suggestion. Rooms stay manual.
- One-click "suggest for every section".

## Built (all four phases)

- **API:**
  - `GET/PUT /academics/allocation` (the whole school; save one teacher's assign / unassign).
  - `PUT /academics/subject-teachers` now also takes `periodsPerWeek`.
  - `GET /timetable/class/suggest?classId&section[&timing]` (read only).
  - `GET /timetable/teacher` returns `teaches`, and the class grid's subjects return `needed`.
- **Data:** migration `1797470000000-AllocationPeriods` adds `subject_teachers.periods_per_week` (1–30 or empty).
- **Rule:** `suggestWeek` in `timetable.rules.ts`, with unit tests.
