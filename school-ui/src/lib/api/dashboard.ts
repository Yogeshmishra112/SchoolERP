'use client'

import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

/** GET /dashboard. Sections the signed-in user may not see come back as null. */
export interface DashboardData {
  today: string
  students: { total: number; active: number; male: number; female: number } | null
  staff: { active: number; teachers: number }
  enquiries: { total: number; byStatus: Record<string, number>; followUpsDue: number; thisWeek: number } | null
  fees: {
    today: number
    week: number
    month: number
    last7Days: Array<{ date: string; amount: number }>
    byMode: Array<{ key: string; amount: number }>
    recent: Array<{ id: string; receiptNo: string; studentId: string; paidOn: string; total: number; mode: string }>
  } | null
  feePosition: { annual: number; paid: number; dues: number; students: { paid: number; partial: number; unpaid: number } } | null
  admissions: { byMonth: Array<{ month: string; count: number }>; unverified: number; left: number } | null
  birthdays: Array<{ id: string; name: string; dob: string }> | null
}

export function useDashboard() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'dashboard'], queryFn: () => api.get<DashboardData>('/dashboard'), enabled, staleTime: 60_000 })
}

export interface CollectionReport {
  total: number
  receipts: number
  byDay: Array<{ key: string; amount: number }>
  byMode: Array<{ key: string; amount: number }>
}

/** GET /fees/reports/collection for a date range (needs fees.report). */
export function useCollectionReport(from: string | undefined, to: string | undefined, enabledFlag = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'collection-report', from, to],
    queryFn: () => api.get<CollectionReport>('/fees/reports/collection', { from: from!, to: to! }),
    enabled: enabled && enabledFlag && !!from && !!to && from <= to,
    staleTime: 60_000,
  })
}
