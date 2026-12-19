import { BadgeIndianRupee, GraduationCap, UserCheck, UserRound, Users, UsersRound } from 'lucide-react'
import { api, type Page } from '@/lib/api/client'
import { formatINR } from '@/lib/format'
import type { DemoStudent } from '@/lib/mock/data'
import { profileCompleteness } from '@/lib/students/completeness'
import { studentRow } from './helpers'
import type { FilterSpec, Row, RowSource, ServerQuery, StatSpec } from './types'

/**
 * Registry tabs backed by school-api. Each source turns the grid's search, filters and page into
 * one API call and maps the items to the row shape the tab's columns already expect.
 */

export interface ApiClass {
  id: string
  name: string
  stream: string
  sections: string[]
  sortOrder: number
}

export const classLabel = (c: Pick<ApiClass, 'name' | 'stream'>) => `${c.name}-${c.stream}`

export async function fetchClasses(): Promise<ApiClass[]> {
  const page = await api.get<Page<ApiClass>>('/classes', { pageSize: 100 })
  return [...page.items].sort((a, b) => a.sortOrder - b.sortOrder)
}

async function classFilter(): Promise<FilterSpec[]> {
  const classes = await fetchClasses()
  const sections = [...new Set(classes.flatMap((c) => c.sections))].sort()
  return [
    { key: 'classId', label: 'Class', options: classes.map(classLabel), values: classes.map((c) => c.id) },
    { key: 'section', label: 'Section', options: sections },
  ]
}

const pageQuery = (q: ServerQuery, extra: Record<string, string | undefined> = {}) => ({
  q: q.q || undefined,
  page: q.page,
  pageSize: q.pageSize,
  sort: q.sort,
  order: q.sort ? q.order : undefined,
  ...q.filters,
  ...extra,
})

const withSr = (rows: Row[], q: ServerQuery) => rows.map((r, i) => ({ ...r, sr: (q.page - 1) * q.pageSize + i + 1 }))

// ---- students ---------------------------------------------------------------------------------

type ApiStudent = DemoStudent & { classId: string | null; annualFee: number; paid: number; dues: number }

function loadStudents(extra: Record<string, string | undefined> = {}, map: (s: ApiStudent) => Row = (s) => studentRow(s)) {
  return async (q: ServerQuery) => {
    const page = await api.get<Page<ApiStudent>>('/students', pageQuery(q, extra))
    return { rows: withSr(page.items.map(map), q), total: page.total }
  }
}

interface StudentStats {
  total: number
  active: number
  male: number
  female: number
}

/** What the students API can sort by (see students.service list). */
const STUDENT_SORTS = { rollNo: 'roll', identity: 'admissionNo', admissionNo: 'admissionNo', name: 'name', admissionDate: 'admissionDate', classInfo: 'class', className: 'class' }

export const studentsSource: RowSource = {
  key: 'students',
  sorts: STUDENT_SORTS,
  load: loadStudents({ status: 'Active', withFees: 'false' }),
  filters: async () => [
    ...(await classFilter()),
    { key: 'gender', label: 'Gender', options: ['Male', 'Female', 'Other'] },
  ],
  stats: async (): Promise<StatSpec[]> => {
    const s = await api.get<StudentStats>('/students/stats')
    return [
      { label: 'Total students', value: String(s.total), icon: Users, tone: 'primary' },
      { label: 'Active', value: String(s.active), icon: UserCheck, tone: 'success' },
      { label: 'Boys', value: String(s.male), icon: UserRound, tone: 'info' },
      { label: 'Girls', value: String(s.female), icon: UserRound, tone: 'info' },
    ]
  },
}

export const inactiveStudentsSource: RowSource = {
  key: 'students-inactive',
  sorts: STUDENT_SORTS,
  load: async (q) => {
    const [suspended, inactive] = await Promise.all(['Suspended', 'InActive'].map((status) => api.get<Page<ApiStudent>>('/students', pageQuery(q, { status, withFees: 'false' }))))
    const items = [...suspended!.items, ...inactive!.items].map((s) => ({ ...studentRow(s), status: s.status }))
    return { rows: withSr(items, q), total: suspended!.total + inactive!.total }
  },
  filters: classFilter,
}

