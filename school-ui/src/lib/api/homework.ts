import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { AttachmentMeta, BatchDetail, Channel } from './communication'
import { useApiScope } from './scope'

export type CheckStatus = 'Done' | 'Partly' | 'Not done' | 'Absent'
export const CHECK_STATUSES: CheckStatus[] = ['Done', 'Partly', 'Not done', 'Absent']

export interface HomeworkRow {
  id: string
  classId: string
  section: string
  classLabel: string
  subjectId: string
  subjectName: string
  title: string
  details: string | null
  assignedOn: string
  dueOn: string
  teacher: string | null
  attachments: AttachmentMeta[]
  students: number
  checked: number
  done: number
  partly: number
  notDone: number
  absent: number
  toCheck: boolean
  canEdit: boolean
}

export interface HomeworkInput {
  classId: string
  section: string
  subjectId: string
  title: string
  details: string | null
  assignedOn: string
  dueOn: string
  attachmentIds: string[]
}

export interface HomeworkSummary {
  date: string
  created: number
  notCreated: number
  rows: Array<{ classId: string; section: string; classLabel: string; subjects: number; created: number; missing: string[] }>
}

export interface CheckSheet {
  homework: HomeworkRow
  students: Array<{ studentId: string; rollNo: number | null; admissionNo: string; name: string; status: CheckStatus | null; remark: string | null }>
}

export interface HomeworkFilter {
  from?: string
  to?: string
  classId?: string
  section?: string
  subjectId?: string
  mine?: boolean
}

export function useHomework(f: HomeworkFilter) {
  const { scope, enabled } = useApiScope()
  const query = Object.fromEntries(Object.entries({ ...f, mine: f.mine ? 'true' : undefined }).filter(([, v]) => v)) as Record<string, string>
  return useQuery({ queryKey: [...scope, 'homework', 'list', query], queryFn: () => api.get<{ from: string; to: string; items: HomeworkRow[] }>('/homework', query), enabled, retry: false })
}

export function useHomeworkSummary(date: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'homework', 'summary', date], queryFn: () => api.get<HomeworkSummary>('/homework/summary', date ? { date } : {}), enabled, retry: false })
}

export function useCheckSheet(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'homework', 'checks', id], queryFn: () => api.get<CheckSheet>(`/homework/${id}/checks`), enabled: enabled && !!id })
}

export function useHomeworkMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => {
    void qc.invalidateQueries({ queryKey: [...scope, 'homework'] })
    void qc.invalidateQueries({ queryKey: [...scope, 'hr', 'me'] })
  }
  return {
    save: useMutation({ mutationFn: ({ id, ...b }: HomeworkInput & { id?: string }) => (id ? api.put<HomeworkRow>(`/homework/${id}`, b) : api.post<HomeworkRow>('/homework', b)), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: string) => api.delete(`/homework/${id}`), onSuccess: done }),
    saveChecks: useMutation({
      mutationFn: ({ id, rows }: { id: string; rows: Array<{ studentId: string; status: CheckStatus | null; remark: string | null }> }) => api.put<CheckSheet>(`/homework/${id}/checks`, { rows }),
      onSuccess: done,
    }),
    notify: useMutation({
      mutationFn: ({ id, channel }: { id: string; channel: Channel }) => api.post<BatchDetail>(`/homework/${id}/notify`, { channel }),
      onSuccess: () => void qc.invalidateQueries({ queryKey: [...scope, 'messaging'] }),
    }),
  }
}
