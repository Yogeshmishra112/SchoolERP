'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Page } from './client'
import { useApiScope } from './scope'

export type FeeFrequency = 'Monthly' | 'One Time' | 'Quarterly' | 'Yearly'

export interface FeeType {
  id: string
  name: string
  frequency: FeeFrequency
  active: boolean
}

export interface RelaxationRow {
  category: string
  general: number
  /** Percent off. */
  discount: number
  final: number
}

export interface FineRule {
  dueDay: number
  type: 'None' | 'Fixed' | 'Per Day'
  amount: number
  maxAmount: number
}

export interface FeeStructure {
  id: string
  name: string
  feeTypeId: string
  classIds: string[]
  optional: boolean
  generalAmount: number
  taxPercent: number
  finalAmount: number
  relaxations: RelaxationRow[]
  months: string[]
  fine: FineRule
  active: boolean
  /** Months and classes that already have money collected: they cannot be taken out. */
  collectedMonths: string[]
  collectedClassIds: string[]
}

export type FeeStructureInput = Omit<FeeStructure, 'id' | 'finalAmount' | 'collectedMonths' | 'collectedClassIds'>

export const toInput = (s: FeeStructure): FeeStructureInput => ({
  name: s.name,
  feeTypeId: s.feeTypeId,
  classIds: s.classIds,
  optional: s.optional,
  generalAmount: s.generalAmount,
  taxPercent: s.taxPercent,
  relaxations: s.relaxations,
  months: s.months,
  fine: s.fine,
  active: s.active,
})

export function useFeeStructures() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'fee-structures'], queryFn: () => api.get<FeeStructure[]>('/fees/structures'), enabled })
}

export function useFeeTypes() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'fee-types'], queryFn: () => api.get<Page<FeeType>>('/fees/types'), enabled })
}

/** Structure and fee type changes move every student's dues: refresh the whole school/session. */
export function useFeeStructureMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const refresh = () => qc.invalidateQueries({ queryKey: scope })
  return {
    create: useMutation({ mutationFn: (body: FeeStructureInput) => api.post<FeeStructure>('/fees/structures', body), onSuccess: refresh }),
    update: useMutation({ mutationFn: ({ id, body }: { id: string; body: FeeStructureInput }) => api.put<FeeStructure>(`/fees/structures/${id}`, body), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api.delete(`/fees/structures/${id}`), onSuccess: refresh }),
    createType: useMutation({ mutationFn: (body: Omit<FeeType, 'id'>) => api.post<FeeType>('/fees/types', body), onSuccess: refresh }),
    updateType: useMutation({ mutationFn: ({ id, ...body }: FeeType) => api.patch<FeeType>(`/fees/types/${id}`, body), onSuccess: refresh }),
    removeType: useMutation({ mutationFn: (id: string) => api.delete(`/fees/types/${id}`), onSuccess: refresh }),
  }
}

/** Every "YYYY-MM" from the session's first month to its last. */
export function sessionMonths(startDate?: string, endDate?: string): string[] {
  if (!startDate || !endDate) return []
  const out: string[] = []
  let [y, m] = startDate.slice(0, 7).split('-').map(Number) as [number, number]
  const end = endDate.slice(0, 7)
  for (let guard = 0; guard < 36; guard++) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    out.push(key)
    if (key >= end) break
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return out
}

/** Months a fee of this frequency is charged in by default. */
export function defaultMonths(frequency: FeeFrequency, months: string[]): string[] {
  if (frequency === 'Monthly') return months
  if (frequency === 'Quarterly') return months.filter((_, i) => i % 3 === 0)
  return months.slice(0, 1)
}