/** Collect Fee: active students with their dues; Collect opens the collection screen. */
export const feeStudentsSource: RowSource = {
  key: 'fee-students',
  sorts: STUDENT_SORTS,
  load: loadStudents({ status: 'Active' }),
  filters: classFilter,
}

/** Due List: one class at a time (the spec loads nothing until a filter is applied). */
export const dueListSource: RowSource = {
  key: 'due-list',
  sorts: STUDENT_SORTS,
  load: loadStudents({ status: 'Active' }, (s) => ({
    ...studentRow(s),
    classInfo: s.classLabel,
    annual: s.annualFee,
    paid: s.paid,
    tillMonth: s.dues,
    dues: s.dues,
  })),
  filters: classFilter,
}

// ---- staff ------------------------------------------------------------------------------------

interface ApiStaff {
  id: string
  empCode: string
  name: string
  gender: string | null
  primaryRole: string
  designation: string
  department: string
  mobile: string
  email: string | null
  employmentType: string | null
  paymentMode: string | null
  active: boolean
  hasLogin: boolean
}

const PRIMARY_ROLES = ['Principal', 'Teacher', 'Receptionist', 'Accountant', 'HR', 'Other-Staff']

function staffSource(active: boolean): RowSource {
  return {
    sorts: { empCode: 'empCode', name: 'name', joiningDate: 'joiningDate' },
    key: `staff-${active}`,
    load: async (q) => {
      const page = await api.get<Page<ApiStaff>>('/staff', pageQuery(q, { active: String(active) }))
      return {
        rows: withSr(
          page.items.map((s) => ({
            id: s.id,
            role: s.primaryRole || '—',
            empCode: s.empCode,
            name: { title: s.name, sub: s.employmentType ?? '' },
            designation: s.designation,
            department: s.department,
            contact: { title: s.mobile, sub: s.email ?? '' },
            gender: s.gender ?? '—',
            paymentMode: s.paymentMode ?? '—',
            login: s.hasLogin,
          })),
          q,
        ),
        total: page.total,
      }
    },
    filters: async () => {
      const departments = await api.get<Page<{ id: string; name: string }>>('/departments', { pageSize: 100 })
      return [
        { key: 'primaryRole', label: 'Primary Role', options: PRIMARY_ROLES },
        { key: 'departmentId', label: 'Department', options: departments.items.map((d) => d.name), values: departments.items.map((d) => d.id) },
      ]
    },
  }
}

export const activeStaffSource = staffSource(true)
export const inactiveStaffSource = staffSource(false)

// ---- enquiries --------------------------------------------------------------------------------

interface ApiEnquiry {
  id: string
  enquiryNo: string
  enquiryDate: string
  classLabel: string
  source: string | null
  nextFollowUp: string | null
  name: string
  gender: string | null
  mobile: string | null
  email: string | null
  fatherName: string | null
  status: string
  probability: number | null
}

export const enquiriesSource: RowSource = {
  sorts: { source: 'date', followUp: 'followUp', student: 'name' },
  key: 'enquiries',
  load: async (q) => {
    const page = await api.get<Page<ApiEnquiry>>('/enquiries', pageQuery(q))
    return {
      rows: withSr(
        page.items.map((e) => ({
          id: e.id,
          source: { title: e.source ?? 'Walk-in', sub: e.enquiryDate },
          number: e.enquiryNo,
          student: { title: e.name, sub: e.classLabel || '—' },
          mobile: { title: e.mobile ?? '—', sub: e.fatherName ?? '' },
          tags: e.probability !== null ? [`${e.probability}% likely`] : [],
          status: e.status,
          followUp: e.nextFollowUp,
          followups: 0,
          counselor: '—',
        })),
        q,
      ),
      total: page.total,
    }
  },
  filters: async () => [{ key: 'status', label: 'Status', options: ['Open', 'Follow Up', 'Converted', 'Closed'] }],
  stats: async () => {
    const s = await api.get<{ total: number; byStatus: Record<string, number>; followUpsDue: number; thisWeek: number }>('/enquiries/stats')
    return [
      { label: 'Total enquiries', value: String(s.total), icon: UsersRound, tone: 'primary' },
      { label: 'Open', value: String((s.byStatus.Open ?? 0) + (s.byStatus['Follow Up'] ?? 0)), icon: Users, tone: 'info' },
      { label: 'Follow-ups due', value: String(s.followUpsDue), icon: Users, tone: 'warning' },
      { label: 'Converted', value: String(s.byStatus.Converted ?? 0), icon: GraduationCap, tone: 'success' },
      { label: 'This week', value: String(s.thisWeek), icon: Users, tone: 'neutral' },
    ]
  },
}

