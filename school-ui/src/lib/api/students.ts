'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DemoStudent } from '@/lib/mock/data'
import type { ApiReceipt } from '@/lib/screens/sources'
import { api, type Page } from './client'
import { useApiScope } from './scope'

/** The API's student shape (DemoStudent plus fee totals and the raw jsonb blocks). */
export type ApiStudent = Omit<DemoStudent, 'attendance' | 'rollNo'> & {
  rollNo: number | null
  classId: string | null
  stream: string
  annualFee: number
  paid: number
  dues: number
  previousSchool: Record<string, unknown>
  documents: string[]
  firstAdmissionDate: string | null
  middleName: string | null
  email: string | null
  /** First billed month this session for a mid-session admission billed from its month; null = whole session. */
  feeStartMonth: string | null
  addressDetail: Address
  /** Parent and guardian details; Aadhaar comes masked (XXXX-XXXX-1234). */
  parents: Record<string, string | number | null | undefined>
  medical: Medical
  hostel: Hostel | null
  /** Photos the student has, as "kind:version" (e.g. "student:1765880000000"). */
  photos: string[]
  /** When transport was used and at what monthly fee; until null = still using. "0000-01" = from the start. */
  transportPeriods: TransportPeriod[]
  /** Only on the detail call. */
  subjects?: Array<{ name: string; code: string | null; type: string }>
  caste: string | null
  createdAt: string
  updatedAt: string
}

export interface TransportPeriod {
  from: string
  until: string | null
  fee: number
}

export interface Address {
  line?: string | null
  district?: string | null
  state?: string | null
  pin?: string | null
  sameAsCurrent?: boolean
  permanentLine?: string | null
  permanentDistrict?: string | null
  permanentState?: string | null
  permanentPin?: string | null
}

export interface Medical {
  allergies?: string | null
  conditions?: string | null
  medication?: string | null
  doctorName?: string | null
  doctorPhone?: string | null
  emergencyName?: string | null
  emergencyPhone?: string | null
  heightCm?: number | null
  weightKg?: number | null
  visionCheck?: string | null
  notes?: string | null
}

export interface Hostel {
  name?: string | null
  room?: string | null
  bed?: string | null
  warden?: string | null
}

export interface DueLine {
  structureId: string
  feeTypeId: string
  label: string
  month: string | null
  amount: number
  fine: number
  paid: number
  discount: number
  due: number
}

export interface AdvanceDiscountRule {
  enabled: boolean
  percent: number
  feeTypeIds: string[]
  lastDate: string | null
}

export interface Dues {
  student: { id: string; name: string; admissionNo: string; classLabel: string; fatherName: string | null; mobile: string; relaxation: string }
  lines: DueLine[]
  totals: { amount: number; paid: number; discount: number; fine: number; due: number }
  /** The school's today and current month: dues up to it are "due today", later months are advance. */
  today: string
  thisMonth: string
  dueTillToday: number
  paidTill: string | null
  sessionMonths: string[]
  /** Advance credit the student holds. */
  credit: number
  advanceDiscount: AdvanceDiscountRule
  recurringStructureIds: string[]
}

export function useStudent(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'student', id], queryFn: () => api.get<ApiStudent>(`/students/${id}`), enabled: enabled && !!id, retry: false })
}

/** Every fee line of the session (upto = last month of the session), so the ledger shows the whole year. */
export function useStudentDues(id: string | null, upto?: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'dues', id, upto ?? 'today'],
    queryFn: () => api.get<Dues>(`/fees/students/${id}/dues`, { upto }),
    enabled: enabled && !!id,
    retry: false,
  })
}

export function useStudentReceipts(id: string | null, enabledByPermission = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'receipts', 'student', id],
    queryFn: () => api.get<Page<ApiReceipt>>('/fees/receipts', { studentId: id!, pageSize: 100 }),
    enabled: enabled && !!id && enabledByPermission,
    retry: false,
  })
}

export function useUpdateStudent(id: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.patch<ApiStudent>(`/students/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

/** "2026-04" → "Apr 2026". */
export const monthLabel = (m: string | null) =>
  m ? new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'One time'

export interface CollectLine {
  structureId: string
  month: string | null
  paid: number
  discount: number
  waiveFine?: boolean
}

export interface CollectBody {
  studentId: string
  paidOn: string
  mode: string
  reference?: string
  remarks?: string
  lines: CollectLine[]
  received?: number
  useCredit?: boolean
  waiverReason?: string
}

export function useCollectFee() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: (body: CollectBody) => api.post<ApiReceipt>('/fees/receipts', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

export function useReceipt(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'receipt', id], queryFn: () => api.get<ApiReceipt>(`/fees/receipts/${id}`), enabled: enabled && !!id, retry: false })
}

export function useBounceReceipt(id: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: (body: { reason: string; charge: number }) => api.post<ApiReceipt>(`/fees/receipts/${id}/bounce`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

export interface CreditEntry {
  id: string
  kind: 'advance' | 'used' | 'refund' | 'reversal'
  amount: number
  onDate: string
  mode: string | null
  note: string | null
  receiptId: string | null
  receiptNo: string | null
}

/** A student's advance credit and its history. */
export function useStudentCredit(id: string | null, on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'credit', id],
    queryFn: () => api.get<{ balance: number; entries: CreditEntry[] }>(`/fees/students/${id}/credit`),
    enabled: enabled && !!id && on,
    retry: false,
  })
}

export function useRefundCredit(id: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: (body: { amount: number; mode: string; onDate: string; reason: string }) => api.post<{ balance: number }>(`/fees/students/${id}/credit/refund`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

export function useCancelReceipt(id: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: (reason: string) => api.post<ApiReceipt>(`/fees/receipts/${id}/cancel`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

/** Quick student lookup for pickers (name, admission no, mobile). */
export function useStudentSearch(q: string) {
  const { scope, enabled } = useApiScope()
  const term = q.trim()
  return useQuery({
    queryKey: [...scope, 'student-search', term],
    queryFn: () => api.get<Page<ApiStudent>>('/students', { q: term, pageSize: 8, status: 'Active' }),
    enabled: enabled && term.length >= 2,
    staleTime: 30_000,
  })
}
