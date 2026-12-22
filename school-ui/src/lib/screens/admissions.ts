import {
  Award,
  FileBadge,
  FileSpreadsheet,
  FileUp,
  Hash,
  Home,
  IdCard,
  Plus,
  Printer,
  QrCode,
  ScanSearch,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  CLASS_STREAM_OPTIONS,
  INDIAN_STATES,
  STUDENTS,
  TEACHERS,
  UP_DISTRICTS,
  daysAgo,
} from '@/lib/mock/data'
import { createRng, pad } from '@/lib/mock/random'
import { actions, activeStudents, classFilters, editDelete, numbered, srNo, studentFilters, studentRow, viewEdit, viewEditDelete, withPrint } from './helpers'
import type { FormSpec, ScreenRegistry } from './types'
import { classSummarySource, deletedStudentsSource, enquiriesSource, profileStatusSource, studentReportSource, studentsSource } from './sources'
import { api } from '@/lib/api/client'

const rng = createRng(501)
const SOURCES = ['Walk-in', 'Newspaper', 'Hoarding', 'Reference', 'Social media', 'Website']
const ENQ_STATUS = ['Open', 'Follow-up', 'Interested', 'Converted', 'Not interested']
const ENQ_TAGS = ['Hot', 'Warm', 'Cold', 'Sibling', 'Transport']
const counselors = TEACHERS.slice(0, 4)

const enquiries = Array.from({ length: 48 }, (_, i) => {
  const s = STUDENTS[(i * 7) % STUDENTS.length]!
  const date = daysAgo(rng.int(0, 60))
  return {
    id: `enq-${i}`,
    source: { title: rng.pick(SOURCES), sub: date },
    number: `ENQ-${pad(i + 1, 4)}`,
    student: { title: `${s.firstName} ${rng.pick(['Kumar', 'Kumari', s.lastName])}`, sub: `${rng.pick(CLASS_STREAM_OPTIONS)} · ${rng.pick(['Male', 'Female'])}` },
    mobile: { title: s.mobile, sub: `WA ${s.mobile}` },
    tags: [rng.pick(ENQ_TAGS)],
    status: rng.pick(ENQ_STATUS),
    followUp: daysAgo(-rng.int(0, 14)),
    followups: rng.int(0, 5),
    counselor: rng.pick(counselors).name,
    time: `${rng.int(9, 15)}:${pad(rng.pick([0, 15, 30, 45]), 2)}`,
    className: rng.pick(CLASS_STREAM_OPTIONS),
  }
})

const previousSchools = ['Little Flowers Academy', 'Bal Vidya Mandir', 'Govt. Primary School, Rampur', 'St. Mary Kids School', 'Saraswati Shishu Mandir', 'Model Public School']

const PREVIOUS_SCHOOL_FORM: FormSpec = {
  title: 'Add Previous School',
  description: 'School name and address as it should appear on the enquiry form.',
  sections: [
    {
      fields: [
        { name: 'name', label: 'School Name', type: 'text', required: true, span: 2 },
        { name: 'address', label: 'Address', type: 'text', required: true, span: 2 },
        { name: 'state', label: 'State', type: 'select', options: INDIAN_STATES, required: true },
        { name: 'district', label: 'District', type: 'select', options: UP_DISTRICTS, required: true },
        { name: 'pin', label: 'PIN Code', type: 'text' },
      ],
    },
  ],
}

const FORM_FEE_FORM: FormSpec = {
  title: 'Add Form Fee Structure',
  description: 'Set the application form fee and commission for a class.',
  sections: [
    {
      fields: [
        { name: 'classStream', label: 'Class-Stream', type: 'select', options: CLASS_STREAM_OPTIONS, required: true, span: 2 },
        { name: 'amount', label: 'Form Amount', type: 'number', required: true },
        { name: 'commission', label: 'Commission', type: 'number', required: true },
      ],
    },
  ],
}

const visualsColumns = [
  srNo,
  { key: 'studentName', header: 'Student Name', kind: 'strong' as const },
  { key: 'className', header: 'Class' },
  { key: 'counselor', header: 'Counselor' },
  { key: 'time', header: 'Time' },
  actions(viewEdit, 'Action'),
]
const visualsRows = () => numbered(enquiries.slice(0, 14).map((e) => ({ ...e, studentName: e.student.title })))

