import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { AttachmentMeta, BatchDetail, Channel } from './communication'
import { useApiScope } from './scope'

export const PAY_MODES = ['Cash', 'UPI', 'NEFT', 'Cheque', 'Card'] as const
export type EntryKind = 'Income' | 'Expense'

export interface Concession {
  id: string
  studentId: string
  studentName: string
  admissionNo: string | null
  classLabel: string | null
  feeTypeId: string
  feeType: string
  kind: 'Percent' | 'Amount'
  value: number
  fromMonth: string
  untilMonth: string | null
  reason: string
  approvedByName: string
  note: string | null
  saving: number
  createdAt: string
}
export interface ConcessionInput {
  studentId: string
  feeTypeId: string
  kind: 'Percent' | 'Amount'
  value: number
  fromMonth: string
  untilMonth: string | null
  reason: string
  approvedByName: string
  note: string | null
}

export interface DueSlipLine {
  label: string
  month: string | null
  monthLabel: string | null
  amount: number
  concession: number
  paid: number
  discount: number
  fine: number
  due: number
}
export interface DueSlip {
  studentId: string
  name: string
  admissionNo: string
  rollNo: number | null
  classLabel: string
  fatherName: string | null
  mobile: string | null
  lines: DueSlipLine[]
  fine: number
  total: number
  credit: number
  payable: number
}
export interface DueSlips {
  upto: string
  uptoLabel: string
  issuedOn: string
  count: number
  total: number
  slips: DueSlip[]
}

export interface KeyAmount {
  key: string
  amount: number
}
export interface FeeReport {
  from: string
  to: string
  receipts: number
  total: number
  discount: number
  fine: number
  byDay: KeyAmount[]
  byMode: KeyAmount[]
  byHead: KeyAmount[]
  session: { annual: number; paid: number; dues: number }
  byClass: Array<{ classId: string; classLabel: string; students: number; annual: number; paid: number; dues: number; defaulters: number; collected: number; receipts: number }>
  byCollector: Array<{ name: string; total: number; receipts: number }>
}

export interface DiscountReport {
  from: string
  to: string
  totals: { given: number; advance: number; fineWaived: number; concessions: number; concessionStudents: number }
  byPerson: Array<{ name: string; given: number; fineWaived: number; receipts: number }>
  items: Array<{ receiptId: string; receiptNo: string; paidOn: string; studentId: string; studentName: string; classLabel: string | null; given: number; advance: number; fineWaived: number; reason: string | null; heads: string; collectedBy: string }>
}

export interface ReminderInput {
  channel: Channel
  classIds: string[]
  minDue: number
  studentIds: string[]
  body: string
}
export interface ReminderPreview {
  audienceLabel: string
  total: number
  students: number
  sample: Array<{ toName: string; mobile: string; body: string }>
  sms: { unicode: boolean; length: number; parts: number } | null
  provider: string | null
  tooMany: boolean
}

export interface AccountHead {
  id: string
  kind: EntryKind
  name: string
  active: boolean
  entries: number
}
export interface LedgerEntry {
  id: string
  entryNo: string
  kind: EntryKind
  date: string
  headId: string
  head: string
  amount: number
  mode: string
  party: string | null
  reference: string | null
  note: string | null
  attachments: AttachmentMeta[]
  status: 'Active' | 'Cancelled'
  cancelReason: string | null
  createdByName: string
  createdAt: string
}
export interface EntryInput {
  kind: EntryKind
  date: string
  headId: string
  amount: number
  mode: string
  party: string | null
  reference: string | null
  note: string | null
  attachmentIds: string[]
}
export interface Flow {
  source: 'Fee' | 'Refund' | 'Salary' | 'Income' | 'Expense'
  id: string
  date: string
  no: string
  head: string
  party: string | null
  mode: string
  inflow: number
  outflow: number
}
export interface CashBank {
  cash: number
  bank: number
}
export interface DayBook {
  date: string
  opening: CashBank
  received: CashBank & { total: number }
  paid: CashBank & { total: number }
  closing: CashBank
  rows: Flow[]
}
export interface LedgerReport {
  from: string
  to: string
  income: Array<{ head: string; amount: number }>
  expense: Array<{ head: string; amount: number }>
  inflow: number
  outflow: number
  net: number
  opening: CashBank
  closing: CashBank
  byMonth: Array<{ month: string; inflow: number; outflow: number; net: number }>
}

const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null).map(([k, v]) => [k, String(v)]))

