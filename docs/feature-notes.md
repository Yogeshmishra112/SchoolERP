# Ekalsutra School ERP — feature notes

Notes taken on 15 Dec 2026 by walking the live app at `https://school.ekalsutra.com`.

Workspace opened: **K.D. Children's Academy**, Behrabhari Akhandnagar, Kadipur, Sultanpur, Uttar Pradesh 228171. Signed-in role: **Admin**. Academic session in the header: **2026-2027**.

These notes describe screens, fields, and workflows. They do not copy student records, staff records, fee amounts, or login details. Nothing was saved, sent, deleted, or paid.

---

## 1. How you enter

1. **Sign in** (`/login`). Title: “Sign in · Ekalsutra ERP”.
   - Email or mobile
   - Password, with show/hide
   - Forgot password
   - “Keep me signed in on this device”
   - Sign in
   - “New to Ekalsutra? Create an account”
2. **Choose an institute** (`/schools`). Title: “Select institute”.
   - One card per school the user can open (name, address, role, session)
   - Apply to another institute
   - Join with an invitation code
   - Link out to the **Old ERP** (`https://old-school.ekalsutra.com/login`)
3. Opening the school lands on **Dashboard**.

A **payment reminder** can cover the screen on entry.

- Title: Payment Reminder. “Your service charge is past its due date.”
- Names the admin, states the due date (this account: 01 Dec 2026), and lists benefits of paying (uninterrupted access, priority support, updates, backup).
- Support shown on the dialog: `support@ekalsutra.com`, `08069328986`.
- Actions: **Remind me later** (dismiss and keep working) and **Make payment** (not used).
- After dismiss, a red banner stays under the header: service charge was due, with **See more**.

---

## 2. The shell (on every page)

### Left sidebar

School button at the top (name, address, current session). Collapse control. Profile at the bottom (initials, name, Admin).

| Group | Item | Screens inside |
|---|---|---|
| Overview | Dashboard | `/dashboard` |
| Overview | Tickets | `/tickets` |
| Admissions & Students | Admission Process | Visuals, Enquiry, Counselor, Form Fee Structure, Previous School |
| Admissions & Students | Student Management | Students, Student Report, Bulk Edit, Id Card, Promotion & Migration, Transfer Certificate, Misc. Certificate |
| Operations | Transportation | Transport Detail, Route Detail, Fee Structure, Transport Student |
| Finance | Fee Management | Visuals, Fee Structure, Collect Fee, Due List, Due Slip, Fee Report, Fee Invoice/Receipt, Discount |
| Finance | Ledger / Accounts | Collections, Expenses, Ledger Report |
| Academics | Academics | Time Table, Homework, Syllabus, Academic Calendar |
| Academics | Exam Control | Tests & Exams, Admit Card, Report Card |
| Academics | Exam V2 | Exams, Report Card |
| Academics | Design Studio | Templates |
| Administration | Reception | Complaints, Staff Attendance, Visitor Control |
| Administration | Human Resources | Joining Approval, Staff Management, Staff Leave, Payroll |
| Administration | Communication | What's New, Notice Board, Text SMS, WhatsApp Message |
| Administration | School Management | Session Setting, Bills & Usage, Classes, Departments |
| Administration | Access Control | Permission |
| Administration | Bio-Metric | Device Detail, Punch Log, User Detail |
| Tools | Website Builder | Theme Setting, School Information, Home Page, Gallery And Links, About Us, Academics, Achievements Hub |
| Tools | Payment Gateway | Orders, Configuration |

The support-ticket form also names **Firm Management**, **Library**, and **Task Management**. Those three are not in this school’s sidebar.

### Top bar

Buttons, by their accessible names:

- **Search students, staff and pages** (`Ctrl+K`). The dialog title is Search. Copy: “Search students, staff, and pages across the workspace.” Tabs inside it: **Students**, **Staff**, **Pages**. Scope: **Active session** or **All sessions**. The field that opened was **Student Name** (“Type to search students by student name”). The page’s own search box uses a shorter placeholder that changes with the screen (name / SR no / mobile, or admission no / PEN / AADHAR, or staff name).
- **Academic session** — the 2026-2027 switcher.
- **Subscription expired** — the red chip. It is the subscription, separate from the academic session and from the service-charge banner.
- **Payment** — the rupee icon. Not opened, so the payment screen itself is not described here.
- **Tickets — raise or track a ticket**.
- **Support**.
- **Settings**.
- **Customize theme**, and **Toggle theme** (light/dark).
- **Open Old ERP in a new tab**.

### Footer

Social links, TnC, Refund Policy, Privacy Policy, **Need help? Raise a ticket**, **Live chat**. Live chat is a support widget (Eduhub). It was returning rate-limit errors during this walk; the buttons are still part of the product.

### Pattern on almost every list

Search box, **Filter**, **Export**, a view-density control, **Full view**, **Column options** (show/hide columns), row actions, and pagination (first / previous / page numbers / next / last, plus a page size such as 10).

---

## 3. Dashboard

Greeting with the user’s name, live clock, and date.

**Dashboard card settings** — “Toggle what you see, and drag to reorder. Saved on this device.” **Reset to default**. The cards in that dialog, in order:

Latest from Ekalsutra, Students, Staff, Pending Actions, Fee Collection, Day Book, Admission Stats, Fee Payment Status, Promotion Summary, Student Attendance, Staff Attendance, Calendar, Today's Events, Notice Board, Collection vs Expense.

Cards seen:

