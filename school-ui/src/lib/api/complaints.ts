import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export const COMPLAINT_CATEGORIES = ['Discipline', 'Bullying', 'Fighting', 'Academics', 'Attendance', 'Uniform', 'Property damage', 'Mobile phone', 'Health', 'Other'] as const
export const COMPLAINT_SOURCES = ['Teacher', 'Parent', 'Staff', 'Student', 'Other'] as const
export const SEVERITIES = ['Low', 'Medium', 'High'] as const
export const COMPLAINT_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'] as const
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number]
export type Severity = (typeof SEVERITIES)[number]

export interface ComplaintRow {
  id: string
  complaintNo: string
  studentId: string
  studentName: string
  admissionNo: string | null
  classLabel: string | null
  fatherName: string | null
  mobile: string | null
  category: string
  source: string
  severity: Severity
  incidentDate: string
  title: string
  description: string
  confidential: boolean
  status: ComplaintStatus
  assignedToStaffId: string | null
  assignedTo: string | null
  dueOn: string | null
  overdue: boolean
  raisedByName: string
  resolution: string | null
  createdAt: string
  closedAt: string | null
  canHandle: boolean
  canEdit: boolean
  canAct: boolean
}

export interface ComplaintDetail extends ComplaintRow {
  notes: Array<{ id: string; note: string; statusFrom: string | null; statusTo: string | null; byName: string; at: string }>
}

export interface ComplaintInput {
  studentId: string
  category: string
  source: string
  severity: Severity
  incidentDate: string
  title: string
  description: string
  confidential: boolean
  assignedToStaffId: string | null
  dueOn: string | null
}

export type ComplaintCounts = { open: number; inProgress: number; resolved: number; closed: number; highOpen: number; overdue: number }
export type ComplaintAction = 'note' | 'start' | 'resolve' | 'close' | 'reopen' | 'assign'

export function useComplaints(f: { status?: string; severity?: string; category?: string; studentId?: string; search?: string }, on = true) {
  const { scope, enabled } = useApiScope()
  const query = Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Record<string, string>
  return useQuery({
    queryKey: [...scope, 'complaints', 'list', query],
    queryFn: () => api.get<{ canHandle: boolean; canRaise: boolean; counts: ComplaintCounts; items: ComplaintRow[] }>('/complaints', query),
    enabled: enabled && on,
    retry: false,
  })
}

export function useComplaint(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'complaints', 'one', id], queryFn: () => api.get<ComplaintDetail>(`/complaints/${id}`), enabled: enabled && !!id })
}

export function useComplaintMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => {
    void qc.invalidateQueries({ queryKey: [...scope, 'complaints'] })
    void qc.invalidateQueries({ queryKey: [...scope, 'hr', 'me'] })
  }
  return {
    save: useMutation({ mutationFn: ({ id, ...b }: ComplaintInput & { id?: string }) => (id ? api.put<ComplaintDetail>(`/complaints/${id}`, b) : api.post<ComplaintDetail>('/complaints', b)), onSuccess: done }),
    act: useMutation({
      mutationFn: ({ id, ...b }: { id: string; action: ComplaintAction; note?: string | null; assignedToStaffId?: string | null; dueOn?: string | null }) => api.post<ComplaintDetail>(`/complaints/${id}/action`, b),
      onSuccess: done,
    }),
  }
}
