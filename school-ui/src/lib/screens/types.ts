import type { LucideIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import type { Tone } from '@/components/shared/status-badge'

/**
 * Config-driven list screens. Each sidebar page is a ScreenConfig in
 * lib/screens/<module>.ts: its tabs, columns, mock rows and the forms behind
 * its buttons — all taken from docs/feature-notes.md. When an API module lands,
 * `rows` is replaced by a React Query hook; the screen itself does not change.
 */

export type Row = { id: string } & Record<string, unknown>

/** A two-line cell: `{ title, sub }`. */
export interface Stacked {
  title: string
  sub?: string
}

export type CellKind =
  | 'text'
  | 'strong'
  | 'muted'
  | 'mono'
  | 'number'
  | 'money'
  | 'date'
  | 'status'
  | 'stacked'
  | 'tags'
  | 'bool'
  | 'avatar'
  | 'progress'
  | 'actions'

export interface RowAction {
  label: string
  icon?: LucideIcon
  /** Route template, `{id}` and other `{field}` tokens are filled from the row. */
  href?: string
  toast?: string
  destructive?: boolean
  /** Calls the API for this row; the returned text is shown as a success toast, then the list reloads. */
  run?: (row: Row) => Promise<string | void>
  /** Asks first (for run actions). */
  confirm?: { title: string; description: string }
  /** Shown only for rows where this is true. */
  when?: (row: Row) => boolean
  /** Handles the click in the page itself (set by the list screen, e.g. to open the side panel). */
  onClick?: (row: Row) => void
}

export interface ColumnSpec {
  key: string
  header: string
  kind?: CellKind
  align?: 'left' | 'right' | 'center'
  /** Hidden by default; the user can show it from Column options. */
  hidden?: boolean
  /** Makes the cell a link; route template like `/student-management/students/{id}`. */
  href?: string
  actions?: RowAction[]
}

export interface FilterSpec {
  key: string
  label: string
  options: string[]
  /** API values for each option (e.g. class ids), sent to a RowSource instead of the label. */
  values?: string[]
}

/** What a server-backed grid asks for: one page, already searched and filtered by the API. */
export interface ServerQuery {
  q: string
  page: number
  pageSize: number
  filters: Record<string, string>
  /** API sort key and direction, when the user clicked a column header. */
  sort?: string
  order?: 'asc' | 'desc'
}

export interface ServerPage {
  rows: Row[]
  total: number
}

/**
 * Rows that come from school-api instead of mock data. The grid pages, searches and filters on
 * the server, so a school with thousands of students never ships them all to the browser.
 */
export interface RowSource {
  /** Cache key; unique per list. */
  key: string
  load: (query: ServerQuery) => Promise<ServerPage>
  /** Filters whose options come from the API (classes, departments…). Replaces the tab's filters. */
  filters?: () => Promise<FilterSpec[]>
  /** Stat tiles above the list. */
  stats?: () => Promise<StatSpec[]>
  /** Columns the API can sort by: column key → the API's `sort` value. Other columns are not sortable in server mode. */
  sorts?: Record<string, string>
}

export interface StatSpec {
  label: string
  value: string
  tone?: Tone
  icon?: LucideIcon
  hint?: string
}

export type FieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'number'
  | 'date'
  | 'time'
  | 'select'
  | 'textarea'
  | 'checkbox'
  | 'checkboxes'
  | 'radio'
  | 'file'
  | 'switch'
  | 'search'

export interface FieldSpec {
  name: string
  label: string
  type: FieldType
  options?: readonly string[]
  required?: boolean
  placeholder?: string
  hint?: string
  /** Grid span out of 3 columns on wide screens (default 1). */
  span?: 1 | 2 | 3
  defaultValue?: string
}

export interface FormSection {
  title?: string
  description?: string
  fields: FieldSpec[]
  /** A static table inside the section (e.g. relaxation rows in fee structure). */
  table?: { columns: string[]; rows: string[][] }
}

export interface FormSpec {
  title: string
  description?: string
  submitLabel?: string
  secondaryLabel?: string
  /** Wizard steps; sections carry a `step` index via `stepSections`. */
  steps?: { title: string; sections?: FormSection[]; notSpecified?: string }[]
  sections?: FormSection[]
  size?: 'md' | 'lg' | 'xl'
  successMessage?: string
}

export interface ChoiceSpec {
  title: string
  description?: string
  options: { label: string; description: string; icon?: LucideIcon; href?: string; form?: FormSpec; toast?: string }[]
}

export interface ActionSpec {
  label: string
  icon?: LucideIcon
  variant?: 'default' | 'outline'
  href?: string
  form?: FormSpec
  choice?: ChoiceSpec
  toast?: string
}

export interface CardSpec {
  title: string
  description: string
  icon?: LucideIcon
  action?: ActionSpec
  meta?: string
}

export interface TabSpec {
  id: string
  label: string
  columns?: ColumnSpec[]
  rows?: () => Row[]
  /** Server-backed rows; when set, the mock rows and stats are ignored. */
  source?: RowSource
  filters?: FilterSpec[]
  /** Rows stay hidden until a filter is applied (spec: "No dues loaded yet"). */
  requireFilter?: boolean
  emptyTitle?: string
  emptyText?: string
  stats?: () => StatSpec[]
  /** Visual sub-views (e.g. Summarized / Grouped / Individual). */
  views?: string[]
  actions?: ActionSpec[]
  cards?: CardSpec[]
  notSpecified?: string
  note?: string
  searchPlaceholder?: string
  selectable?: boolean
  /** Opens this route when a row is clicked. */
  rowHref?: string
  /**
   * On wide screens (1920 px and up) a row click opens this beside the list instead of going to `rowHref`.
   * The open row's id is kept in the URL as `?<param>=id`, so the panel survives a reload.
   */
  detail?: { param: string; title: string; component: ComponentType<{ id: string }> }
}

export interface ScreenConfig {
  title: string
  description?: string
  module: string
  actions?: ActionSpec[]
  tabs: TabSpec[]
  /** Active session / All sessions toggle. */
  sessionScope?: boolean
  dateFilter?: boolean
  stats?: () => StatSpec[]
}

export type ScreenRegistry = Record<string, ScreenConfig>