- **Students** — total, split of old vs new, percent new, **Add student**. This school showed 611 total (493 old, 118 new).
- **Staff** — **Add staff**.
- **Latest from Ekalsutra / Announcements** — product announcements, “1 new”, View all, View announcement. One live item was “Class-wise Due Slip Access for Staff”.
- **Pending Actions**.
- **Fee Collection** for the session — Active / All, **Show amounts** (figures stay masked until this is turned on), **Send fee reminder**, **Fee Insights**. Breakdown labels: Total General Fee, Total Discount, Total Fee After Discount, Total Paid, Total Balance, Total Dues till Month, Total Paid Fine, Paid, Balance, Dues.
- **Day Book** for today — toggle **Created On** vs **Collection On**, Collection / Expense / Balance, clear date, open calendar, **Open detailed day book**.
- **Admission Stats**, **Fee Payment Status**, **Promotion Summary**.
- **Student Attendance** for today — **Attendance Report**, **Send Bulk Message**, **Print Preview**.
- **Staff Attendance** for today.
- **Calendar** — month view, previous/next month, **Add Event**, today’s events.
- **Wishes**.
- **Notice Board** — **Add New**.
- **Collection vs Expense** for the session — Collection, Expense, Net.

---

## 4. Tickets (`/tickets`)

Support desk for this school, not a student module.

- Heading: My tickets. “Track your bugs, complaints, suggestions and requests — and chat with our team.”
- Tabs: **All**, **Complaints**, **Product feedback**. Status filter: All statuses.
- Empty state: “Nothing here yet”, plus **New ticket**.

**New ticket** form:

- Kind of request: Report a bug, Raise a complaint, Suggestion, New requirement, General feedback.
- Module (optional) — the full module list, including ones not on this school’s menu.
- Sub-module / screen (optional).
- Title.
- Severity: Low, Medium (“I can work around it”), High (“blocks part of my work”), Critical (“I can’t work at all”).
- What happened, steps to reproduce, what you expected.
- Up to 3 screenshots, 2 MB each. The app also attaches the current page, browser, and app version.
- Cancel / Submit. “Track my tickets” is on the same dialog.

---

## 5. Admission Process

### Visuals (`/admission-enquiry/visuals`)

Three lenses on the same enquiry day: **Counselor View**, **Principal View**, **Management View**.

Date picker. Search student / counselor. Columns: Sr.No, Student Name, Class, Counselor, Time, Action.

### Enquiry (`/admission-enquiry/enquiry`)

Tabs: **Enquiries**, **Form Fee**.

Enquiry table: Sr.No, Source & Date, Number, Student Info, Mobile / WhatsApp, Tags, Status, FollowUp Date, Followups, Counselor, Action. Search, Filter, **Add New**, Export.

**Add New** is a full admission-enquiry form. It shows the last enquiry serial, last form serial, and the form-serial prefix.

Sections:

1. **Enquiry Form Information** — Enquiry Date (required), Class Stream (required; this school’s classes are listed), Form Number, Enquiry Serial Number, Source (add new, or pick; none existed yet), Next Follow Up Date.
2. **Student Information** — photo (PNG/JPG, 0.5 MB), First / Middle / Last name (first required), Gender (Male, Female, Other), Community (Hindu, Islam, Christian, Sikh, Buddh, Jain, others), Category (General, OBC, SC, ST, EWS, Other), Primary Mobile, WhatsApp, Email, Living Type (Hosteler, Day Scholar), Aadhar Number.
3. **Siblings** — “Has sibling(s) in this school?”
4. **Parents** — Mother, Father, and Guardian. Each has first / middle / last name, mobile, occupation, annual income. Guardian also has relation.
5. **Address** — Current Address, State (Indian states and union territories), District (after state), PIN, Tehsil, Block.
6. **Previous school** — school (add new or pick), class stream (add new or pick), Probability (%).

Actions: Cancel, **Save & Add**.

### Counselor (`/admission-enquiry/counselor`)

Columns: Sr.No, Counselor Name, Expense, Class, Assigned. Filter, Export, search.

**Add New Counselor** offers two paths:

- **Link Existing Staff** — search a staff member and assign them an area.
- **Add New Counselor** — create a fresh staff record as a counselor.

### Form Fee Structure (`/admission-enquiry/form-fee-structure`)

What the school charges for the admission form itself, separate from tuition.

Columns: Sr.No, Class, Form Fee Amount, Commission, Action. Search by class.

**Add Form Fee Structure** — “Set the application form fee and commission for a class.” Class-Stream (required), Form Amount (required), Commission (required). Cancel / Submit.

### Previous School (`/admission-enquiry/previous-school`)

Master list of schools enquiries come from.

Columns: Sr.No, School Name, Enquiry Count, School Address, Class List, Action. Search.

**Add Previous School** — “School name and address as it should appear on the enquiry form.” School Name (required), Address (required), State (required, same state list as the enquiry), District (required, after the state), PIN Code. Cancel / Submit.

---

## 6. Student Management

### Students (`/student-management/students`)

The working register for the session.

Columns: #, Roll No, Identity, Student Name, Father Name, Gender, Category, Admission Date, Transport No, Transport Fee.

Actions: **Filter**, **Add New Student**, **Bulk Admission**, Export, search.

**Filter** — “Pick a search mode, fill its control, then hit Search.” **Filter Student By** opened on **Class**, then Class · Stream · Section (“All classes & sections”), with Reset and Search.

**Add New Student** does not start with a blank form. It asks for the child’s Aadhar first: **Check Aadhar** (reuse an existing record) or **Fill A Fresh Form**.

**Fill A Fresh Form** goes to `/student-management/students/create-student`. Heading: Create Student. “Fresh admission · session 2026-2027.” It shows the last admission count. **Back to Students**.

**Sibling Search — Quick Fill.** “Quick fill copies parent, guardian, address, community, category, caste, and transport fields. Student-specific fields like name, DOB, Aadhar, class, and admission info remain unchanged.”

**Personal Info**

- Student photo, PNG or JPG up to 0.5 MB
- Student Admission Type (required): New Student, Old Student
- Fee Relaxation Category (required): General, OBC, SC, ST, Staff Ward, EWS
- First Name (required), Middle Name, Last Name
- Aadhar Number
- Gender (required): Male, Female, Other
- Date of Birth (required)
- Email
- Mobile Number (required)
- Community (required): Hindu, Islam, Christian, Sikh, Buddh, Jain, others
- Category: General, OBC, SC, ST, Other
- Caste
- Blood Group: A+, A-, B+, B-, AB+, AB-, O+, O-
- Disability (if any)
- Identification Mark