export function useConcessions(filter: { studentId?: string; classId?: string } = {}) {
  const { scope, enabled } = useApiScope()
  const q = clean(filter)
  return useQuery({ queryKey: [...scope, 'fees', 'concessions', q], queryFn: () => api.get<Concession[]>('/fees/concessions', q), enabled })
}

export function useDueSlips(filter: { classId?: string; section?: string; upto?: string; minDue?: number; studentIds?: string }, on = true) {
  const { scope, enabled } = useApiScope()
  const q = clean(filter)
  return useQuery({ queryKey: [...scope, 'fees', 'due-slips', q], queryFn: () => api.get<DueSlips>('/fees/due-slips', q), enabled: enabled && on, retry: false })
}

export function useFeeReport(from: string, to: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'fees', 'report', from, to], queryFn: () => api.get<FeeReport>('/fees/reports/summary', { from, to }), enabled: enabled && !!from && !!to && from <= to, retry: false })
}

export function useDiscountReport(from: string, to: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'fees', 'discounts', from, to], queryFn: () => api.get<DiscountReport>('/fees/reports/discounts', { from, to }), enabled: enabled && !!from && !!to && from <= to, retry: false })
}

export function useFeeDeskMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => void qc.invalidateQueries({ queryKey: [...scope, 'fees'] })
  return {
    addConcession: useMutation({ mutationFn: (b: ConcessionInput) => api.post<Concession>('/fees/concessions', b), onSuccess: done }),
    endConcession: useMutation({ mutationFn: ({ id, untilMonth }: { id: string; untilMonth: string | null }) => api.post(`/fees/concessions/${id}/end`, { untilMonth }), onSuccess: done }),
    previewReminder: useMutation({ mutationFn: (b: ReminderInput) => api.post<ReminderPreview>('/fees/reminders/preview', b) }),
    sendReminder: useMutation({ mutationFn: (b: ReminderInput) => api.post<BatchDetail>('/fees/reminders', b), onSuccess: () => void qc.invalidateQueries({ queryKey: [...scope, 'messaging'] }) }),
  }
}

export function useHeads() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'accounts', 'heads'], queryFn: () => api.get<AccountHead[]>('/accounts/heads'), enabled })
}

export function useEntries(filter: { kind?: EntryKind; from?: string; to?: string; headId?: string; cancelled?: boolean }) {
  const { scope, enabled } = useApiScope()
  const q = clean(filter)
  return useQuery({ queryKey: [...scope, 'accounts', 'entries', q], queryFn: () => api.get<{ items: LedgerEntry[]; total: number }>('/accounts/entries', q), enabled, retry: false })
}

export function useOpening() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'accounts', 'opening'], queryFn: () => api.get<CashBank & { set: boolean }>('/accounts/opening'), enabled })
}

export function useDayBook(date: string, on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'accounts', 'day-book', date], queryFn: () => api.get<DayBook>('/accounts/day-book', { date }), enabled: enabled && on && !!date, retry: false })
}

export function useLedger(from: string, to: string, on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'accounts', 'ledger', from, to], queryFn: () => api.get<LedgerReport>('/accounts/ledger', { from, to }), enabled: enabled && on && !!from && !!to && from <= to, retry: false })
}

export function useBooksMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => void qc.invalidateQueries({ queryKey: [...scope, 'accounts'] })
  return {
    addHead: useMutation({ mutationFn: (b: { kind: EntryKind; name: string }) => api.post<AccountHead>('/accounts/heads', b), onSuccess: done }),
    defaultHeads: useMutation({ mutationFn: () => api.post<AccountHead[]>('/accounts/heads/defaults', {}), onSuccess: done }),
    updateHead: useMutation({ mutationFn: ({ id, ...b }: { id: string; name?: string; active?: boolean }) => api.patch<AccountHead>(`/accounts/heads/${id}`, b), onSuccess: done }),
    addEntry: useMutation({ mutationFn: (b: EntryInput) => api.post<LedgerEntry>('/accounts/entries', b), onSuccess: done }),
    cancelEntry: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post<LedgerEntry>(`/accounts/entries/${id}/cancel`, { reason }), onSuccess: done }),
    setOpening: useMutation({ mutationFn: (b: CashBank) => api.put<CashBank>('/accounts/opening', b), onSuccess: done }),
  }
}

/** Downloads rows as a CSV file (opens in Excel). */
export function downloadCsv(name: string, header: string[], rows: Array<Array<string | number | null | undefined>>) {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v)
    // Guard against spreadsheet formulas in text cells.
    const safe = /^[=+\-@]/.test(s) && typeof v !== 'number' ? `'${s}` : s
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
