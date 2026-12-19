'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export type HeadType = 'Earning' | 'Deduction'
export type HeadCalc = 'Fixed' | 'PercentOfBasic'
export type SlipStatus = 'Requested' | 'Approved' | 'Rejected' | 'Paid'
export type RowStatus = SlipStatus | 'Not Created'
export const PAY_MODES = ['Bank Transfer', 'Cash', 'UPI', 'NEFT', 'Cheque'] as const
export type PayMode = (typeof PAY_MODES)[number]

export interface SalaryHead {
  id: string
  name: string
  type: HeadType
  calc: HeadCalc
  rate: number
  prorate: boolean
  system: 'basic' | 'advance' | 'security' | null
  sortOrder: number
  active: boolean
  staffCount?: number
}

export interface SlipLine {
  headId: string
  name: string
  type: HeadType
  full: number
  amount: number
}

export interface SlipRow {
  id: string
  slipNo: string
  staffId: string
  month: string
  earnings: number
  deductions: number
  net: number
  paid: number
  status: SlipStatus
  payDays: number
}

export interface PayrollRow {
  staffId: string
  name: string
  empCode: string
  department: string | null
  designation: string | null
  paymentMode: string
  session: string
  month: string
  hasStructure: boolean
  /** Absent days, half days and leave without pay from the staff register. */
  unpaidSuggested: number
  slip: SlipRow | null
  status: RowStatus
  rejectReason: string | null
}

export interface PayrollMonth {
  month: string
  summary: { totalAmount: number; paidAmount: number; requested: number; approved: number; paid: number; notCreated: number; rejected: number }
  items: PayrollRow[]
}

export interface SalaryTxn {
  id: string
  txnNo: string
  kind: 'Salary' | 'Advance' | 'Security refund'
  staffId: string
  staffName: string
  empCode: string | null
  paidOn: string
  amount: number
  mode: string
  reference: string | null
  remarks: string | null
  payslip?: { slipNo: string; month: string } | null
}

export interface PayslipDetail extends SlipRow {
  session: string | null
  daysInMonth: number
  unpaidDays: number
  lines: SlipLine[]
  remarks: string | null
  rejectReason: string | null
  staff: {
    id: string
    name: string
    empCode: string
    designation: string | null
    department: string | null
    joiningDate: string
    pan: string | null
    bank: { accountNo?: string | null; bankName?: string | null; ifsc?: string | null }
  } | null
  payments: SalaryTxn[]
}

export interface Advance {
  id: string
  staffId: string
  staffName?: string
  empCode?: string | null
  amount: number
  monthlyRecovery: number
  recovered: number
  outstanding: number
  givenOn: string
  status: 'Open' | 'Closed'
  remarks: string | null
}

export interface Deposit {
  id: string
  staffId: string
  staffName?: string
  empCode?: string | null
  target: number
  monthlyDeduction: number
  held: number
  since: string
  status: 'Collecting' | 'Held' | 'Refunded'
  refundedOn: string | null
}

export interface StaffSalary {
  staff: { id: string; name: string; empCode: string; salary: number; paymentMode: string; bank: Record<string, string | null> }
  heads: SalaryHead[]
  structure: { lines: Array<{ headId: string; amount: number }>; effectiveFrom: string | null } | null
  preview: { earnings: number; deductions: number; net: number; lines: SlipLine[] } | null
  slips: SlipRow[]
  advance: Advance | null
  security: Deposit | null
}

export interface Payout {
  paidOn: string
  mode: PayMode
  reference?: string
  amount?: number
  remarks?: string
}

function useKeys() {
  const { scope, enabled } = useApiScope()
  return { scope, enabled, key: (...parts: unknown[]) => [...scope, 'payroll', ...parts] }
}

export function usePayrollMonth(month: string) {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('month', month), queryFn: () => api.get<PayrollMonth>('/payroll', { month }), enabled })
}

export function useSalaryHeads() {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('heads'), queryFn: () => api.get<{ items: SalaryHead[] }>('/payroll/heads'), enabled })
}

export function usePayslip(id: string | null) {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('slip', id), queryFn: () => api.get<PayslipDetail>(`/payroll/payslips/${id}`), enabled: enabled && !!id })
}

export function useAdvances() {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('advances'), queryFn: () => api.get<{ items: Advance[] }>('/payroll/advances'), enabled })
}

export function useDeposits() {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('security'), queryFn: () => api.get<{ items: Deposit[] }>('/payroll/security'), enabled })
}

export function useSalaryTxns(params: { month?: string; kind?: string; page: number }) {
  const { key, enabled } = useKeys()
  return useQuery({
    queryKey: key('txns', params),
    queryFn: () => api.get<{ items: SalaryTxn[]; total: number; page: number; pageSize: number; totalAmount: number }>('/payroll/transactions', { ...params, pageSize: 20 }),
    enabled,
  })
}

export function useStaffSalary(staffId: string | null, enabledFlag = true) {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('staff', staffId), queryFn: () => api.get<StaffSalary>(`/payroll/staff/${staffId}`), enabled: enabled && !!staffId && enabledFlag })
}

/** Every payroll write refreshes the whole school/session scope: staff salary and dashboards read it too. */
export function usePayrollMutations() {
  const qc = useQueryClient()
  const { scope } = useKeys()
  const done = () => qc.invalidateQueries({ queryKey: scope })
  const o = { onSuccess: done }
  return {
    createSlip: useMutation({ mutationFn: (b: { staffId: string; month: string; unpaidDays: number; remarks?: string }) => api.post<SlipRow>('/payroll/payslips', b), ...o }),
    createBulk: useMutation({ mutationFn: (b: { month: string; staffIds?: string[] }) => api.post<{ created: number; skipped: Array<{ name: string; reason: string }> }>('/payroll/payslips/bulk', b), ...o }),
    approve: useMutation({ mutationFn: (ids: string[]) => api.post<{ approved: number; skipped: Array<{ slipNo: string; reason: string }> }>('/payroll/payslips/approve', { ids }), ...o }),
    reject: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post(`/payroll/payslips/${id}/reject`, { reason }), ...o }),
    pay: useMutation({ mutationFn: ({ id, ...b }: Payout & { id: string }) => api.post<PayslipDetail>(`/payroll/payslips/${id}/pay`, b), ...o }),
    saveHead: useMutation({ mutationFn: ({ id, ...b }: Partial<SalaryHead> & { id?: string }) => (id ? api.patch(`/payroll/heads/${id}`, b) : api.post('/payroll/heads', b)), ...o }),
    removeHead: useMutation({ mutationFn: (id: string) => api.delete(`/payroll/heads/${id}`), ...o }),
    saveStructure: useMutation({
      mutationFn: ({ staffId, lines }: { staffId: string; lines: Array<{ headId: string; amount: number }> }) => api.put<StaffSalary>(`/payroll/staff/${staffId}/structure`, { lines }),
      ...o,
    }),
    giveAdvance: useMutation({
      mutationFn: (b: { staffId: string; amount: number; monthlyRecovery: number; givenOn: string; mode: PayMode; reference?: string; remarks?: string }) => api.post('/payroll/advances', b),
      ...o,
    }),
    startSecurity: useMutation({ mutationFn: (b: { staffId: string; target: number; monthlyDeduction: number; since: string }) => api.post('/payroll/security', b), ...o }),
    refund: useMutation({ mutationFn: ({ id, ...b }: Payout & { id: string }) => api.post(`/payroll/security/${id}/refund`, b), ...o }),
  }
}

/** "2026-11" → "Nov 2026". */
export const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