**Parent Info** — father, mother, and guardian. Father and mother each have a photo (optional, 0.5 MB), first name (required), middle name, last name, email, mobile, occupation, Aadhar, date of birth, annual income. Guardian has the same fields plus Guardian Relation, and the first name is not marked required.

**Address Info**

- Current Address, Current State, Current District, Current PIN Code (address, state, and district required)
- “Permanent address is the same as current”
- Permanent Address, Permanent State, Permanent District, Permanent PIN Code (address, state, and district required)
- State uses the same list as the enquiry form. District waits for a state.

**Admission Info**

- Admission Date (required)
- Admission Type (required): Regular, Private
- Class - Stream (required), Section (required)
- Admission Number, Registration Number, SR Number, PEN Number (Center), Roll Number
- Fee Structure — “Approved structures for the chosen class & section — applied automatically on registration.” The list appears after class and section are chosen.

**House Info** — House Name, House Color (Green, Red, Blue, Yellow, Orange, Pink, Black, White), Membership Role (Captain, Vice Captain, Member, Leader, Co-Leader).

**Transport Info** — Using Transport? Yes or No.

**Previous School Info** — Institute Name, Board, Last Cleared Class, Passing Session, TC Number, School Address, District, State, PIN Code.

**Documents Collected** — “Tick everything received at admission time.” Aadhar Card, Transfer Certificate, Character Certificate, Last Year Marksheet, Income Certificate, Caste Certificate, Residential Certificate, Birth Certificate.

Actions: **Add**, **Preview & Register**. Nothing was submitted.

**Bulk Admission** is also offered from this list (spreadsheet path; see Bulk Edit).

### Student profile (opened from a row)

Tabs: **Profile**, **Report Card**, **Fee**, **Attendance**, **Documents**, **Medical**, **Complaints**. A **Fee Ledger** action sits with them.

Profile blocks, each with an Unverified / verification state and Edit where it applies:

- Admission & Academic Info, including Type & Relaxation
- Personal Info
- Parent / Guardian Info
- Address Info
- Subjects
- Hostel Info (hostel is on the student, not a sidebar module)
- Transport Info
- Previous School Info
- Audit & Complete Details

### Student Report (`/student-management/student-report`)

Tabs: **Table View**, **Summary**, **Student Setting**, **Deleted Students**, **App Download**, **Profile Status**.

Table columns add Class Info, First Admission Date, Profile Verification, Status, Session List, Action, on top of the student columns.

Status chips seen: Not Verified, Not Suspended, Not Deleted, Active, Delete from session (named for 2026-2027), Profile Permanently, Suspended, Deleted, InActive.

### Bulk Edit (`/student-management/bulk-edit`)

Four jobs on one page:

- **Student Bulk Edit** — “Update student data in bulk using schema-specific templates.”
- **Bulk Admission** — “Create many fresh students from a single spreadsheet.”
- **House Information** — “Update house name, colour and membership role.”
- **Roll Number** — “Assign or update roll numbers for a class & section.”

### Id Card (`/student-management/id-card`)

Pick students and print. Columns: #, Reg. No, Identity, Student Name, Gender, Category, Admission Date, Select.

Actions: Filter, **Frames** (card design), **Print QR Stickers**, **Preview & Print**.

### Promotion & Migration (`/student-management/promotion-and-migration`)

Tabs: **One By One**, **Bulk Promotion**.

Columns: #, Identity, Student Name, Class, Gender, Father's Name, Mobile, Total Dues, Actions. Dues are visible here so a student is not moved while money is outstanding.

### Transfer Certificate (`/student-management/alumni`)

Menu label is Transfer Certificate. The address is `/student-management/alumni`.

Tabs: **Transfer Certificate**, **Offline TC** (a TC that was issued outside the system).

Columns: #, Reg No, Student Name, Gender, Category, Passout Session, TC Number, Status, Actions.

### Misc. Certificate (`/student-management/certificate`)

Tabs: **Certificate**, **Custom Certificate**. **Issue Certificate**.

Built-in certificates, each with a print layout in the school’s name:

- Character Certificate
- Bonafide Certificate
- School Leaving Certificate
- Birth Certificate
- Fee Certificate (wording includes a line that no fee dues are outstanding as of the issue date)
- Participation Certificate
- Excellence Certificate
- Teacher Experience Certificate

---

## 7. Transportation

### Transport Detail (`/transportation/transport-detail`)

Tabs: **Active Transport**, **In-Active Transport**, **Log Book**.

Columns: Sr.No, Vehicle, Type, Seats, Conductor, Driver, Monthly Fee, Expensed, Actions.

**Add Vehicle**. Per row: seat summary (“total · allotted · mapped”), **Add Expense**, Edit.

### Route Detail (`/transportation/route-detail`)

Columns: Sr.No, Route Name, Range, Stops, Assigned Vehicle, Status, Actions.

**Add Route**: Route Number, Route Code, Route Name. The dialog says ranges and stops are added after the route exists. Create Route.

### Fee Structure (`/transportation/fee-structure`)

This is the *transport* fee, not the tuition fee.

Tabs: **Fee Structure**, **Due List**.

Columns: Sr.No, Fee Code, Fee Amount, Distance Covered, Actions.

**Add Fee Structure**. **Fine Date & Fine** sets late rules for transport dues.

### Transport Student (`/transportation/transport-student`)

Who is on which vehicle.

Columns: Identity, Student, Class - Section, Using, Father, Address, Start Date, End Date, Vehicle, Route, Stop, Fee, Actions.

Filter, **Add Student**.

---

## 8. Fee Management

### Visuals (`/fee-management/visuals`)

Heading: Fee Visuals. A **Paid Fee** tab. A **Fee heads** area.

Two exception lists:

- Students short of structure — assigned months below the fee card, with a count and “View list”.
- Transport not on full months — count of students on transport, “View list”. Empty copy seen: “No transport students for this session.”

### Fee Structure (`/fee-management/fee-structure`)

