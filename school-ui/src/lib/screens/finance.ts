import { BadgePercent, Bus, CalendarClock, IndianRupee, Plus, Printer, Receipt, Route, Send, TrendingDown, TrendingUp, UserPlus, Wallet } from 'lucide-react'
import {
  CLASS_SECTION_OPTIONS,
  CLASSES,
  COLLECTION_HEADS,
  EXPENSE_HEADS,
  FEE_TYPES,
  PAYMENT_MODES,
  RELAXATION_CATEGORIES,
  ROUTES,
  STAFF,
  STUDENTS,
  VEHICLES,
  daysAgo,
  monthsOfSession,
} from '@/lib/mock/data'
import { createRng, pad } from '@/lib/mock/random'
import { formatINR } from '@/lib/format'
import { CollectFeePanel } from '@/components/fees/collect-fee'
import { actions, activeStudents, classFilters, editDelete, numbered, srNo, studentRow, viewEdit, withPrint } from './helpers'
import type { FormSpec, ScreenRegistry } from './types'
import { dueListSource, feeStudentsSource, receiptsSource } from './sources'

const rng = createRng(777)
const staffNames = STAFF.map((s) => s.name)

// ------------------------------------------------------------------ Transport

const ADD_VEHICLE: FormSpec = {
  title: 'Add Vehicle',
  description: 'Register a vehicle, its crew and documents.',
  size: 'lg',
  submitLabel: 'Add Vehicle',
  sections: [
    {
      fields: [
        { name: 'number', label: 'Vehicle Number', type: 'text', required: true },
        { name: 'type', label: 'Vehicle Type', type: 'select', options: ['Bus', 'Magic', 'Jeep', 'E-Rickshaw', 'Van', 'Tampo', 'Other'], required: true },
        { name: 'nick', label: 'Nick Name', type: 'text' },
        { name: 'seats', label: 'Seat Capacity', type: 'number', required: true },
        { name: 'extraMale', label: 'Extra Seats For Male', type: 'number' },
        { name: 'extraFemale', label: 'Extra Seats For Female', type: 'number' },
        { name: 'driver', label: 'Driver', type: 'select', options: staffNames, hint: 'Pick an existing staff member' },
        { name: 'conductor', label: 'Conductor', type: 'select', options: staffNames },
        { name: 'documents', label: 'More Detail (documents)', type: 'file', placeholder: 'RC, insurance, fitness, permit' },
        { name: 'remark', label: 'Remark', type: 'textarea', span: 3 },
      ],
    },
  ],
}

const ADD_ROUTE: FormSpec = {
  title: 'Add Route',
  description: 'Ranges and stops are added after the route exists.',
  submitLabel: 'Create Route',
  sections: [
    {
      fields: [
        { name: 'number', label: 'Route Number', type: 'text', required: true },
        { name: 'code', label: 'Route Code', type: 'text', required: true },
        { name: 'name', label: 'Route Name', type: 'text', required: true, span: 2 },
      ],
    },
  ],
}

const TRANSPORT_FEE: FormSpec = {
  title: 'Add Fee Structure',
  description: 'A flat monthly transport fee. Link it to ranges/stops afterwards.',
  sections: [{ fields: [{ name: 'amount', label: 'Fee Amount', type: 'number', required: true }, { name: 'remarks', label: 'Remarks', type: 'textarea', span: 2 }] }],
}

const TRANSPORT_FINE: FormSpec = {
  title: 'Fine Date & Fine',
  description: 'Monthly fine dates and the late-payment rule for the session. The due date is the 1st of each selected month.',
  sections: [
    {
      fields: [
        { name: 'months', label: 'Months', type: 'checkboxes', options: monthsOfSession(), span: 3 },
        { name: 'fineAfter', label: 'Fine after (days)', type: 'number' },
        { name: 'fineAmount', label: 'Fine amount', type: 'number' },
      ],
    },
  ],
}

const TRANSPORT_MAPPING: FormSpec = {
  title: 'Add Transport Mapping',
  description: 'Assign a student to transport — by stop, fee structure, or route range.',
  size: 'lg',
  submitLabel: 'Save Mapping',
  sections: [
    {
      fields: [
        { name: 'student', label: 'Student', type: 'search', required: true, placeholder: 'Search student', span: 2 },
        { name: 'feeBy', label: 'Fee By', type: 'radio', options: ['By Stops', 'By Fee Structure', 'By Range'], required: true },
        { name: 'using', label: 'Using Transport', type: 'radio', options: ['Yes'], defaultValue: 'Yes' },
        { name: 'stop', label: 'Search Stop', type: 'select', options: ROUTES.flatMap((r) => r.stops.slice(0, -1)) },
        { name: 'start', label: 'Start Date', type: 'date', required: true },
        { name: 'end', label: 'End Date', type: 'date', required: true },
        { name: 'remarks', label: 'Remarks', type: 'textarea', span: 3, hint: 'The months between start and end will be charged.' },
      ],
    },
  ],
}

const transportStudents = () => STUDENTS.filter((s) => s.transport)