export const admissionScreens: ScreenRegistry = {
  '/admission-enquiry/visuals': {
    title: 'Admission Visuals',
    module: 'Admission Process',
    description: "The day's enquiry pipeline, seen three ways.",
    dateFilter: true,
    stats: () => [
      { label: 'Enquiries today', value: '14', tone: 'primary', icon: ScanSearch },
      { label: 'Follow-ups due', value: '9', tone: 'warning' },
      { label: 'Converted this month', value: '23', tone: 'success' },
      { label: 'Conversion rate', value: '31%', tone: 'info' },
    ],
    tabs: [
      { id: 'counselor', label: 'Counselor View', columns: visualsColumns, rows: visualsRows, searchPlaceholder: 'Search student / counselor' },
      { id: 'principal', label: 'Principal View', columns: visualsColumns, rows: visualsRows, searchPlaceholder: 'Search student / counselor' },
      { id: 'management', label: 'Management View', columns: visualsColumns, rows: visualsRows, searchPlaceholder: 'Search student / counselor' },
    ],
  },

  '/admission-enquiry/enquiry': {
    title: 'Enquiry',
    module: 'Admission Process',
    actions: [{ label: 'Add New', icon: Plus, href: '/admission-enquiry/enquiry/new' }],
    tabs: [
      {
        id: 'enquiries',
        label: 'Enquiries',
        filters: [
          { key: 'status', label: 'Status', options: ENQ_STATUS },
          { key: 'counselor', label: 'Counselor', options: counselors.map((c) => c.name) },
        ],
        columns: [
          srNo,
          { key: 'source', header: 'Source & Date', kind: 'stacked' },
          { key: 'number', header: 'Number', kind: 'mono' },
          { key: 'student', header: 'Student Info', kind: 'stacked' },
          { key: 'mobile', header: 'Mobile / WhatsApp', kind: 'stacked' },
          { key: 'tags', header: 'Tags', kind: 'tags' },
          { key: 'status', header: 'Status', kind: 'status' },
          { key: 'followUp', header: 'FollowUp Date', kind: 'date' },
          { key: 'followups', header: 'Followups', kind: 'number' },
          { key: 'counselor', header: 'Counselor' },
          actions([...viewEdit, { label: 'Add follow-up' }, { label: 'Convert to admission', href: '/student-management/students/create-student' }], 'Action'),
        ],
        rows: () => numbered(enquiries),
        source: enquiriesSource,
        searchPlaceholder: 'Search name / number / mobile',
      },
      {
        id: 'form-fee',
        label: 'Form Fee',
        notSpecified: 'The Form Fee tab exists on the enquiry page, but its contents were not described in the reference walk.',
      },
    ],
  },

  '/admission-enquiry/counselor': {
    title: 'Counselor',
    module: 'Admission Process',
    actions: [
      {
        label: 'Add New Counselor',
        icon: UserPlus,
        choice: {
          title: 'Add New Counselor',
          description: 'Choose how to add a counselor.',
          options: [
            { label: 'Link Existing Staff', description: 'Search a staff member and assign them an area.', icon: Users, toast: 'The staff-link form is not specified yet.' },
            { label: 'Add New Counselor', description: 'Create a fresh staff record as a counselor.', icon: UserPlus, toast: 'The new-counselor form is not specified yet.' },
          ],
        },
      },
    ],
    tabs: [
      {
        id: 'list',
        label: 'Counselors',
        columns: [
          srNo,
          { key: 'name', header: 'Counselor Name', kind: 'avatar' },
          { key: 'expense', header: 'Expense', kind: 'money' },
          { key: 'classes', header: 'Class', kind: 'tags' },
          { key: 'assigned', header: 'Assigned', kind: 'number' },
          actions(editDelete),
        ],
        rows: () =>
          numbered(
            counselors.map((c, i) => ({
              id: c.id,
              name: { title: c.name, sub: c.designation },
              expense: 1500 + i * 700,
              classes: CLASS_STREAM_OPTIONS.slice(i * 3, i * 3 + 3),
              assigned: enquiries.filter((e) => e.counselor === c.name).length,
            })),
          ),
        searchPlaceholder: 'Search counselor',
      },
    ],
  },

  '/admission-enquiry/form-fee-structure': {
    title: 'Form Fee Structure',
    module: 'Admission Process',
    description: 'What the school charges for the admission form itself, separate from tuition.',
    actions: [{ label: 'Add Form Fee Structure', icon: Plus, form: FORM_FEE_FORM }],
    tabs: [
      {
        id: 'list',
        label: 'Form fee',
        columns: [srNo, { key: 'className', header: 'Class', kind: 'strong' }, { key: 'amount', header: 'Form Fee Amount', kind: 'money' }, { key: 'commission', header: 'Commission', kind: 'money' }, actions(editDelete, 'Action')],
        rows: () => numbered(CLASS_STREAM_OPTIONS.map((c, i) => ({ id: `ff-${i}`, className: c, amount: 300 + Math.floor(i / 3) * 100, commission: 50 }))),
        searchPlaceholder: 'Search by class',
      },
    ],
  },

  '/admission-enquiry/previous-school': {
    title: 'Previous School',
    module: 'Admission Process',
    description: 'Master list of schools enquiries come from.',
    actions: [{ label: 'Add Previous School', icon: Plus, form: PREVIOUS_SCHOOL_FORM }],
    tabs: [
      {
        id: 'list',
        label: 'Schools',
        columns: [srNo, { key: 'name', header: 'School Name', kind: 'strong' }, { key: 'count', header: 'Enquiry Count', kind: 'number' }, { key: 'address', header: 'School Address' }, { key: 'classes', header: 'Class List', kind: 'tags' }, actions(editDelete, 'Action')],
        rows: () =>
          numbered(
            previousSchools.map((n, i) => ({
              id: `ps-${i}`,
              name: n,
              count: 3 + ((i * 5) % 11),
              address: `${UP_DISTRICTS[i % UP_DISTRICTS.length]}, Uttar Pradesh`,
              classes: CLASS_STREAM_OPTIONS.slice(i, i + 2),
            })),
          ),
      },
    ],
  },
}