Tabs across the top: **Fee Structure**, **Fee Type**, **Fee Relaxation Category**.

Inside Fee Structure, three layouts: **Summarized**, **Grouped**, **Individual**.

Columns: Sr.No, Class-Stream, Sections, Fee Type, Fee Relaxation, Fee Group, Fee Structure, Action.

**New Fee Structure Group** is a 3-step form. Session is fixed (2026-2027).

1. **Fee Structure** — Optional Fee (Yes/No), Class-Stream-Section (required), Fee Type (required; enabled after classes are picked), Fee Relaxation Category, General Fee Amount, Tax %, Final Fee Amount. A table then shows each relaxation category with General, Discount, Final Fee. **Add more**.
2. **Fine Dates**
3. **Fine Rule**

Previous / Next. Search classes on the list behind the dialog.

### Collect Fee (`/fee-management/collect-fee`)

Heading: Collect Fee. Search by student name. Scope: **Active session** or **All sessions**. Collection itself happens after a student is chosen. No receipt was created.

### Due List (`/fee-management/due-list`)

Tabs: **Due List**, **Class-wise Due List Summary**, **Due Follow-up**.

Filter, Export, Open Filter. The list stays empty until a filter is applied (“No dues loaded yet”).

### Due Slip (`/fee-management/due-slip`)

Filter, then **Print**. This is the slip staff can be allowed to see class-wise (the dashboard announcement).

### Fee Report (`/fee-management/fee-report`)

Tabs: **Fee Summary**, **Class Wise Fee Report**, and within that **By Class** / **By Fee Type**.

Filter, Export. “No report loaded yet” until a filter is run.

### Fee Invoice / Receipt (`/fee-management/fee-invoice`)

Tabs: **Fee Invoice**, **Requested Invoice**, then **Individual View**, **Summarized By Class**, **Summarized By Date**.

Columns: #, Invoice Number, Class, Student Name, Total Amount, Discount, Fine Amount, Net Paid, Payment Mode, Created By, Collection On, Status, Item, Actions.

### Discount (`/fee-management/discount`)

Tabs:

- **Authorized Staff** — who may give a discount. Columns: Staff Name, Authorized Discount, Max Avg / Student, Discount Given, Actions. A category-discount total is shown (Primary and Extra). **Add Staff**, Edit, Delete.
- **Limited Period Discount**
- **Applied Discount By Class**

---

## 9. Ledger / Accounts

Day-to-day money that is not only student fee invoices.

### Collections (`/ledger-account/collections`)

Columns: Sr.No, Collection Head, Sub Head, Person Name, Collection Date, Amount, Invoice Number, Created By, Created On, Action. Filter, **Add New**, Export.

### Expenses (`/ledger-account/expenses`)

Columns: Sr.No, Expense Head, Recipient, Expense Date, Amount, Purpose, Payment Mode, Expense No., Status, Payment Verified?, Action.

**Add New** is two paths:

- **Completed Expense** — already paid.
- **Request Expense** — raise for approval.

Fields: Expense Head, Sub Head (add new; needs a head first), Vehicle Expense?, Recipient Person (Staff or Firm, search by name), Via / Through Person (staff search), Purpose, Expense Date, Expended Amount, attachment (image or PDF, 0.5 MB), Payment mode and amount. Modes: Cash, UPI, NEFT, Cheque, Card. Cash needs no extra detail. Cancel / Submit.

### Ledger Report (`/ledger-account/ledger-report`)

Totals: **Total Collection**, **Total Expenses**.

Tabs: **Collection vs Expense**, **Internal Transfer**.

Filter, and a switch between **Cards** and **Charts**. Collection heads and expense heads are managed here (**Add collection head**, **Add expense head**, and a delete on each head). Heads seen included names such as Tie/Belt, stationery, and book collection. Those are this school’s head names, not fixed system names.

---

## 10. Academics

### Time Table (`/academics/timetable`)

Tabs: **Available Timetable**, **Create New Timetable**.

Columns: Sr.No, Class, Stream-Sec, Valid For, Created On, Created By, Status, Approved On, Remark, Live, Actions. Row actions include Edit and Copy. A timetable can be drafted and then approved, and marked live.

### Homework (`/academics/homework`)

Tabs: **Summarized**, **Individual View**, **View Status**. Date filter.

Summarized columns: Sr.No, Class Name, Sections, Total Subjects, Created, Not Created. **Create Homework**, Export.

**Add Homework**: “Assign homework to a class-section-subject, for all students or a chosen few.”

Fields: Class-Stream, Section, Subject, To Be Checked On, Assignment Title, Description, attachments (image ≤ 0.5 MB, PDF ≤ 2 MB). Cancel / Submit.

### Syllabus (`/academics/syllabus`)

Columns: Sr.No, Class, Units, Chapters, Topics, Periods, Duration (hrs), Status, Actions. **Create Syllabus**, and View class syllabus.

### Academic Calendar (`/academics/academic-calendar`)

Tabs: **Weekly Off**, **Events / Activity**.

Weekly off columns: Sr.No, Day, Occurrence, Type, Valid For, Class List, Actions. **Add Weekly Off**, Delete.

---

## 11. Exam Control (older exam module)

### Tests & Exams (`/exam-control/test-exams`)

Tabs: **Exam / Test**, **Exam Form**.

Columns: Sr.No, Session, Created On, Test Name, Created By, Status, Approved On, Actions. Filter, **Create Exam**, select-all.

**Create exam / test**:

- Exam name: Half Yearly, Annual Exam, Unit Test, Class Test, Other.
- Last date for exam form.
- Class & section.
- Subjects & marks — loaded after class and section are chosen.
- Grading system: Standard CBSE Board, Standard UP Board, or Custom.

### Admit Card (`/exam-control/admit-card`)

Tabs: **Admit - Attendance**, **Desk Slip**.

Columns: Sr.No, Class-Stream-Sec, Term, Exam, Created By, Created On, Status, Actions. **Add New**, Edit, Print, Delete.

