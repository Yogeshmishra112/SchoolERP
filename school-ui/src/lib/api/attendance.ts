'use client'

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

/** P present · A absent · L leave · H half day — the same codes the API stores. */
export type Mark = 'P' | 'A' | 'L' | 'H'

export const MARK_LABEL: Record<Mark, string> = { P: 'Present', A: 'Absent', L: 'Leave', H: 'Half day' }
export const MARK_ORDER: Mark[] = ['P', 'A', 'L', 'H']

export interface Tally {
  total: number
  present: number
  absent: number
  leave: number
  halfDay: number
}

export interface SectionRow {
  classId: string
  className: string
  stream: string
  section: string
  label: string
  enrolled: number
  classTeacher: { staffId: string; name: string } | null
  register: (Tally & { id: string; percent: number | null; takenByName: string; updatedAt: string }) | null
}

export interface MyClasses {
  date: string
  today: string
  canManage: boolean
  sections: SectionRow[]
}

export interface RegisterStudent {
  studentId: string
  rollNo: number | null
  name: string
  admissionNo: string
  gender: string | null
  fatherName: string | null
  status: Mark | null
  remark: string | null
}

export interface Register {
  classId: string
  section: string
  label: string
  date: string
  today: string
  editable: boolean
  lockedReason: string | null
  register: (Tally & { id: string; takenByName: string; updatedAt: string; percent: number | null }) | null
  students: RegisterStudent[]
}

export interface Summary extends Tally {
  date: string
  today: string
  enrolled: number
  sectionsTotal: number
  sectionsMarked: number
  percent: number | null
  sections: SectionRow[]
  trend: Array<{ date: string; marked: number; absent: number; percent: number | null }>
}

export interface Absentee {
  studentId: string
  name: string
  admissionNo: string
  rollNo: number | null
  classLabel: string
  fatherName: string | null
  mobile: string
  status: Mark
  remark: string | null
}

export interface Monthly {
  classId: string
  section: string
  label: string
  month: string
  days: string[]
  takenDays: string[]
  students: Array<Tally & { studentId: string; rollNo: number | null; name: string; marks: Record<string, Mark>; percent: number | null }>
}

export interface StudentAttendance extends Tally {
  percent: number | null
  months: Array<Tally & { month: string; percent: number | null }>
  recentAbsences: Array<{ date: string; status: Mark; remark: string | null }>
}

export interface ClassTeachers {
  sections: Array<{ classId: string; section: string; label: string; enrolled: number; classTeacher: SectionRow['classTeacher'] }>
  staff: Array<{ id: string; name: string; role: string | null; empCode: string }>
}

function useScope() {
  const { scope, enabled } = useApiScope()
  return { scope: [...scope, 'attendance'] as const, enabled }
}

export function useMyClasses(date?: string) {
  const { scope, enabled } = useScope()
  return useQuery({ queryKey: [...scope, 'my-classes', date ?? 'today'], queryFn: () => api.get<MyClasses>('/attendance/my-classes', { date }), enabled })
}

export function useRegister(classId: string | null, section: string | null, date?: string) {
  const { scope, enabled } = useScope()
  return useQuery({
    queryKey: [...scope, 'register', classId, section, date ?? 'today'],
    queryFn: () => api.get<Register>('/attendance/register', { classId: classId!, section: section!, date }),
    enabled: enabled && !!classId && !!section,
  })
}

export function useSaveRegister() {
  const qc = useQueryClient()
  const { scope } = useScope()
  return useMutation({
    mutationFn: (body: { classId: string; section: string; date: string; marks: Array<{ studentId: string; status: Mark; remark?: string }> }) =>
      api.put<Register>('/attendance/register', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

export function useAttendanceSummary(date?: string) {
  const { scope, enabled } = useScope()
  return useQuery({
    queryKey: [...scope, 'summary', date ?? 'today'],
    queryFn: () => api.get<Summary>('/attendance/summary', { date }),
    enabled,
    placeholderData: keepPreviousData,
  })
}

export function useAbsentees(date: string | undefined, include: 'absent' | 'absent-leave', classId?: string, section?: string) {
  const { scope, enabled } = useScope()
  return useQuery({
    queryKey: [...scope, 'absentees', date ?? 'today', include, classId ?? '', section ?? ''],
    queryFn: () => api.get<{ date: string; items: Absentee[] }>('/attendance/absentees', { date, include, classId, section }),
    enabled,
  })
}

export function useMonthly(classId: string | null, section: string | null, month: string) {
  const { scope, enabled } = useScope()
  return useQuery({
    queryKey: [...scope, 'monthly', classId, section, month],
    queryFn: () => api.get<Monthly>('/attendance/monthly', { classId: classId!, section: section!, month }),
    enabled: enabled && !!classId && !!section,
    placeholderData: keepPreviousData,
  })
}

export function useStudentAttendance(studentId: string | null) {
  const { scope, enabled } = useScope()
  return useQuery({
    queryKey: [...scope, 'student', studentId],
    queryFn: () => api.get<StudentAttendance>(`/attendance/students/${studentId}`),
    enabled: enabled && !!studentId,
    retry: false,
  })
}

export function useClassTeachers() {
  const { scope, enabled } = useScope()
  return useQuery({ queryKey: [...scope, 'class-teachers'], queryFn: () => api.get<ClassTeachers>('/attendance/class-teachers'), enabled })
}

export function useAssignClassTeacher() {
  const qc = useQueryClient()
  const { scope } = useScope()
  return useMutation({
    mutationFn: (body: { classId: string; section: string; staffId: string | null }) => api.put<ClassTeachers>('/attendance/class-teachers', body),
    onSuccess: (data) => {
      qc.setQueryData([...scope, 'class-teachers'], data)
      void qc.invalidateQueries({ queryKey: scope })
    },
  })
}

/** "Mon, 15 Dec" for register headers. */
export function dayLabel(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export const isSunday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0
