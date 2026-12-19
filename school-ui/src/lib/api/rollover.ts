import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export interface SessionRow {
  id: string
  name: string
  startDate: string
  endDate: string
  summerFrom: string
  summerTo: string
  winterFrom: string
  winterTo: string
  activeTiming: 'Summer' | 'Winter'
  studentLimit: number
  active: boolean
  viewing: boolean
  counts?: { students: number; structures: number; exams: number; chapters: number; teachers: number; receipts: number }
}

export const COPY_PARTS = [
  { key: 'feeStructures', label: 'Fee structures', hint: 'Same amounts, months moved to the new year' },
  { key: 'admissionFormFees', label: 'Admission form fees', hint: 'Per class' },
  { key: 'syllabus', label: 'Syllabus', hint: 'Chapters and finish-by months; progress starts fresh' },
  { key: 'subjectTeachers', label: 'Subject teachers', hint: 'Who teaches what, per section' },
  { key: 'classTeachers', label: 'Class teachers', hint: 'Who takes each register' },
  { key: 'examSettings', label: 'Exam rules', hint: 'Pass %, compartment limit, grades' },
] as const
export type CopyKey = (typeof COPY_PARTS)[number]['key']

export interface Step {
  done: boolean
  copied: number
  note: string
}

export interface NextSessionReport {
  from: { id: string; name: string }
  to: SessionRow
  created: boolean
  steps: Partial<Record<CopyKey, Step>>
  preview: boolean
}

export interface NextSessionInput {
  create?: { name: string; startDate: string; endDate: string } | null
  toSessionId?: string | null
  copy: Record<CopyKey, boolean>
  dryRun: boolean
}

export interface PromoteAllInput {
  toSessionId: string
  failed: 'repeat' | 'wait'
  compartment: 'promote' | 'wait'
  pending: 'promote' | 'wait'
  dryRun: boolean
}

export interface PromoteClassRow {
  classId: string
  classLabel: string
  nextClass: string | null
  students: number
  promoted: number
  repeating: number
  alreadyPlaced: number
  passedOut: number
  waiting: { failed: number; compartment: number; pending: number; stream: number }
}

export interface PromoteAllReport {
  from: string
  to: string
  totals: { promoted: number; repeating: number; alreadyPlaced: number; passedOut: number; waiting: number }
  classes: PromoteClassRow[]
  preview: boolean
}

export interface RollsReport {
  session: string
  assigned: number
  sections: number
  preview: boolean
}

export interface OldDueRow {
  studentId: string
  name: string
  admissionNo: string
  mobile: string
  fatherName: string | null
  status: string
  classLabel: string
  nowIn: string | null
  annualFee: number
  paid: number
  dues: number
}

export interface OldDues {
  from: { id: string; name: string } | null
  sessions: Array<{ id: string; name: string }>
  total: number
  rows: OldDueRow[]
  note: string | null
}

export function useSessionOverview() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'rollover', 'sessions'], queryFn: () => api.get<SessionRow[]>('/rollover/sessions'), enabled })
}

export function useOldDues(fromSessionId: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'rollover', 'old-dues', fromSessionId],
    queryFn: () => api.get<OldDues>('/rollover/old-dues', fromSessionId ? { fromSessionId } : undefined),
    enabled,
  })
}

/** Every write here touches other sessions too, so a real run refreshes everything of the school. */
export function useRolloverMutations() {
  const qc = useQueryClient()
  const refresh = (r: { preview: boolean }) => {
    if (!r.preview) void qc.invalidateQueries({ queryKey: ['api'] })
  }
  return {
    next: useMutation({ mutationFn: (b: NextSessionInput) => api.post<NextSessionReport>('/rollover/next-session', b), onSuccess: refresh }),
    promoteAll: useMutation({ mutationFn: (b: PromoteAllInput) => api.post<PromoteAllReport>('/rollover/promote-all', b), onSuccess: refresh }),
    rolls: useMutation({
      mutationFn: (b: { toSessionId: string; order: 'name' | 'admissionNo'; dryRun: boolean }) => api.post<RollsReport>('/rollover/roll-numbers', b),
      onSuccess: refresh,
    }),
    activate: useMutation({ mutationFn: (id: string) => api.post(`/sessions/${id}/activate`), onSuccess: () => qc.invalidateQueries({ queryKey: ['api'] }) }),
    update: useMutation({
      mutationFn: ({ id, ...b }: Pick<SessionRow, 'id' | 'summerFrom' | 'summerTo' | 'winterFrom' | 'winterTo' | 'activeTiming' | 'studentLimit'>) => api.patch(`/sessions/${id}`, b),
      onSuccess: () => qc.invalidateQueries({ queryKey: ['api'] }),
    }),
  }
}