export const transportScreens: ScreenRegistry = {
  '/transportation/transport-detail': {
    title: 'Transport Detail',
    module: 'Transportation',
    actions: [{ label: 'Add Vehicle', icon: Bus, form: ADD_VEHICLE }],
    stats: () => [
      { label: 'Vehicles', value: String(VEHICLES.length), tone: 'primary', icon: Bus },
      { label: 'Students on transport', value: String(transportStudents().length), tone: 'info' },
      { label: 'Total seats', value: String(VEHICLES.reduce((n, v) => n + v.seats, 0)), tone: 'neutral' },
      { label: 'Expensed this session', value: formatINR(184500), tone: 'warning', icon: TrendingDown },
    ],
    tabs: [
      {
        id: 'active',
        label: 'Active Transport',
        columns: [
          srNo,
          { key: 'vehicle', header: 'Vehicle', kind: 'stacked' },
          { key: 'type', header: 'Type' },
          { key: 'seats', header: 'Seats', kind: 'stacked' },
          { key: 'conductor', header: 'Conductor' },
          { key: 'driver', header: 'Driver' },
          { key: 'monthlyFee', header: 'Monthly Fee', kind: 'money' },
          { key: 'expensed', header: 'Expensed', kind: 'money' },
          actions([{ label: 'Add Expense' }, { label: 'Edit' }]),
        ],
        rows: () =>
          numbered(
            VEHICLES.map((v, i) => {
              const allotted = transportStudents().filter((s) => s.transport?.vehicle === v.number).length
              return {
                id: v.id,
                vehicle: { title: v.number, sub: v.nick },
                type: v.type,
                seats: { title: `${v.seats} · ${Math.min(allotted, v.seats)} · ${allotted}`, sub: 'total · allotted · mapped' },
                conductor: v.conductor,
                driver: v.driver,
                monthlyFee: v.monthlyFee,
                expensed: 12000 + i * 9500,
              }
            }),
          ),
      },
      {
        id: 'inactive',
        label: 'In-Active Transport',
        columns: [srNo, { key: 'vehicle', header: 'Vehicle', kind: 'strong' }, { key: 'type', header: 'Type' }, { key: 'reason', header: 'Remark' }, actions([{ label: 'Activate' }])],
        rows: () => numbered([{ id: 'veh-x', vehicle: 'UP32 ZZ 0901', type: 'Tampo', reason: 'Sold' }]),
      },
      {
        id: 'log',
        label: 'Log Book',
        columns: [srNo, { key: 'date', header: 'Date', kind: 'date' }, { key: 'vehicle', header: 'Vehicle' }, { key: 'entry', header: 'Entry' }, { key: 'amount', header: 'Amount', kind: 'money' }],
        rows: () =>
          numbered(
            Array.from({ length: 18 }, (_, i) => ({
              id: `log-${i}`,
              date: daysAgo(i * 3),
              vehicle: VEHICLES[i % VEHICLES.length]!.number,
              entry: rng.pick(['Diesel', 'Service', 'Tyre change', 'Insurance renewal', 'Pollution check']),
              amount: rng.int(800, 9000),
            })),
          ),
      },
    ],
  },

  '/transportation/route-detail': {
    title: 'Route Detail',
    module: 'Transportation',
    actions: [{ label: 'Add Route', icon: Route, form: ADD_ROUTE }],
    tabs: [
      {
        id: 'routes',
        label: 'Routes',
        columns: [
          srNo,
          { key: 'name', header: 'Route Name', kind: 'stacked' },
          { key: 'range', header: 'Range' },
          { key: 'stops', header: 'Stops', kind: 'tags' },
          { key: 'vehicle', header: 'Assigned Vehicle' },
          { key: 'status', header: 'Status', kind: 'status' },
          actions([{ label: 'Add range' }, { label: 'Add stop' }, { label: 'Edit' }]),
        ],
        rows: () => numbered(ROUTES.map((r) => ({ id: r.id, name: { title: r.name, sub: `${r.number} · ${r.code}` }, range: r.range, stops: r.stops, vehicle: r.vehicle, status: 'Active' }))),
      },
    ],
  },

  '/transportation/fee-structure': {
    title: 'Transport Fee Structure',
    module: 'Transportation',
    description: 'This is the transport fee, separate from tuition.',
    actions: [
      { label: 'Fine Date & Fine', icon: CalendarClock, variant: 'outline', form: TRANSPORT_FINE },
      { label: 'Add Fee Structure', icon: Plus, form: TRANSPORT_FEE },
    ],
    tabs: [
      {
        id: 'structure',
        label: 'Fee Structure',
        columns: [srNo, { key: 'code', header: 'Fee Code', kind: 'mono' }, { key: 'amount', header: 'Fee Amount', kind: 'money' }, { key: 'distance', header: 'Distance Covered' }, actions(editDelete)],
        rows: () =>
          numbered([
            { id: 'tf-1', code: 'TF-600', amount: 600, distance: '0–3 km' },
            { id: 'tf-2', code: 'TF-800', amount: 800, distance: '3–5 km' },
            { id: 'tf-3', code: 'TF-1000', amount: 1000, distance: '5–8 km' },
            { id: 'tf-4', code: 'TF-1200', amount: 1200, distance: '8–12 km' },
          ]),
      },
      {
        id: 'dues',
        label: 'Due List',
        filters: classFilters,
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student', kind: 'strong' },
          { key: 'classInfo', header: 'Class - Section' },
          { key: 'vehicle', header: 'Vehicle' },
          { key: 'months', header: 'Months due', kind: 'number' },
          { key: 'due', header: 'Due', kind: 'money' },
        ],
        rows: () =>
          transportStudents().map((s, i) => ({
            ...studentRow(s),
            vehicle: s.transport!.vehicle,
            months: i % 4,
            due: (i % 4) * s.transport!.fee,
          })),
      },
    ],
  },

  '/transportation/transport-student': {
    title: 'Transport Student',
    module: 'Transportation',
    description: 'Who is on which vehicle.',
    actions: [{ label: 'Add Student', icon: UserPlus, form: TRANSPORT_MAPPING }],
    tabs: [
      {
        id: 'list',
        label: 'Mapped students',
        filters: [...classFilters, { key: 'vehicle', label: 'Vehicle', options: VEHICLES.map((v) => v.number) }],
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student', kind: 'strong' },
          { key: 'classInfo', header: 'Class - Section' },
          { key: 'using', header: 'Using', kind: 'status' },
          { key: 'fatherName', header: 'Father' },
          { key: 'address', header: 'Address', hidden: true },
          { key: 'start', header: 'Start Date', kind: 'date' },
          { key: 'end', header: 'End Date', kind: 'date' },
          { key: 'vehicle', header: 'Vehicle' },
          { key: 'route', header: 'Route' },
          { key: 'stop', header: 'Stop' },
          { key: 'fee', header: 'Fee', kind: 'money' },
          actions(editDelete),
        ],
        rows: () =>
          transportStudents().map((s) => ({
            ...studentRow(s),
            using: 'Yes',
            address: s.address,
            start: '2026-04-01',
            end: '2027-03-31',
            vehicle: s.transport!.vehicle,
            route: s.transport!.route,
            stop: s.transport!.stop,
            fee: s.transport!.fee,
          })),
      },
    ],
  },
}