// ------------------------------------------------------------------ Student Management

const certificates = [
  'Character Certificate',
  'Bonafide Certificate',
  'School Leaving Certificate',
  'Birth Certificate',
  'Fee Certificate',
  'Participation Certificate',
  'Excellence Certificate',
  'Teacher Experience Certificate',
]

const ISSUE_CERTIFICATE: FormSpec = {
  title: 'Issue Certificate',
  description: 'Prints in the school’s name using the chosen layout.',
  sections: [
    {
      fields: [
        { name: 'type', label: 'Certificate', type: 'select', options: certificates, required: true, span: 2 },
        { name: 'student', label: 'Student', type: 'search', required: true, placeholder: 'Search by name or SR no', span: 2 },
        { name: 'issueDate', label: 'Issue Date', type: 'date', required: true, defaultValue: '2026-12-15' },
        { name: 'remarks', label: 'Remarks', type: 'textarea', span: 2 },
      ],
    },
  ],
}

export const studentScreens: ScreenRegistry = {
  '/student-management/students': {
    title: 'Students',
    module: 'Student Management',
    description: 'The working register for the session.',
    actions: [
      {
        label: 'Add New Student',
        icon: UserPlus,
        choice: {
          title: 'Add New Student',
          description: "Start with the child's Aadhar to avoid duplicate records.",
          options: [
            { label: 'Check Aadhar', description: 'Reuse an existing record found by Aadhar number.', icon: ScanSearch, href: '/student-management/students/check-aadhaar' },
            { label: 'Fill A Fresh Form', description: 'Open the full admission form.', icon: FileBadge, href: '/student-management/students/create-student' },
          ],
        },
      },
      { label: 'Bulk Admission', icon: FileUp, variant: 'outline', href: '/student-management/bulk-edit' },
    ],
    tabs: [
      {
        id: 'list',
        label: 'Students',
        filters: studentFilters,
        rowHref: '/student-management/students/{id}',
        columns: [
          { key: 'rollNo', header: 'Roll No', kind: 'number', align: 'left' },
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'name', header: 'Student Name', kind: 'avatar' },
          { key: 'fatherName', header: 'Father Name' },
          { key: 'apaarId', header: 'APAAR ID', kind: 'mono' },
          { key: 'gender', header: 'Gender' },
          { key: 'category', header: 'Category' },
          { key: 'admissionDate', header: 'Admission Date', kind: 'date' },
          { key: 'transportNo', header: 'Transport No' },
          { key: 'transportFee', header: 'Transport Fee', kind: 'money' },
          actions([{ label: 'View profile', href: '/student-management/students/{id}' }, { label: 'Fee ledger', href: '/student-management/students/{id}' }]),
        ],
        rows: () => activeStudents().map(studentRow),
        source: studentsSource,
        searchPlaceholder: 'Search name / admission no / mobile / father',
      },
    ],
  },

  '/student-management/student-report': {
    title: 'Student Report',
    module: 'Student Management',
    description: 'Everyone enrolled this session, whatever their status, with class-wise counts and profile status.',
    tabs: [
      {
        id: 'table',
        label: 'Table View',
        filters: [],
        rowHref: '/student-management/students/{id}',
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'classInfo', header: 'Class Info' },
          { key: 'fatherName', header: 'Father Name' },
          { key: 'mobile', header: 'Mobile', kind: 'mono', hidden: true },
          { key: 'apaarId', header: 'APAAR ID', kind: 'mono', hidden: true },
          { key: 'gender', header: 'Gender', hidden: true },
          { key: 'firstAdmission', header: 'First Admission Date', kind: 'date' },
          { key: 'verification', header: 'Profile Verification', kind: 'status' },
          { key: 'status', header: 'Status', kind: 'status' },
          { key: 'sessions', header: 'Session List', kind: 'tags' },
          actions(
            [
              { label: 'View', href: '/student-management/students/{id}' },
              { label: 'Suspend', when: (r) => r.status === 'Active', run: async (r) => (await api.patch(`/students/${r.id}`, { status: 'Suspended' }), `${r.studentName} suspended.`) },
              { label: 'Make active', when: (r) => r.status !== 'Active', run: async (r) => (await api.patch(`/students/${r.id}`, { status: 'Active' }), `${r.studentName} is active again.`) },
              { label: 'Mark inactive', when: (r) => r.status === 'Active' || r.status === 'Suspended', run: async (r) => (await api.patch(`/students/${r.id}`, { status: 'InActive' }), `${r.studentName} marked inactive.`) },
              {
                label: 'Mark as left',
                when: (r) => r.status !== 'Left',
                confirm: { title: 'Mark {studentName} as left?', description: 'Use this when the child has left the school. Fees stop showing on the due list; the record and receipts stay. For a Transfer Certificate use Transfer Certificate › Issue TC.' },
                run: async (r) => (await api.patch(`/students/${r.id}`, { status: 'Left' }), `${r.studentName} marked as left.`),
              },
              {
                label: 'Delete record',
                destructive: true,
                confirm: { title: 'Delete {studentName}?', description: 'Only for a record made by mistake. It is refused once fees were collected (mark the student as left instead). It can be restored from Deleted Students.' },
                run: async (r) => (await api.delete(`/students/${r.id}`), `${r.studentName} deleted. Restore it from Deleted Students if needed.`),
              },
            ],
            'Action',
          ),
        ],
        rows: () => [],
        source: studentReportSource,
        searchPlaceholder: 'Search name / admission no / mobile / father',
      },
      {
        id: 'summary',
        label: 'Summary',
        note: 'Active students of this session, per class and section.',
        columns: [
          { key: 'className', header: 'Class', kind: 'strong' },
          { key: 'boys', header: 'Boys', kind: 'number' },
          { key: 'girls', header: 'Girls', kind: 'number' },
          { key: 'other', header: 'Other', kind: 'number', hidden: true },
          { key: 'newCount', header: 'New', kind: 'number' },
          { key: 'oldCount', header: 'Old', kind: 'number' },
          { key: 'total', header: 'Total', kind: 'number' },
        ],
        rows: () => [],
        source: classSummarySource,
        searchPlaceholder: 'Search class',
      },
      {
        id: 'profile',
        label: 'Profile Status',
        note: 'How much of each active profile is filled in. Open a profile to fill the gaps and verify it.',
        rowHref: '/student-management/students/{id}',
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'classInfo', header: 'Class Info' },
          { key: 'completion', header: 'Profile complete', kind: 'progress' },
          { key: 'missing', header: 'Missing' },
          { key: 'verification', header: 'Verification', kind: 'status' },
        ],
        rows: () => [],
        source: profileStatusSource,
        searchPlaceholder: 'Search name / admission no',
      },
      {
        id: 'deleted',
        label: 'Deleted Students',
        note: 'Records deleted from Student Report. Restore brings one back with its class and fees.',
        columns: [
          { key: 'identity', header: 'Admission No', kind: 'stacked' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'classInfo', header: 'Class Info' },
          { key: 'fatherName', header: 'Father Name' },
          { key: 'deletedOn', header: 'Deleted on', kind: 'date' },
          actions([{ label: 'Restore', run: async (r) => (await api.post(`/students/${r.id}/restore`), `${r.studentName} restored.`) }], 'Action'),
        ],
        rows: () => [],
        source: deletedStudentsSource,
        searchPlaceholder: 'Search name / admission no',
      },
    ],
  },

  '/student-management/bulk-edit': {
    title: 'Bulk Edit',
    module: 'Student Management',
    tabs: [
      {
        id: 'jobs',
        label: 'Jobs',
        cards: [
          { title: 'Student Bulk Edit', description: 'Update student data in bulk using schema-specific templates.', icon: FileSpreadsheet, action: { label: 'Download template', toast: 'Template download (demo)' } },
          { title: 'Bulk Admission', description: 'Create many fresh students from a single spreadsheet.', icon: FileUp, action: { label: 'Upload spreadsheet', toast: 'Spreadsheet upload (demo)' } },
          { title: 'House Information', description: 'Update house name, colour and membership role.', icon: Home, action: { label: 'Open', toast: 'House update (demo)' } },
          { title: 'Roll Number', description: 'Assign or update roll numbers for a class & section.', icon: Hash, action: { label: 'Open', toast: 'Roll number assignment (demo)' } },
        ],
      },
    ],
  },

  '/student-management/id-card': {
    title: 'Id Card',
    module: 'Student Management',
    description: 'Pick students and print.',
    actions: [
      { label: 'Frames', icon: IdCard, variant: 'outline', toast: 'Available ID Card Frames: shared templates and your customized frames (demo).' },
      { label: 'Print QR Stickers', icon: QrCode, variant: 'outline', toast: 'QR stickers (demo)' },
      { label: 'Preview & Print', icon: Printer, toast: 'Print preview (demo)' },
    ],
    tabs: [
      {
        id: 'list',
        label: 'Students',
        selectable: true,
        filters: classFilters,
        columns: [
          { key: 'regNo', header: 'Reg. No', kind: 'mono' },
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'name', header: 'Student Name', kind: 'avatar' },
          { key: 'gender', header: 'Gender' },
          { key: 'category', header: 'Category' },
          { key: 'admissionDate', header: 'Admission Date', kind: 'date' },
        ],
        rows: () => activeStudents().map(studentRow),
      },
    ],
  },

  '/student-management/promotion-and-migration': {
    title: 'Promotion & Migration',
    module: 'Student Management',
    description: 'Dues are shown so a student is not moved while money is outstanding.',
    tabs: [
      {
        id: 'one',
        label: 'One By One',
        filters: classFilters,
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'classInfo', header: 'Class' },
          { key: 'gender', header: 'Gender' },
          { key: 'fatherName', header: "Father's Name" },
          { key: 'mobile', header: 'Mobile', kind: 'mono' },
          { key: 'dues', header: 'Total Dues', kind: 'money' },
          actions([{ label: 'Promote' }, { label: 'Migrate' }]),
        ],
        rows: () => activeStudents().map(studentRow),
      },
      {
        id: 'bulk',
        label: 'Bulk Promotion',
        selectable: true,
        filters: classFilters,
        actions: [{ label: 'Promote selected', toast: 'Bulk promotion to 2027-2028 (demo)' }],
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'classInfo', header: 'Class' },
          { key: 'dues', header: 'Total Dues', kind: 'money' },
        ],
        rows: () => activeStudents().map(studentRow),
      },
    ],
  },

  '/student-management/alumni': {
    title: 'Transfer Certificate',
    module: 'Student Management',
    actions: [{ label: 'Issue TC', icon: Plus, toast: 'TC issue flow (demo)' }],
    tabs: [
      {
        id: 'tc',
        label: 'Transfer Certificate',
        columns: [
          srNo,
          { key: 'regNo', header: 'Reg No', kind: 'mono' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'gender', header: 'Gender' },
          { key: 'category', header: 'Category' },
          { key: 'passout', header: 'Passout Session' },
          { key: 'tcNo', header: 'TC Number', kind: 'mono' },
          { key: 'status', header: 'Status', kind: 'status' },
          actions(withPrint),
        ],
        rows: () =>
          numbered(
            STUDENTS.filter((s) => s.className === '12th' || s.status !== 'Active').map((s, i) => ({
              ...studentRow(s),
              passout: i % 2 ? '2025-2026' : '2024-2025',
              tcNo: `TC/${2025 - (i % 2)}/${pad(i + 1, 3)}`,
              status: i % 3 ? 'Issued' : 'Pending',
            })),
          ),
      },
      {
        id: 'offline',
        label: 'Offline TC',
        note: 'A TC that was issued outside the system, recorded here for history.',
        actions: [{ label: 'Add Offline TC', icon: Plus, form: { title: 'Add Offline TC', sections: [{ fields: [{ name: 'name', label: 'Student Name', type: 'text', required: true }, { name: 'tcNo', label: 'TC Number', type: 'text', required: true }, { name: 'session', label: 'Passout Session', type: 'text' }, { name: 'date', label: 'Issue Date', type: 'date' }] }] } }],
        columns: [srNo, { key: 'name', header: 'Student Name', kind: 'strong' }, { key: 'tcNo', header: 'TC Number', kind: 'mono' }, { key: 'passout', header: 'Passout Session' }, actions(editDelete)],
        rows: () => numbered([{ id: 'otc-1', name: 'Harsh Gupta', tcNo: 'TC/2023/OFF-12', passout: '2022-2023' }, { id: 'otc-2', name: 'Tanvi Rawat', tcNo: 'TC/2024/OFF-03', passout: '2023-2024' }]),
      },
    ],
  },

  '/student-management/certificate': {
    title: 'Misc. Certificate',
    module: 'Student Management',
    actions: [{ label: 'Issue Certificate', icon: Award, form: ISSUE_CERTIFICATE }],
    tabs: [
      {
        id: 'certificate',
        label: 'Certificate',
        cards: certificates.map((c) => ({
          title: c,
          description: c === 'Fee Certificate' ? 'States that no fee dues are outstanding as of the issue date.' : 'Print layout in the school’s name.',
          icon: Award,
          action: { label: 'Issue', form: { ...ISSUE_CERTIFICATE, title: `Issue ${c}` } },
        })),
      },
      {
        id: 'custom',
        label: 'Custom Certificate',
        actions: [{ label: 'New custom certificate', icon: Plus, href: '/design-studio/templates' }],
        columns: [srNo, { key: 'name', header: 'Name', kind: 'strong' }, { key: 'issued', header: 'Issued', kind: 'number' }, { key: 'updated', header: 'Updated', kind: 'date' }, actions(viewEditDelete)],
        rows: () => numbered([{ id: 'cc-1', name: 'Sports Day Winner', issued: 18, updated: daysAgo(20) }, { id: 'cc-2', name: 'Science Fair Participant', issued: 42, updated: daysAgo(45) }]),
      },
    ],
  },
}
