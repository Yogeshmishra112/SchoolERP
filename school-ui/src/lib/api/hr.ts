import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export type Mark = 'P' | 'A' | 'H'
export type LeaveType = 'CL' | 'SL' | 'PL' | 'LWP'
export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled'
export type JoiningStatus = 'Pending' | 'Approved' | 'Rejected'

export const LEAVE_TYPE_NAME: Record<LeaveType, string> = { CL: 'Casual leave', SL: 'Sick leave', PL: 'Privilege leave', LWP: 'Leave without pay' }
export const MARK_NAME: Record<Mark, string> = { P: 'Present', A: 'Absent', H: 'Half day' }

export interface RegisterRow {
  staffId: string
  empCode: string
  name: string
  designation: string | null
  department: string | null
  status: Mark | null
  leave: { id: string; type: LeaveType; halfDay: 'First' | 'Second' | null } | null
  inTime: string | null
  outTime: string | null
  note: string | null
  markedByName: string | null
}

export interface StaffRegister {
  date: string
  today: string
  weekday: string
  schoolDay: boolean
  rows: RegisterRow[]
  counts: { total: number; present: number; absent: number; halfDay: number; leave: number; unmarked: number }
}

export interface StaffMonth {
  month: string
  dates: Array<{ date: string; day: string; schoolDay: boolean; future: boolean }>
  rows: Array<{
    staffId: string
    empCode: string
    name: string
    cells: Array<string | null>
    totals: { present: number; absent: number; halfDay: number; leave: number; unpaid: number }
  }>
}

export interface LeaveRow {
  id: string
  staffId: string
  name: string
  empCode: string
  type: LeaveType
  typeName: string
  fromDate: string
  toDate: string
  halfDay: 'First' | 'Second' | null
  days: number
  reason: string
  status: LeaveStatus
  appliedByName: string
  appliedAt: string
  decidedByName: string | null
  decidedAt: string | null
  decisionNote: string | null
  canDecide: boolean
  canCancel: boolean
}

export interface LeaveBalance {
  staffId: string
  name: string
  balances: Array<{ type: LeaveType; allowed: number; used: number; pending: number; left: number }>
  lwp: number
}

export interface JoiningRow {
  id: string
  requestNo: string
  firstName: string
  lastName: string | null
  name: string
  gender: string | null
  email: string | null
  mobile: string
  primaryRole: string
  designation: string | null
  departmentId: string | null
  department: string | null
  qualification: string | null
  experience: string | null
  expectedJoining: string | null
  salaryOffered: number | null
  note: string | null
  status: JoiningStatus
  decidedByName: string | null
  decidedAt: string | null
  decisionNote: string | null
  createdAt: string
  staff: { id: string; empCode: string; name: string } | null
}

export interface MyDay {
  staffId: string | null
  name?: string
  today?: string
  attendance?: Mark | null
  balances?: LeaveBalance['balances']
  leave?: LeaveRow[]
  examDuties?: Array<{ date: string; startTime: string; room: string }>
  homeworkToCheck?: number
  complaintsAssigned?: number
}

type Counts = { pending: number; approved: number; rejected: number }

export function useMyDay() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'hr', 'me'], queryFn: () => api.get<MyDay>('/hr/me'), enabled })
}

export function useStaffRegister(date: string, on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'hr', 'register', date], queryFn: () => api.get<StaffRegister>('/hr/attendance', date ? { date } : {}), enabled: enabled && on, retry: false })
}

export function useStaffMonth(month: string, staffId?: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'hr', 'month', month, staffId ?? ''],
    queryFn: () => api.get<StaffMonth>('/hr/attendance/monthly', { month, ...(staffId ? { staffId } : {}) }),
    enabled: enabled && !!month,
    retry: false,
  })
}

export function useLeaves(params: { status?: LeaveStatus; mine?: boolean; staffId?: string }) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'hr', 'leave', params],
    queryFn: () => api.get<{ items: LeaveRow[]; counts: Counts }>('/hr/leave', { ...(params.status ? { status: params.status } : {}), ...(params.mine ? { mine: 'true' } : {}), ...(params.staffId ? { staffId: params.staffId } : {}) }),
    enabled,
  })
}

export function useLeaveBalance(staffId: string | null, on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'hr', 'balance', staffId ?? 'me'],
    queryFn: () => api.get<LeaveBalance>(staffId ? `/hr/leave/balance/${staffId}` : '/hr/leave/balance'),
    enabled: enabled && on,
    retry: false,
  })
}

export function useJoining(status?: JoiningStatus) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'hr', 'joining', status ?? ''], queryFn: () => api.get<{ items: JoiningRow[]; counts: Counts }>('/hr/joining', status ? { status } : {}), enabled })
}

export interface JoiningInput {
  firstName: string
  lastName: string
  gender: string | null
  email: string
  mobile: string
  primaryRole: string
  designation: string
  departmentId: string | null
  qualification: string
  experience: string
  expectedJoining: string | null
  salaryOffered: number | null
  note: string
}

export function useHrMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => {
    void qc.invalidateQueries({ queryKey: [...scope, 'hr'] })
    void qc.invalidateQueries({ queryKey: [...scope, 'payroll'] })
    void qc.invalidateQueries({ queryKey: [...scope, 'timetable'] })
  }
  return {
    saveRegister: useMutation({
      mutationFn: (b: { date: string; rows: Array<{ staffId: string; status: Mark | null; inTime: string | null; outTime: string | null; note: string | null }> }) => api.put<StaffRegister>('/hr/attendance', b),
      onSuccess: done,
    }),
    apply: useMutation({
      mutationFn: (b: { staffId?: string; type: LeaveType; fromDate: string; toDate: string; halfDay: 'First' | 'Second' | null; reason: string }) => api.post<LeaveRow>('/hr/leave', b),
      onSuccess: done,
    }),
    decide: useMutation({
      mutationFn: ({ id, action, note }: { id: string; action: 'approve' | 'reject' | 'cancel'; note?: string }) =>
        api.post<LeaveRow>(`/hr/leave/${id}/${action}`, action === 'cancel' ? undefined : { note: note ?? null }),
      onSuccess: done,
    }),
    saveJoining: useMutation({
      mutationFn: ({ id, ...b }: JoiningInput & { id?: string }) => (id ? api.put<JoiningRow>(`/hr/joining/${id}`, b) : api.post<JoiningRow>('/hr/joining', b)),
      onSuccess: done,
    }),
    rejectJoining: useMutation({ mutationFn: ({ id, note }: { id: string; note: string }) => api.post<JoiningRow>(`/hr/joining/${id}/reject`, { note }), onSuccess: done }),
  }
}