// ------------------------------------------------------------------ Fees

const relaxationRows = RELAXATION_CATEGORIES.map((c, i) => [c, '₹ 12,000', i === 0 ? '₹ 0' : `₹ ${(i * 500).toLocaleString('en-IN')}`, `₹ ${(12000 - (i === 0 ? 0 : i * 500)).toLocaleString('en-IN')}`])

const FEE_STRUCTURE_GROUP: FormSpec = {
  title: 'New Fee Structure Group',
  description: 'Session 2026-2027',
  size: 'xl',
  submitLabel: 'Save structure',
  steps: [
    {
      title: 'Fee Structure',
      sections: [
        {
          fields: [
            { name: 'optional', label: 'Optional Fee', type: 'radio', options: ['Yes', 'No'], defaultValue: 'No' },
            { name: 'classes', label: 'Class-Stream-Section', type: 'select', options: CLASS_SECTION_OPTIONS, required: true },
            { name: 'feeType', label: 'Fee Type', type: 'select', options: FEE_TYPES, required: true, hint: 'Enabled after classes are picked' },
            { name: 'relaxation', label: 'Fee Relaxation Category', type: 'select', options: RELAXATION_CATEGORIES },
            { name: 'general', label: 'General Fee Amount', type: 'number', required: true },
            { name: 'tax', label: 'Tax % (if applicable)', type: 'number' },
            { name: 'final', label: 'Final Fee Amount', type: 'number' },
          ],
          table: { columns: ['Relaxation category', 'General', 'Discount', 'Final Fee'], rows: relaxationRows },
        },
      ],
    },
    {
      title: 'Fine Dates',
      notSpecified: 'Fine dates were not visible in the reference (step 2 stayed hidden until step 1 was saved). Our version will keep fine dates visible while the structure is filled in, once the fields are decided.',
    },
    {
      title: 'Fine Rule',
      notSpecified: 'The fine rule fields were not visible in the reference walk.',
    },
  ],
}

const ADD_DISCOUNT_STAFF: FormSpec = {
  title: 'Add Authorized Staff',
  description: 'Who may give a discount, and how much.',
  size: 'lg',
  submitLabel: 'Add Staff',
  sections: [
    { fields: [{ name: 'staff', label: 'Staff member', type: 'select', options: staffNames, required: true, span: 2 }] },
    {
      title: 'Primary (Recurring)',
      fields: [
        { name: 'pAmount', label: 'Authorized amount', type: 'number', required: true },
        { name: 'pAvg', label: 'Max Average', type: 'number', required: true },
        { name: 'pRequired', label: 'Required', type: 'switch' },
      ],
    },
    {
      title: 'Extra',
      fields: [
        { name: 'eAmount', label: 'Authorized amount', type: 'number' },
        { name: 'eAvg', label: 'Max Average', type: 'number' },
        { name: 'eRequired', label: 'Required', type: 'switch' },
      ],
    },
  ],
}