### Report Card (`/exam-control/report-card`)

Tabs: **Report Cards**, **Marks By Subject**, **Customize Report Card**.

Report scope: **Exam-wise**, **Term-wise**, **Combined**, plus **Cross List** and **Limitations**.

Filters: Class-Stream, Section, Select Exam.

Columns: #, Reg.no, Roll, Student Name, Gender, Total MM (maximum marks), Total OM (obtained marks), Class Rank, Status, Actions.

---

## 12. Exam V2

A second exam stack, kept beside Exam Control.

### Exams (`/exam-v2/exams`)

Tabs: **Exams**, **Grading**.

Columns: Exam, Class, Subj., Status. Filter, **Create Exam**, Export, **Guide**, row select, more actions.

### Report Card (`/exam-v2/report-builder`)

Tabs: **Templates**, **Print**, **Grade bands**, **Passing**.

Template columns: Template, Class, Sections, Status, Actions. **Import**, **New Template**, more actions.

---

## 13. Design Studio (`/design-studio/templates`)

Print-layout designer. Heading: Design Studio.

**Import**, **New Design**, search. Category filters:

All, ID Card, School Header Card, Student Information Card, Invoices, Transfer Certificate, Certificate, Admit Card, Due List Receipt, Gate Pass, Desk Slip, Transport Card, Joining Letter, Termination Letter, Custom.

Columns: Name, Category, Size, Updated, Created. Existing designs seen included a School Header and a Student Info Card.

---

## 14. Reception

### Complaints (`/reception/complaints`)

Columns: Sr No, Complaint No., Student Name, Complain By, Complain For, Priority, Status, Created On, Due Date, Assigned To, Actions.

Filter, **Add Complaint**. (This is a school complaint about a student, not the Ekalsutra support ticket.)

### Staff Attendance (`/reception/staff-attendance`)

Tabs: **View Attendance**, **Create Attendance**.

View can be **By Date**, **By Month**, or **By Session**.

Columns: Sr.No, Emp. ID, Primary Role, Department, Name, In Time, Out Time, Total Hours, Status, Recorded Via, Remarks.

### Visitor Control (`/reception/visitor-control`)

Columns: Sr.No, Date, Visitor Name, Contact No, Meet To, In Time, Out Time / Status, Gate Pass, Actions.

**Add New Visitor**: photo (0.5 MB), Visitor Name, Mobile Number, From (City), Number of People, Meet To (Student or Staff). If student: Class, Section, Student. Note, Meeting Purpose. Cancel / Add Visitor.

---

## 15. Human Resources

### Joining Approval (`/hr/joining-approval`)

Tabs: **Joining Approval**, **Profile Approval**.

Columns: Sr.No, Enquiry Person, Requested For, Requested On, Status, Actions. **View request**.

### Staff Management (`/hr/staff-management`)

Tabs: **Active Staff**, **De-Active Staff**, **ID Card**.

Columns: Sr.No, Primary Role, Employee Code, Name, Designation, Department, Contact, Gender, Payment Mode, Actions.

**Add New** opens `/hr/staff/new`. Filter, Export, **View profile**, **Remove staff**. A staff profile URL looks like `/hr/staff/{id}`.

**Add New Staff** — “New joining · session 2026-2027.” **Back to Staff**.

**Personal Info** — profile photo (PNG or JPG, 0.5 MB), First Name (required), Middle Name, Last Name, Gender (required: Male, Female, Other), Marital Status (Married, Unmarried, Single, Divorced, Widowed), Date of Birth, Email (required), Mobile Number (required), Alternate Number, PAN Number.

**Parent Info** — Father First / Middle / Last Name (first required), Mother First / Middle / Last Name (first required).

**Current Address** — Address (required), State (required), District (required, after the state), Pin Code (required). “Permanent address is the same as the current address,” then the same four fields again.

**Employment Info**

- Primary Role (required): Principal, Other-Staff, Teacher, Receptionist, Accountant, HR
- Designation (required): Other, Accountant, Admin, Driver, Junior Teacher, Primary Teacher, Principal, Secondary Teacher
- Joining Date (required)
- Employment Type (required): Full Time, Part Time
- Department (required): Academic, Accounts, Administration, Service

**Bank Info** — “Optional — needed only for payroll.” Account Number, Bank Name, Branch Name, IFSC Code, Account Holder Name.

**Leave Info** — “Opening leave balance for this session.” Privilege Leave, Sick Leave, Casual Leave.

Actions: Cancel, **Add Staff**. Nothing was submitted.

### Staff Leave (`/hr/staff-leave`)

Columns: Sr.No, Applicant Name, Leave Type, Leave Period, Days, Apply Date, Status, Attachment, Actions. Filter, Export. No “add” button on the list; leave arrives as applications.

### Payroll (`/hr/payroll`)

Tabs: **Payroll**, **Advance Salary**, **Salary Heads**, **Security Money**, **Salary Transactions**.

Payroll columns: Sr.No, Employee Name, Employee ID, Session, Month-Year, Department, Designation, Total Earning, Total Deduction, Net Pay, Paid, Status, Actions.

Summary chips above the grid: Total Amount, Requested, Approved, Paid, Not Created, Rejected. **Print For Bulk**, Export, **Create**, “Select all requested”, and a control for earning and deduction columns. A row whose status is **Not Created** has its own **Create**. The create screen did not open on this pass. Real pays were not opened.

---

## 16. Communication

### What's New (`/communication/whats-new`)

Product and school announcements inbox. Search, filter by type (**All types**), **Unread first**, **Show dismissed**.

### Notice Board (`/communication/notice-board`)

Columns: #, Created On, Publish Date, Category, Title, Notice For, Views (count and percent of the audience), Comments, Expires, Actions. Comments can be turned off per notice.

**Send Notice**:

- Notice For: **Whole School**, **Group**, or **Class**.
- Expires On.
- Category: Results, Holiday, ExamFee, Exams, Timetable, Occasion, Admissions, Other.
- Subject, Message.
- Allow comments (families and school can comment, ask a query, or mark as noted; can be switched off later).
- Attachment, image up to 0.5 MB.
- **Save As Draft** or **Submit**.