// ---- receipts ---------------------------------------------------------------------------------

/** What a receipt did, for the parent: dues before and after, advance credit, where the money went. */
export interface ReceiptSummary {
  received: number
  dueBefore: number
  dueAfter: number
  creditBefore: number
  creditUsed: number
  creditAdded: number
  creditAfter: number
  paidTill: string | null
  nextDueMonth: string | null
  nextDueAmount: number
  autoDiscount: number
  fineWaived: number
  waiverReason: string | null
}

export interface ApiReceipt {
  id: string
  receiptNo: string
  studentId: string
  studentName?: string
  admissionNo?: string
  classLabel?: string
  paidOn: string
  mode: string
  reference: string | null
  lines: Array<{ structureId: string; label: string; month: string | null; amount: number; discount: number; fine: number; paid: number; autoDiscount?: number; fineWaived?: number }>
  gross: number
  discount: number
  fine: number
  /** What the parent handed over. */
  total: number
  creditUsed?: number
  creditAdded?: number
  summary?: Partial<ReceiptSummary>
  status: 'Paid' | 'Cancelled' | 'Bounced'
  remarks: string | null
  createdAt: string
}

export const receiptsSource: RowSource = {
  sorts: { collectionOn: 'date', total: 'total' },
  key: 'receipts',
  load: async (q) => {
    const page = await api.get<Page<ApiReceipt>>('/fees/receipts', pageQuery(q))
    return {
      rows: withSr(
        page.items.map((r) => ({
          id: r.id,
          invoiceNo: r.receiptNo,
          classInfo: r.classLabel ?? '',
          studentName: r.studentName ?? '',
          total: r.gross,
          discount: r.discount,
          fine: r.fine,
          net: r.total,
          mode: r.mode,
          collectionOn: r.paidOn,
          status: r.status,
          item: r.lines.map((l) => l.label).join(', '),
        })),
        q,
      ),
      total: page.total,
    }
  },
  filters: async () => [{ key: 'mode', label: 'Payment Mode', options: ['Cash', 'UPI', 'NEFT', 'Cheque', 'Card'] }],
  stats: async () => {
    const today = new Date().toISOString().slice(0, 10)
    const monthStart = `${today.slice(0, 7)}-01`
    const r = await api.get<{ total: number; receipts: number }>('/fees/reports/collection', { from: monthStart, to: today })
    return [
      { label: 'Collected this month', value: formatINR(r.total), icon: BadgeIndianRupee, tone: 'success' },
      { label: 'Receipts this month', value: String(r.receipts), icon: BadgeIndianRupee, tone: 'info' },
    ]
  },
}

// ---- student report ---------------------------------------------------------------------------

interface StudentReport {
  total: number
  newAdmissions: number
  verified: number
  notVerified: number
  byStatus: Record<string, number>
  sections: Array<{ classId: string; label: string; section: string; male: number; female: number; other: number; newCount: number; oldCount: number; total: number }>
}

type ReportStudent = ApiStudent & { verified: boolean; firstAdmissionDate: string | null; sessions?: string[] }

const reportFilters = async (): Promise<FilterSpec[]> => [
  ...(await classFilter()),
  { key: 'status', label: 'Status', options: ['Active', 'Suspended', 'InActive', 'Left'] },
  { key: 'verified', label: 'Profile', options: ['Verified', 'Not verified'], values: ['true', 'false'] },
  { key: 'studentType', label: 'Student type', options: ['New Student', 'Old Student'] },
  { key: 'gender', label: 'Gender', options: ['Male', 'Female', 'Other'] },
]