const invoices = Array.from({ length: 64 }, (_, i) => {
  const s = STUDENTS[(i * 11) % STUDENTS.length]!
  const total = rng.pick([1500, 2250, 3000, 4500, 6000])
  const discount = rng.chance(0.2) ? rng.pick([100, 250, 500]) : 0
  const fine = rng.chance(0.15) ? rng.pick([50, 100]) : 0
  return {
    id: `inv-${i}`,
    invoiceNo: `RCPT-2627-${pad(i + 1, 5)}`,
    classInfo: s.classLabel,
    studentName: s.name,
    total,
    discount,
    fine,
    net: total - discount + fine,
    mode: rng.pick(PAYMENT_MODES),
    createdBy: rng.pick(STAFF.slice(2, 5)).name,
    collectionOn: daysAgo(rng.int(0, 90)),
    status: rng.chance(0.95) ? 'Paid' : 'Cancelled',
    item: rng.pick(['Tuition Fee (Apr–Jun)', 'Tuition Fee (Jul–Sep)', 'Exam Fee', 'Admission Fee', 'Tuition Fee (Oct–Dec)']),
  }
})

const totalCollected = invoices.filter((x) => x.status === 'Paid').reduce((n, x) => n + x.net, 0)

const dueRows = () =>
  activeStudents()
    .filter((s) => s.dues > 0)
    .map((s) => ({ ...studentRow(s), annual: s.annualFee, paid: s.paid, dues: s.dues, tillMonth: Math.round(s.dues * 0.7) }))