### Text SMS (`/communication/text-sms`)

Tabs: **Text SMS**, **Delivery Report**, **Text SMS Control**.

Compose: audience **Whole School** or **Class**, **Select Sender ID**, **Add Plan**, **Template Status**, **Select**, **Send SMS**.

### WhatsApp Message (`/communication/whatsapp`)

Tabs: **WhatsApp Templates**, **Delivery Reports**.

Template columns: #, Name, Template, Type, Category, Status, Created At, Actions.

---

## 17. School Management

### Session Setting (`/school-management/session-settings`)

Columns: Sr.No, Session, Start Date, End Date, Summer Time, Winter Time, Student Limit, Activate, Actions. **Activate**, **Edit**. One session is the active one. Summer time and winter time are separate clocks for the session (used by timetable / attendance windows).

### Bills & Usage (`/school-management/bills-usage`)

Session picker. This account showed **2026-2027 (Limit: 600)** and a **New Session** action. The dashboard student total (611) is above that limit. **View** opens the usage/bill detail.

### Classes (`/school-management/classes`)

**Add Class**: pick a standard class from Nursery, LKG, UKG, 1st–12th, or **Other**, then a stream (or Other).

This school currently has:

| Class | Sections |
|---|---|
| Nursery, LKG, UKG, 1st, 2nd, 3rd | A and B, stream ALL |
| 4th through 10th | A only, stream ALL |
| 11th | A, stream shown as “_” |

Selecting a class shows its sections as tabs. Per section: change class teacher, rename, delete section, **Add Section**.

Subject table: Subject, Type, Subject Teacher, Supportive Teachers, Actions. **Add Subject**.

### Departments (`/school-management/departments`)

Columns: Sr.No, Department, Head of Department, Actions. **Add Department**, **Assign HOD**, Edit, Delete.

---

## 18. Access Control (`/access-control/permission`)

Tabs: **Staff Permission**, **Role Permission Map**, **School Permission**.

Two directions: **Permission by Staff** and **Staffs by Permission**. Search staff by name.

---

## 19. Bio-Metric

### Device Detail (`/bio-metric/device-detail`)

Columns: Sr.No, Device ID, Brand Name, Location, Nick Name, Created On, Created By, Action.

**Add New Device**: Device Id, Brand (Essl or Camsunit), Device Location, Device Nick Name, Device Activation Code.

### Punch Log (`/bio-metric/punch-log`)

**By Date** or **By Month**. User type: **Staff** or **Student**. Date picker.

Columns: Sr.No, Bio-metric ID, Name, Department Name, Designation, First In Time, Last Punch, Total Hours, Actions. **View log**.

### User Detail (`/bio-metric/user-detail`)

Same Staff / Student switch. Columns: Sr.No, Employee ID, Name, Department, Designation.

---

## 20. Website Builder

Public-site content for the school, edited inside the ERP.

### Theme Setting

**Save theme settings.** Color: Default, Blue, Green, Purple, Orange. Mode: Light, Dark. Size: Small, Medium, Large. Corner radius: None through Extra Large.

### School Information

Tabs: **School Documents**, **School Infrastructure**, **Staff Details**.

Documents: Cover, Document Name, Description, Show on website, Actions. **Add document**.

### Home Page

Tabs: **Popup**, **Sliders**, **Thought Of Day**, **Reviews**.

Popup columns: Image, Status, Show From, Show Until, Description, Actions. **Add popup**.

### Gallery And Links

Tabs: **Photos**, **Youtube Videos**, **Social Media**.

Photos: **New**, **Add photo**, **New folder**. Empty copy: “No folders yet — create one to start uploading photos.”

### About Us

Tabs: **About School**, **Our Leaders**, **Our Team**. **Add details**.

### Academics (public site, not the timetable module)

Tabs: **Labs**, **Library**, **Activities**.

Labs: Image, Lab Name, Description, Show on website. **Add lab**.

### Achievements Hub

Tabs: **School Toppers**, **Misc Achievements**.

Toppers: Photo, Student Name, Class, Percentage. **Add topper**.

---

## 21. Payment Gateway

Online fee collection. Three providers, on both pages: **Razorpay**, **HDFC Smart Gateway**, **Easebuzz**.

### Orders (`/payment-gateway/orders`)

Columns: Sr No, Identity, Student Name, Class Info, Order Id, Amount, Created On, Status, Actions. Filter, Export.

### Configuration (`/payment-gateway/configuration`)

**Start Configuration** for the selected provider. Configuration was not started.

---

## 22. How the modules connect

This is the path a student takes through the product.

1. **School setup** — session (dates, summer/winter time, student limit), classes and sections, subjects and teachers, departments, roles and permissions.
2. **Admission** — previous schools and counselors, form-fee by class, then an enquiry (student, parents, address, source, follow-up). Visuals show the day’s pipeline to counselor, principal, and management.
3. **Becomes a student** — Aadhar check first, or a fresh form, or a spreadsheet (bulk admission). Profile holds academic info, personal, parents, address, subjects, hostel, transport. Verification is tracked. Reports cover app download and profile status.
4. **Fees** — fee types and relaxation categories, then a fee structure per class (amount, tax, fine dates, fine rule, optional fee). Collect fee against a student. Dues, due slips, discounts (only authorized staff, with a cap), invoices/receipts, and reports.
5. **Transport** — vehicles and crew, routes and stops, a distance-based fee, then assign the student (vehicle, route, stop, start/end). Transport dues and fines are separate from tuition. Vehicle expenses can post from the vehicle row.
6. **Other money** — ledger collection heads and expense heads, collections, expenses (paid now, or requested for approval), collection-vs-expense and internal transfer. Dashboard day book is the daily view of the same money. Online payments land in Payment Gateway orders.
7. **Teaching** — weekly offs and events, timetable (approve, then live), syllabus (units down to periods), homework (by class, section, subject).
8. **Exams** — two systems. Exam Control: test, exam form, admit card, desk slip, marks, rank, report card (exam / term / combined). Exam V2: exams, grading, report templates, grade bands, passing rules. Design Studio supplies the print layouts both use.
9. **People at the gate and on payroll** — visitors and gate pass, student complaints, staff attendance (manual or biometric), joining and profile approval, leave, payroll (salary heads, advance, security money, transactions).
10. **Talking to families** — notice board (draft or send, with comments and view counts), SMS, WhatsApp templates, dashboard wishes and bulk message.
11. **Public site** — theme, documents, home page, gallery, about, labs/library/activities, toppers. That site is content only; it is not the ERP.

