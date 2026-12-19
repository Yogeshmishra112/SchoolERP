'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export interface ClassSection {
  name: string
  students: number
  classTeacher: { staffId: string; name: string } | null
}

export interface ClassOverview {
  id: string
  name: string
  stream: string
  label: string
  sortOrder: number
  sections: ClassSection[]
  students: number
  feeStructures: number
  feeHeads: FeeHead[]
}

export interface FeeHead {
  id: string
  name: string
  /** General-category amount each time it is charged. */
  amount: number
  /** Months it is charged in, "YYYY-MM". */
  months: string[]
  optional: boolean
  active: boolean
  sessionTotal: number
}

export interface ClassInput {
  name: string
  stream: string
  sections: string[]
  sortOrder?: number
}

/** School Management › Classes: every class with its sections and this session's numbers. */
export function useClassOverview() {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'classes-overview'],
    queryFn: () => api.get<{ items: ClassOverview[] }>('/classes/overview'),
    enabled,
  })
}

export function useClassMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  // Class lists feed forms, attendance and fees: refresh everything in this school/session.
  const refresh = () => qc.invalidateQueries({ queryKey: scope })
  return {
    create: useMutation({ mutationFn: (body: ClassInput) => api.post('/classes', body), onSuccess: refresh }),
    update: useMutation({ mutationFn: ({ id, ...body }: Partial<ClassInput> & { id: string }) => api.patch(`/classes/${id}`, body), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api.delete(`/classes/${id}`), onSuccess: refresh }),
  }
}