export const feeScreens: ScreenRegistry = {
  '/fee-management/visuals': {
    title: 'Fee Visuals',
    module: 'Fee Management',
    stats: () => [
      { label: 'Total General Fee', value: formatINR(STUDENTS.reduce((n, s) => n + s.annualFee, 0)), tone: 'primary', icon: IndianRupee },
      { label: 'Total Paid', value: formatINR(STUDENTS.reduce((n, s) => n + s.paid, 0)), tone: 'success', icon: TrendingUp },
      { label: 'Total Balance', value: formatINR(STUDENTS.reduce((n, s) => n + s.dues, 0)), tone: 'danger', icon: TrendingDown },
      { label: 'Students with dues', value: String(STUDENTS.filter((s) => s.dues > 0).length), tone: 'warning' },
    ],
    tabs: [
      {
        id: 'paid',
        label: 'Paid Fee',
        columns: [
          { key: 'head', header: 'Fee head', kind: 'strong' },
          { key: 'expected', header: 'Expected', kind: 'money' },
          { key: 'collected', header: 'Collected', kind: 'money' },
          { key: 'pct', header: 'Collected %', kind: 'progress' },
        ],
        rows: () =>
          FEE_TYPES.map((h, i) => {
            const expected = 180000 + i * 45000
            const pct = 40 + ((i * 17) % 55)
            return { id: `fh-${i}`, head: h, expected, collected: Math.round((expected * pct) / 100), pct }
          }),
      },
      {
        id: 'exceptions',
        label: 'Exceptions',
        cards: [
          { title: 'Students short of structure', description: 'Assigned months below the fee card.', meta: '7 students', action: { label: 'View list', toast: 'Exception list (demo)' } },
          { title: 'Transport not on full months', description: 'Students on transport for part of the session.', meta: `${transportStudents().length > 0 ? 4 : 0} students`, action: { label: 'View list', toast: 'Exception list (demo)' } },
        ],
      },
    ],
  },

  '/fee-management/fee-structure': {
    title: 'Fee Structure',
    module: 'Fee Management',
    tabs: [
      {
        id: 'structure',
        label: 'Fee Structure',
        views: ['Summarized', 'Grouped', 'Individual'],
        actions: [{ label: 'New Fee Structure Group', icon: Plus, form: FEE_STRUCTURE_GROUP }],
        columns: [
          srNo,
          { key: 'classStream', header: 'Class-Stream', kind: 'strong' },
          { key: 'sections', header: 'Sections', kind: 'number' },
          { key: 'feeTypes', header: 'Fee Type', kind: 'number' },
          { key: 'relaxations', header: 'Fee Relaxation', kind: 'number' },
          { key: 'groups', header: 'Fee Group', kind: 'number' },
          { key: 'structures', header: 'Fee Structure', kind: 'number' },
          actions([{ label: 'View' }, { label: 'Add structure' }], 'Action'),
        ],
        rows: () =>
          numbered(
            CLASSES.map((c, i) => ({
              id: c.id,
              classStream: `${c.name}-${c.stream}`,
              sections: c.sections.length,
              feeTypes: 3 + (i % 3),
              relaxations: 6,
              groups: 2,
              structures: (3 + (i % 3)) * 6,
            })),
          ),
        searchPlaceholder: 'Search classes',
      },
      {
        id: 'types',
        label: 'Fee Type',
        actions: [{ label: 'Add Fee Type', icon: Plus, form: { title: 'Add Fee Type', sections: [{ fields: [{ name: 'name', label: 'Fee Type', type: 'text', required: true, span: 2 }] }] } }],
        columns: [srNo, { key: 'name', header: 'Fee Type', kind: 'strong' }, { key: 'used', header: 'Used in structures', kind: 'number' }, actions(editDelete)],
        rows: () => numbered(FEE_TYPES.map((t, i) => ({ id: `ft-${i}`, name: t, used: 4 + i * 3 }))),
      },
      {
        id: 'relaxation',
        label: 'Fee Relaxation Category',
        actions: [{ label: 'Add Category', icon: Plus, form: { title: 'Add Fee Relaxation Category', sections: [{ fields: [{ name: 'name', label: 'Category', type: 'text', required: true, span: 2 }] }] } }],
        columns: [srNo, { key: 'name', header: 'Category', kind: 'strong' }, { key: 'students', header: 'Students', kind: 'number' }, actions(editDelete)],
        rows: () => numbered(RELAXATION_CATEGORIES.map((c, i) => ({ id: `rc-${i}`, name: c, students: STUDENTS.filter((s) => s.relaxation === c).length }))),
      },
    ],
  },

  '/fee-management/collect-fee': {
    title: 'Collect Fee',
    module: 'Fee Management',
    description: 'Search a student to open their dues and take payment.',
    sessionScope: true,
    tabs: [
      {
        id: 'search',
        label: 'Students',
        rowHref: '/fee-management/collect?student={id}',
        detail: { param: 'student', title: 'Collect fee', component: CollectFeePanel },
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'name', header: 'Student Name', kind: 'avatar' },
          { key: 'fatherName', header: 'Father Name' },
          { key: 'mobile', header: 'Mobile', kind: 'mono' },
          { key: 'dues', header: 'Dues till today', kind: 'money' },
          actions([{ label: 'Collect', href: '/fee-management/collect?student={id}' }, { label: 'Student profile', href: '/student-management/students/{id}' }]),
        ],
        rows: () => activeStudents().map(studentRow),
        source: feeStudentsSource,
        searchPlaceholder: 'Student name, admission no. or mobile',
      },
    ],
  },

  '/fee-management/due-list': {
    title: 'Due List',
    module: 'Fee Management',
    actions: [{ label: 'Send fee reminder', icon: Send, variant: 'outline', toast: 'Reminder queued (demo)' }],
    tabs: [
      {
        id: 'due',
        label: 'Due List',
        requireFilter: true,
        emptyTitle: 'No dues loaded yet',
        emptyText: 'Open Filter, pick a class or student, then Apply.',
        filters: classFilters,
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student', kind: 'strong' },
          { key: 'classInfo', header: 'Class' },
          { key: 'mobile', header: 'Mobile', kind: 'mono' },
          { key: 'annual', header: 'Total Fee', kind: 'money' },
          { key: 'paid', header: 'Paid', kind: 'money' },
          { key: 'tillMonth', header: 'Dues till month', kind: 'money' },
          { key: 'dues', header: 'Balance', kind: 'money' },
        ],
        rows: dueRows,
        source: dueListSource,
        rowHref: '/fee-management/collect?student={id}',
      },
      {
        id: 'summary',
        label: 'Class-wise Due List Summary',
        requireFilter: true,
        emptyTitle: 'No dues loaded yet',
        filters: [{ key: 'className', label: 'Class', options: CLASSES.map((c) => c.name) }],
        columns: [
          { key: 'className', header: 'Class', kind: 'strong' },
          { key: 'students', header: 'Total students', kind: 'number' },
          { key: 'withDues', header: 'With dues', kind: 'number' },
          { key: 'dues', header: 'Total dues', kind: 'money' },
        ],
        rows: () =>
          CLASSES.map((c) => {
            const list = STUDENTS.filter((s) => s.className === c.name)
            return { id: c.id, className: c.name, students: list.length, withDues: list.filter((s) => s.dues > 0).length, dues: list.reduce((n, s) => n + s.dues, 0) }
          }),
      },
      {
        id: 'followup',
        label: 'Due Follow-up',
        requireFilter: true,
        emptyTitle: 'No dues loaded yet',
        filters: classFilters,
        columns: [
          { key: 'studentName', header: 'Student', kind: 'strong' },
          { key: 'classInfo', header: 'Class' },
          { key: 'dues', header: 'Balance', kind: 'money' },
          { key: 'lastCall', header: 'Last follow-up', kind: 'date' },
          { key: 'promise', header: 'Promised date', kind: 'date' },
          actions([{ label: 'Add follow-up' }]),
        ],
        rows: () => dueRows().map((r, i) => ({ ...r, lastCall: daysAgo(i % 9), promise: daysAgo(-(i % 12)) })),
      },
    ],
  },

  '/fee-management/due-slip': {
    title: 'Due Slip',
    module: 'Fee Management',
    description: 'Filter, then print. Staff can be allowed to see this class-wise.',
    actions: [{ label: 'Print', icon: Printer, toast: 'Printing due slips (demo)' }],
    tabs: [
      {
        id: 'slips',
        label: 'Due slips',
        requireFilter: true,
        selectable: true,
        filters: classFilters,
        emptyTitle: 'No slips loaded yet',
        columns: [
          { key: 'identity', header: 'Identity', kind: 'stacked' },
          { key: 'studentName', header: 'Student', kind: 'strong' },
          { key: 'classInfo', header: 'Class' },
          { key: 'fatherName', header: 'Father' },
          { key: 'dues', header: 'Due amount', kind: 'money' },
        ],
        rows: dueRows,
      },
    ],
  },

  '/fee-management/fee-report': {
    title: 'Fee Report',
    module: 'Fee Management',
    tabs: [
      {
        id: 'summary',
        label: 'Fee Summary',
        stats: () => [
          { label: 'Total collected', value: formatINR(totalCollected), tone: 'success' },
          { label: 'Receipts', value: String(invoices.length), tone: 'info', icon: Receipt },
          { label: 'Discount given', value: formatINR(invoices.reduce((n, x) => n + x.discount, 0)), tone: 'warning', icon: BadgePercent },
          { label: 'Fine collected', value: formatINR(invoices.reduce((n, x) => n + x.fine, 0)), tone: 'neutral' },
        ],
        columns: [
          { key: 'mode', header: 'Payment mode', kind: 'strong' },
          { key: 'count', header: 'Receipts', kind: 'number' },
          { key: 'amount', header: 'Amount', kind: 'money' },
        ],
        rows: () =>
          PAYMENT_MODES.map((m) => {
            const list = invoices.filter((x) => x.mode === m)
            return { id: m, mode: m, count: list.length, amount: list.reduce((n, x) => n + x.net, 0) }
          }),
      },
      {
        id: 'class',
        label: 'Class Wise Fee Report',
        views: ['By Class', 'By Fee Type'],
        requireFilter: true,
        emptyTitle: 'No report loaded yet',
        filters: [{ key: 'className', label: 'Class', options: CLASSES.map((c) => c.name) }],
        columns: [
          { key: 'className', header: 'Class', kind: 'strong' },
          { key: 'expected', header: 'Expected', kind: 'money' },
          { key: 'paid', header: 'Paid', kind: 'money' },
          { key: 'dues', header: 'Balance', kind: 'money' },
          { key: 'pct', header: 'Collected', kind: 'progress' },
        ],
        rows: () =>
          CLASSES.map((c) => {
            const list = STUDENTS.filter((s) => s.className === c.name)
            const expected = list.reduce((n, s) => n + s.annualFee, 0)
            const paid = list.reduce((n, s) => n + s.paid, 0)
            return { id: c.id, className: c.name, expected, paid, dues: expected - paid, pct: expected ? Math.round((paid / expected) * 100) : 0 }
          }),
      },
    ],
  },

  '/fee-management/fee-invoice': {
    title: 'Fee Invoice / Receipt',
    module: 'Fee Management',
    tabs: [
      {
        id: 'invoice',
        label: 'Fee Invoice',
        views: ['Individual View', 'Summarized By Class', 'Summarized By Date'],
        filters: [{ key: 'mode', label: 'Payment Mode', options: [...PAYMENT_MODES] }, { key: 'status', label: 'Status', options: ['Paid', 'Cancelled'] }],
        columns: [
          srNo,
          { key: 'invoiceNo', header: 'Invoice Number', kind: 'mono' },
          { key: 'classInfo', header: 'Class' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'total', header: 'Total Amount', kind: 'money' },
          { key: 'discount', header: 'Discount', kind: 'money' },
          { key: 'fine', header: 'Fine Amount', kind: 'money' },
          { key: 'net', header: 'Net Paid', kind: 'money' },
          { key: 'mode', header: 'Payment Mode' },
          { key: 'createdBy', header: 'Created By', hidden: true },
          { key: 'collectionOn', header: 'Collection On', kind: 'date' },
          { key: 'status', header: 'Status', kind: 'status' },
          { key: 'item', header: 'Item', hidden: true },
          actions([{ label: 'View / print', icon: Printer, href: '/fee-management/receipt?id={id}' }]),
        ],
        rows: () => numbered(invoices),
        source: receiptsSource,
        rowHref: '/fee-management/receipt?id={id}',
      },
      {
        id: 'requested',
        label: 'Requested Invoice',
        columns: [srNo, { key: 'studentName', header: 'Student Name', kind: 'strong' }, { key: 'classInfo', header: 'Class' }, { key: 'amount', header: 'Amount', kind: 'money' }, { key: 'requestedOn', header: 'Requested On', kind: 'date' }, { key: 'status', header: 'Status', kind: 'status' }, actions([{ label: 'Approve' }, { label: 'Reject', destructive: true }])],
        rows: () => numbered(invoices.slice(0, 6).map((x, i) => ({ ...x, amount: x.total, requestedOn: daysAgo(i), status: 'Requested' }))),
      },
    ],
  },

  '/fee-management/discount': {
    title: 'Discount',
    module: 'Fee Management',
    tabs: [
      {
        id: 'staff',
        label: 'Authorized Staff',
        actions: [{ label: 'Add Staff', icon: UserPlus, form: ADD_DISCOUNT_STAFF }],
        stats: () => [
          { label: 'Primary discount total', value: formatINR(48500), tone: 'primary', icon: BadgePercent },
          { label: 'Extra discount total', value: formatINR(12000), tone: 'info' },
        ],
        columns: [
          { key: 'name', header: 'Staff Name', kind: 'avatar' },
          { key: 'authorized', header: 'Authorized Discount', kind: 'money' },
          { key: 'maxAvg', header: 'Max Avg / Student', kind: 'money' },
          { key: 'given', header: 'Discount Given', kind: 'money' },
          actions(editDelete),
        ],
        rows: () =>
          [STAFF[0]!, STAFF[2]!, STAFF[3]!].map((s, i) => ({
            id: s.id,
            name: { title: s.name, sub: s.designation },
            authorized: [50000, 20000, 15000][i]!,
            maxAvg: [2000, 1000, 750][i]!,
            given: [31500, 9800, 7200][i]!,
          })),
      },
      {
        id: 'limited',
        label: 'Limited Period Discount',
        columns: [srNo, { key: 'name', header: 'Offer', kind: 'strong' }, { key: 'from', header: 'From', kind: 'date' }, { key: 'to', header: 'To', kind: 'date' }, { key: 'value', header: 'Discount' }, { key: 'status', header: 'Status', kind: 'status' }],
        rows: () => numbered([{ id: 'lp-1', name: 'Early bird admission', from: '2026-03-01', to: '2026-04-15', value: '10% on admission fee', status: 'Expired' }, { id: 'lp-2', name: 'Annual fee in one go', from: '2026-04-01', to: '2026-12-31', value: '₹ 500 flat', status: 'Active' }]),
      },
      {
        id: 'by-class',
        label: 'Applied Discount By Class',
        columns: [{ key: 'className', header: 'Class', kind: 'strong' }, { key: 'students', header: 'Students', kind: 'number' }, { key: 'discount', header: 'Discount applied', kind: 'money' }],
        rows: () => CLASSES.map((c, i) => ({ id: c.id, className: c.name, students: (i * 3) % 7, discount: ((i * 3) % 7) * 450 })),
      },
    ],
  },
}