---

## 23. Field catalog for system design

Forms opened and closed. Required means the screen marked the field with an asterisk. Options are the ones rendered in the control.

### Enquiry (`Add New` on Enquiries)

See section 5 for the full section list. Extra facts for the data model: enquiry date, class-stream, and first name are required. Source and previous school can be created inline (“Add New”) from inside the form. Save action is **Save & Add**. The form shows the last enquiry serial, last form serial, and the form-serial prefix.

### Counselor

Two creation paths, not one flat form: link an existing staff member and assign an area, or create a new staff record as the counselor. List columns to store: name, expense, class, assigned.

### Admission form fee

One row per class-stream: form amount, commission. All three inputs required.

### Previous school master

Name, address, state, district, PIN. Enquiry count and class list are derived on the list, not typed on the create form.

### Student

Gate, then the create page. Field groups and options are in section 6. Design notes that are easy to miss:

- Two different “type” fields. **Student Admission Type** is New Student or Old Student. **Admission Type** is Regular or Private.
- **Fee Relaxation Category** (General, OBC, SC, ST, Staff Ward, EWS) is not the same list as **Category** (General, OBC, SC, ST, Other).
- Sibling quick-fill copies parent, guardian, address, community, category, caste, and transport. It does not copy name, date of birth, Aadhar, class, or admission info.
- Fee structure is not chosen freely. It is the approved structure for the class and section, applied on registration.
- Documents collected are checkboxes, not uploads, on this form.
- Register is a two-step ending: **Add**, then **Preview & Register**.

### Id card frames

**Frames** opens “Available ID Card Frames.” Two libraries: shared templates, and the school’s customized frames. **New Frame** and **Customize**. A frame preview shows name, class, and roll number. Separate actions on the student list: **Print QR Stickers**, **Preview & Print**.

### Vehicle

**Add Vehicle** — “Register a vehicle, its crew and documents.” Vehicle Number, Vehicle Type (Bus, Magic, Jeep, E-Rickshaw, Van, Tampo, Other), Nick Name, Seat Capacity, Extra Seats For Male, Extra Seats For Female, Driver (pick an existing staff member), Conductor (same), More Detail (documents), Remark. Cancel / Add Vehicle. The list also stores monthly fee, amount expensed, and a seat summary (total, allotted, mapped). **Add Expense** is on the row.

### Route

Route Number, Route Code, Route Name. Ranges and stops are added after the route exists.

### Transport fee

**Add Fee Structure** — “A flat monthly transport fee. Link it to ranges/stops afterwards.” Fee Amount, Remarks. The list also has Fee Code and Distance Covered.

**Fine Dates & Fine** — monthly fine dates and the late-payment rule for the session. Due date is automatically the 1st of each selected month. The month-picker body did not render as text, so the individual month controls are not listed.

### Transport assignment

**Add Transport Mapping** — “Assign a student to transport — by stop, fee structure, or route range.” Student search. Fee By: By Stops, By Fee Structure, By Range. Using Transport (Yes). Search Stop, Remarks, Start Date, End Date. The dialog then states the months that will be charged. Cancel / Save Mapping.

### Tuition fee structure

**New Fee Structure Group** is a wizard. The step headers are 1. Fee Structure, 2. Fine Dates, 3. Fine Rule. Step 1 fields:

- Optional Fee: Yes or No
- Class-Stream-Section (required)
- Fee Type (required, enabled only after classes are picked)
- Fee Relaxation Category
- General Fee Amount (required)
- Tax % (if applicable)
- Final Fee Amount
- A repeating row per relaxation category: General, Discount, Final Fee, plus **Add more**

Next stays on step 1 until the required fields are filled, so the fine-date and fine-rule inputs were not visible without creating a structure. The class list behind the wizard is a count grid: sections, fee types, relaxation categories, fee groups, and fee structures per class-stream. Layout switches: Summarized, Grouped, Individual. Sibling screens on the same page: Fee Type, Fee Relaxation Category.

### Collect fee

Search only, until a student is chosen. Copy: “Search a student to open their dues and take payment.” Scope: Active session or All sessions. Field: Student Name.

### Dues

Due List, Class-wise Due List Summary, and Due Follow-up share one empty state: “No dues loaded yet. Open Filter, pick a class or student, then Apply.” The summary shows Total students once a filter is applied.

### Discount authority

**Add Authorized Staff** — search a staff member. Two discount pots, Primary (Recurring) and Extra. Each pot has: Authorized amount (existing value and a new amount), Max Average (existing value and a new amount), and a Required flag. Cancel / Add Staff.

### Collection (ledger)

**Add New Collection**, step 1 of 2, “collection detail & items.” Collection Head (this school’s heads included Tie/Belt, stationery, and book collection — those are data, not fixed enums), Sub Head (add new, after a head is chosen), Collection Date, Paying Person (Student, Staff, or Firm, then a search), Description. Line items: UOM, Qty, Rate, Discount, Amount, **Add item**, running Total. Cancel / Next. Step 2 was not opened.

### Expense (ledger)

Two modes: **Completed Expense** (already paid) and **Request Expense** (raise for approval). Expense Head, Sub Head (add new), Vehicle Expense?, Recipient Person (Staff or Firm), Via / Through Person (staff search), Purpose, Expense Date, Expended Amount, attachment (image or PDF, 0.5 MB), Payment mode (Cash, UPI, NEFT, Cheque, Card) and amount. Cash has no extra detail.