/** Student Report › Table View: every student of the session, any status, with the sessions they studied in. */
export const studentReportSource: RowSource = {
  sorts: STUDENT_SORTS,
  key: 'student-report',
  load: loadStudents({ withFees: 'false', withSessions: 'true' }, (s) => {
    const r = s as ReportStudent
    return {
      ...studentRow(s),
      firstAdmission: r.firstAdmissionDate ?? s.admissionDate,
      verification: r.verified ? 'Verified' : 'Not Verified',
      status: s.status,
      sessions: r.sessions ?? [],
    }
  }),
  filters: reportFilters,
  stats: async (): Promise<StatSpec[]> => {
    const r = await api.get<StudentReport>('/students/report')
    return [
      { label: 'Students this session', value: String(r.total), tone: 'primary', icon: Users, hint: `${r.byStatus.Active ?? 0} active · ${r.byStatus.Suspended ?? 0} suspended · ${(r.byStatus.InActive ?? 0) + (r.byStatus.Left ?? 0)} inactive or left` },
      { label: 'New admissions', value: String(r.newAdmissions), tone: 'success', icon: UserRound },
      { label: 'Profiles verified', value: String(r.verified), tone: 'info', icon: UserCheck },
      { label: 'Not verified', value: String(r.notVerified), tone: 'warning' },
    ]
  },
}

/** Student Report › Summary: active students per class and section, with a total row. */
export const classSummarySource: RowSource = {
  key: 'student-class-summary',
  load: async (q) => {
    const r = await api.get<StudentReport>('/students/report')
    const term = q.q.toLowerCase()
    const rows: Row[] = r.sections
      .filter((s) => !term || `${s.label} ${s.section}`.toLowerCase().includes(term))
      .map((s) => ({ id: `${s.classId}-${s.section}`, className: `${s.label} ${s.section}`, boys: s.male, girls: s.female, other: s.other, newCount: s.newCount, oldCount: s.oldCount, total: s.total }))
    const sum = (k: string) => rows.reduce((a, x) => a + Number(x[k] ?? 0), 0)
    const page = rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize)
    if (rows.length) page.push({ id: 'total', className: 'All classes', boys: sum('boys'), girls: sum('girls'), other: sum('other'), newCount: sum('newCount'), oldCount: sum('oldCount'), total: sum('total') })
    return { rows: page, total: rows.length }
  },
}

/** Student Report › Deleted Students: records deleted by mistake can be restored. */
export const deletedStudentsSource: RowSource = {
  key: 'students-deleted',
  load: async (q) => {
    const page = await api.get<Page<{ id: string; name: string; admissionNo: string; fatherName: string; mobile: string; classLabel: string; deletedAt: string }>>('/students/deleted', {
      q: q.q || undefined,
      page: q.page,
      pageSize: q.pageSize,
    })
    return {
      rows: page.items.map((s) => ({ id: s.id, identity: { title: s.admissionNo }, studentName: s.name, classInfo: s.classLabel, fatherName: s.fatherName, mobile: s.mobile, deletedOn: s.deletedAt.slice(0, 10) })),
      total: page.total,
    }
  },
}

/** Student Report › Profile Status: how complete each active profile is, and what is missing. */
export const profileStatusSource: RowSource = {
  key: 'student-profile-status',
  load: loadStudents({ status: 'Active', withFees: 'false' }, (s) => {
    const c = profileCompleteness(s as unknown as Parameters<typeof profileCompleteness>[0])
    return {
      ...studentRow(s),
      completion: c.percent,
      missing: c.missing.length ? c.missing.join(', ') : 'Nothing',
      verification: (s as ReportStudent).verified ? 'Verified' : 'Not Verified',
    }
  }),
  filters: async () => [...(await classFilter()), { key: 'verified', label: 'Profile', options: ['Verified', 'Not verified'], values: ['true', 'false'] }],
}