// ------------------------------------------------------------------ Ledger

const COLLECTION_FORM: FormSpec = {
  title: 'Add New Collection',
  size: 'xl',
  steps: [
    {
      title: 'Collection detail & items',
      sections: [
        {
          fields: [
            { name: 'head', label: 'Collection Head', type: 'select', options: COLLECTION_HEADS, required: true },
            { name: 'subHead', label: 'Sub Head', type: 'text', hint: 'Add new after a head is chosen' },
            { name: 'date', label: 'Collection Date', type: 'date', required: true, defaultValue: '2026-12-15' },
            { name: 'payerType', label: 'Paying Person', type: 'radio', options: ['Student', 'Staff', 'Firm'], required: true },
            { name: 'payer', label: 'Search person', type: 'search' },
            { name: 'description', label: 'Description', type: 'textarea', span: 3 },
          ],
        },
        {
          title: 'Items',
          fields: [
            { name: 'uom', label: 'UOM', type: 'select', options: ['Pcs', 'Set', 'Pair', 'Kg'] },
            { name: 'qty', label: 'Qty', type: 'number' },
            { name: 'rate', label: 'Rate', type: 'number' },
            { name: 'discount', label: 'Discount', type: 'number' },
          ],
        },
      ],
    },
    { title: 'Payment', notSpecified: 'Step 2 of a ledger collection was not opened in the reference walk.' },
  ],
}