### Homework

Class-Stream, Section, Subject, To Be Checked On, Assignment Title, Description, attachments (image ≤ 0.5 MB, PDF ≤ 2 MB). Assigned to all students of that class-section-subject, or to a chosen few.

### Syllabus

Class-Stream, Section, Subject Name, then units: Unit Number, Unit Name, **Add Unit**, **Add Chapter**. The list rolls units up to chapters, topics, periods, and duration in hours.

### Weekly off

Day (Sunday through Saturday), Off Type (Full Day, Half Day), Occurrence (First, Second, Third, Fourth, all), Valid For (Student, Staff, Whole School).

### Timetable

List columns: Class, Stream-Sec, Valid For, Created On, Created By, Status, Approved On, Remark, Live. Rows can be APPROVED and live. Valid For is a named window (this school uses a label such as Spring). **Create New Timetable** is a tab on the same page; the blank timetable editor did not open as a dialog.

### Exam (Exam Control)

**Create exam / test** — exam name (Half Yearly, Annual Exam, Unit Test, Class Test, Other), last date for exam form, class and section, subjects and marks loaded from that class, grading system (Standard CBSE Board, Standard UP Board, Custom).

**Create admit card** — copy an existing datesheet, or build a new one. Copy-from: Class-Stream, Section, Admit card. Copy-to: Class-Stream, Section, Exam name.

### Exam V2

**Create Exam** — copy an existing exam, or start blank. Copy subjects from a class and section. New exam name. “Only subjects (and grading settings) are copied.” Create for class, then sections.

**New report template** — create blank for a class, or copy a template’s design to another class with a new name. Copy from class and section, new template name, create for class and sections. The design is reused as JSON; class and name change.

### Design Studio

**New design** — “Choose a category for the right data fields, then set the frame size.” Template name, Category, Subcategory, Frame size (Preset or Custom). The ID Card category offered subcategory Student and a portrait preset of 208×325 px. **Open editor**. Other categories on the list: School Header Card, Student Information Card, Invoices, Transfer Certificate, Certificate, Admit Card, Due List Receipt, Gate Pass, Desk Slip, Transport Card, Joining Letter, Termination Letter, Custom.

### Complaint

**Add Complaint** — “Raise a complaint on behalf of a student.” Select Student. Complain For: Teacher, Fee, Student, Transport, Sport, Hostel, Reception, Office, Other. Priority: High, Medium, Low. Short Description, Full Description, attachment (image or PDF, 0.5 MB). Cancel / Create Complaint.

### Visitor

Photo (0.5 MB), Visitor Name (required), Mobile Number (required), From / City (required), Number of People (required), Meet To (Student or Staff, required). For a student: Class, Section, Student. Note (required), Meeting Purpose (required).

### Notice

Notice For: Whole School, Group, or Class. Expires On. Category: Results, Holiday, ExamFee, Exams, Timetable, Occasion, Admissions, Other. Subject, Message. Allow comments (can be turned off later). Attachment, image up to 0.5 MB. **Save As Draft** or **Submit**.

### SMS

Audience: Whole School or Class. The screen shows the prepaid SMS balance. Sender ID, then that sender’s templates, then Compose Message, then Send SMS. **Template Status**.

**Add Plan** buys credits into that wallet. Packs at 5,000 / 10,000 / 15,000 / 20,000 / 30,000 / 50,000 SMS, each showing rate, subtotal, 18% tax, and total, plus a custom quantity (minimum 5,000). Volume rates shown on the dialog: ₹0.25 (1–5,000), ₹0.24 (5,001–10,000), ₹0.23 (10,001–20,000), ₹0.22 (20,001–30,000), ₹0.21 (30,001–50,000), ₹0.20 (50,001–100,000). Nothing was purchased.

### Session edit

Session Name, Start Date, End Date, Summer Time From/To, Winter Time From/To, Active school timing (Summer or Winter). Cancel / Update.

### Class

Add Class: standard class Nursery, LKG, UKG, 1st–12th, or Other, plus a stream (or Other). A section then has a class teacher, subjects, a subject type, a subject teacher, and supportive teachers.

### Department

Department Name only. Head of department is assigned later (**Assign HOD**), not on the create form.

### Biometric device

Device Id, Brand (Essl or Camsunit), Device Location, Device Nick Name, Device Activation Code.

### Website content

- **Document** — cover image (PNG/JPG, 1 MB, 3:4), PDF (required, 2 MB), Document name (required), Description (60 words), Show on website.
- **Popup** — Show from (required), Show until (required), image (16:9, 1 MB), Description (required, 500 characters).
- **Lab** — image (4:3, 1 MB), Lab Name (required), Description (required, 60 words), Show on website. Hidden cards stay saved and are not rendered publicly.
- **Topper** — photo (required, 1:1, 1 MB), Student name (required), Class (required), Percentage (required, numbers only; the card adds the % sign), Note.

### Support ticket

Kind: Report a bug, Raise a complaint, Suggestion, New requirement, General feedback. Optional module and sub-screen. Title. Severity: Low, Medium, High, Critical. What happened, steps to reproduce, expected result. Up to 3 screenshots, 2 MB each. The app also attaches the current page, browser, and app version.

### Dashboard cards

The settings dialog is the source of truth for which widgets exist. Order and on/off are saved on the device, not as a school-wide layout. Fee figures stay masked until **Show amounts**. Day Book can be read by **Created On** or **Collection On**.

---

## 24. Not done on purpose

- Make payment, buy SMS credits, and any payment-gateway configuration.
- Save, submit, delete, send a notice, send SMS, send WhatsApp, or print a real certificate.
- Copy names, phone numbers, Aadhaar, marks, or fee figures into these notes.
- Step 2 and step 3 of the tuition fee wizard, and step 2 of a ledger collection. Both stay on step 1 until required fields are filled, and filling them would have created data.
- The inner staff-link form for a counselor, the blank timetable editor, and the payroll create screen. The buttons are there; those screens did not open.
