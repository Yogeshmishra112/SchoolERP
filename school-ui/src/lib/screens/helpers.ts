import { Eye, Pencil, Printer, Trash2 } from 'lucide-react'
import { CLASS_STREAM_OPTIONS, CLASSES, GENDERS, SOCIAL_CATEGORIES, STAFF, STUDENTS, type DemoStudent } from '@/lib/mock/data'
import type { ColumnSpec, FilterSpec, Row, RowAction } from './types'

export const srNo: ColumnSpec = { key: 'sr', header: 'Sr.No', kind: 'muted' }

export const viewEdit: RowAction[] = [
  { label: 'View', icon: Eye },
  { label: 'Edit', icon: Pencil },
]
export const viewEditDelete: RowAction[] = [...viewEdit, { label: 'Delete', icon: Trash2, destructive: true }]
export const editDelete: RowAction[] = [
  { label: 'Edit', icon: Pencil },
  { label: 'Delete', icon: Trash2, destructive: true },
]
export const withPrint: RowAction[] = [{ label: 'Print', icon: Printer }, ...viewEditDelete]

export function actions(list: RowAction[] = viewEdit, header = 'Actions'): ColumnSpec {
  return { key: '_actions', header, kind: 'actions', actions: list }
}

export const classFilters: FilterSpec[] = [
  { key: 'className', label: 'Class', options: CLASSES.map((c) => c.name) },
  { key: 'section', label: 'Section', options: ['A', 'B'] },
]

export const studentFilters: FilterSpec[] = [
  ...classFilters,
  { key: 'gender', label: 'Gender', options: [...GENDERS] },
  { key: 'category', label: 'Category', options: [...SOCIAL_CATEGORIES] },
]

export const classStreamOptions = CLASS_STREAM_OPTIONS
export const staffNames = STAFF.map((s) => s.name)

/** Numbers rows 1..n into `sr` and guarantees an id. */
export function numbered<T extends object>(items: T[], prefix = 'r'): Row[] {
  return items.map((item, i) => ({ id: ((item as { id?: string }).id) ?? `${prefix}-${i}`, sr: i + 1, ...item }) as Row)
}

/** Common student row shape used by many lists. */
export function studentRow(s: DemoStudent): Row {
  return {
    id: s.id,
    rollNo: s.rollNo,
    identity: { title: s.admissionNo, sub: `SR ${s.srNo}` },
    regNo: s.regNo,
    apaarId: s.apaarId || '—',
    name: { title: s.name, sub: s.classLabel },
    studentName: s.name,
    fatherName: s.fatherName,
    gender: s.gender,
    category: s.category,
    admissionDate: s.admissionDate,
    className: s.className,
    section: s.section,
    classInfo: s.classLabel,
    mobile: s.mobile,
    transportNo: s.transport?.vehicle ?? '—',
    transportFee: s.transport?.fee ?? 0,
    dues: s.dues,
  }
}

export const activeStudents = () => STUDENTS.filter((s) => s.status === 'Active')