const expenseForm = (title: string): FormSpec => ({
  title,
  size: 'xl',
  sections: [
    {
      fields: [
        { name: 'head', label: 'Expense Head', type: 'select', options: EXPENSE_HEADS, required: true },
        { name: 'subHead', label: 'Sub Head', type: 'text', hint: 'Add new; needs a head first' },
        { name: 'vehicle', label: 'Vehicle Expense?', type: 'switch' },
        { name: 'recipientType', label: 'Recipient Person', type: 'radio', options: ['Staff', 'Firm'] },
        { name: 'recipient', label: 'Search by name', type: 'search' },
        { name: 'via', label: 'Via / Through Person', type: 'select', options: staffNames },
        { name: 'purpose', label: 'Purpose', type: 'text', span: 2 },
        { name: 'date', label: 'Expense Date', type: 'date', required: true, defaultValue: '2026-12-15' },
        { name: 'amount', label: 'Expended Amount', type: 'number', required: true },
        { name: 'attachment', label: 'Attachment', type: 'file', placeholder: 'Image or PDF, 0.5 MB' },
        { name: 'mode', label: 'Payment mode', type: 'select', options: PAYMENT_MODES, hint: 'Cash needs no extra detail' },
      ],
    },
  ],
})

const collections = Array.from({ length: 30 }, (_, i) => {
  const s = STUDENTS[(i * 13) % STUDENTS.length]!
  return {
    id: `col-${i}`,
    head: rng.pick(COLLECTION_HEADS),
    subHead: rng.pick(['Summer', 'Winter', 'Class 1–5', 'Class 6–12', '—']),
    person: { title: s.name, sub: 'Student' },
    date: daysAgo(rng.int(0, 60)),
    amount: rng.pick([250, 400, 600, 900, 1500]),
    invoiceNo: `COL-2627-${pad(i + 1, 4)}`,
    createdBy: STAFF[2]!.name,
    createdOn: daysAgo(rng.int(0, 60)),
  }
})

const expenses = Array.from({ length: 28 }, (_, i) => ({
  id: `exp-${i}`,
  head: rng.pick(EXPENSE_HEADS),
  recipient: rng.chance(0.5) ? rng.pick(STAFF).name : rng.pick(['City Electricals', 'Shree Fuel Station', 'Om Stationers', 'Ganesh Motors']),
  date: daysAgo(rng.int(0, 80)),
  amount: rng.int(500, 25000),
  purpose: rng.pick(['Monthly bill', 'Bus diesel', 'Repair', 'Office supplies', 'Annual day']),
  mode: rng.pick(PAYMENT_MODES),
  expenseNo: `EXP-2627-${pad(i + 1, 4)}`,
  status: rng.pick(['Completed', 'Completed', 'Requested', 'Approved', 'Rejected']),
  verified: rng.chance(0.7),
}))

export const ledgerScreens: ScreenRegistry = {
  '/ledger-account/collections': {
    title: 'Collections',
    module: 'Ledger / Accounts',
    description: 'Day-to-day money that is not a student fee invoice.',
    actions: [{ label: 'Add New', icon: Plus, form: COLLECTION_FORM }],
    tabs: [
      {
        id: 'list',
        label: 'Collections',
        filters: [{ key: 'head', label: 'Collection Head', options: COLLECTION_HEADS }],
        columns: [
          srNo,
          { key: 'head', header: 'Collection Head', kind: 'strong' },
          { key: 'subHead', header: 'Sub Head' },
          { key: 'person', header: 'Person Name', kind: 'stacked' },
          { key: 'date', header: 'Collection Date', kind: 'date' },
          { key: 'amount', header: 'Amount', kind: 'money' },
          { key: 'invoiceNo', header: 'Invoice Number', kind: 'mono' },
          { key: 'createdBy', header: 'Created By' },
          { key: 'createdOn', header: 'Created On', kind: 'date' },
          actions(withPrint, 'Action'),
        ],
        rows: () => numbered(collections),
      },
    ],
  },

  '/ledger-account/expenses': {
    title: 'Expenses',
    module: 'Ledger / Accounts',
    actions: [
      {
        label: 'Add New',
        icon: Plus,
        choice: {
          title: 'Add Expense',
          options: [
            { label: 'Completed Expense', description: 'Already paid.', icon: Wallet, form: expenseForm('Completed Expense') },
            { label: 'Request Expense', description: 'Raise for approval.', icon: Send, form: expenseForm('Request Expense') },
          ],
        },
      },
    ],
    tabs: [
      {
        id: 'list',
        label: 'Expenses',
        filters: [
          { key: 'head', label: 'Expense Head', options: EXPENSE_HEADS },
          { key: 'status', label: 'Status', options: ['Completed', 'Requested', 'Approved', 'Rejected'] },
        ],
        columns: [
          srNo,
          { key: 'head', header: 'Expense Head', kind: 'strong' },
          { key: 'recipient', header: 'Recipient' },
          { key: 'date', header: 'Expense Date', kind: 'date' },
          { key: 'amount', header: 'Amount', kind: 'money' },
          { key: 'purpose', header: 'Purpose' },
          { key: 'mode', header: 'Payment Mode' },
          { key: 'expenseNo', header: 'Expense No.', kind: 'mono' },
          { key: 'status', header: 'Status', kind: 'status' },
          { key: 'verified', header: 'Payment Verified?', kind: 'bool' },
          actions([...viewEdit, { label: 'Approve' }, { label: 'Reject', destructive: true }], 'Action'),
        ],
        rows: () => numbered(expenses),
      },
    ],
  },

  '/ledger-account/ledger-report': {
    title: 'Ledger Report',
    module: 'Ledger / Accounts',
    stats: () => [
      { label: 'Total Collection', value: formatINR(collections.reduce((n, c) => n + c.amount, 0) + totalCollected), tone: 'success', icon: TrendingUp },
      { label: 'Total Expenses', value: formatINR(expenses.reduce((n, c) => n + c.amount, 0)), tone: 'danger', icon: TrendingDown },
    ],
    tabs: [
      {
        id: 'cve',
        label: 'Collection vs Expense',
        views: ['Cards', 'Charts'],
        actions: [
          { label: 'Add collection head', icon: Plus, variant: 'outline', form: { title: 'Add collection head', sections: [{ fields: [{ name: 'name', label: 'Head name', type: 'text', required: true, span: 2 }] }] } },
          { label: 'Add expense head', icon: Plus, variant: 'outline', form: { title: 'Add expense head', sections: [{ fields: [{ name: 'name', label: 'Head name', type: 'text', required: true, span: 2 }] }] } },
        ],
        columns: [{ key: 'head', header: 'Head', kind: 'strong' }, { key: 'type', header: 'Type', kind: 'status' }, { key: 'amount', header: 'Amount', kind: 'money' }, actions([{ label: 'Delete head', destructive: true }])],
        rows: () => [
          ...COLLECTION_HEADS.map((h) => ({ id: `ch-${h}`, head: h, type: 'Collection', amount: collections.filter((c) => c.head === h).reduce((n, c) => n + c.amount, 0) })),
          ...EXPENSE_HEADS.map((h) => ({ id: `eh-${h}`, head: h, type: 'Expense', amount: expenses.filter((c) => c.head === h).reduce((n, c) => n + c.amount, 0) })),
        ],
      },
      {
        id: 'transfer',
        label: 'Internal Transfer',
        columns: [srNo, { key: 'date', header: 'Date', kind: 'date' }, { key: 'from', header: 'From' }, { key: 'to', header: 'To' }, { key: 'amount', header: 'Amount', kind: 'money' }, { key: 'note', header: 'Note' }],
        rows: () => numbered([{ id: 'it-1', date: daysAgo(4), from: 'Cash', to: 'Bank', amount: 85000, note: 'Weekly deposit' }, { id: 'it-2', date: daysAgo(11), from: 'Cash', to: 'Bank', amount: 64000, note: 'Weekly deposit' }]),
      },
    ],
  },
}

export { invoices, collections, expenses, totalCollected }
