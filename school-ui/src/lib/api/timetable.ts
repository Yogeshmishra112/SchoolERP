import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export const DAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const DAY_LONG = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

export interface BellPeriod {
  name: string
  isBreak: boolean
  summerStart: string
  summerEnd: string
  winterStart: string
  winterEnd: string
  /** Held in summer / winter timing; missing means held. Lets winter run fewer periods. */
  inSummer?: boolean
  inWinter?: boolean
}

export type Timing = 'Summer' | 'Winter'

export interface PeriodNow {
  no: number
  name: string
  isBreak: boolean
  start: string
  end: string
}

export interface Bell {
  saved: boolean
  days: number[]
  periods: BellPeriod[]
  timing: Timing
  now: PeriodNow[]
  /** Teaching periods (breaks not counted) held in each timing. */
  teachingPeriods?: Record<Timing, number>
  canManage: boolean
}

export interface RoomRow {
  id: string
  name: string
  capacity: number
  note: string | null
  periodsUsed: number
}

export interface SlotCell {
  day: number
  period: number
  subjectId: string
  subjectName?: string
  staffId: string | null
  staffName?: string | null
  roomId: string | null
  roomName?: string | null
}

export interface ClassGrid {
  days: number[]
  periods: PeriodNow[]
  /** The timing whose periods are shown. */
  timing: Timing
  /** The timing the school is on (Session Setting). */
  activeTiming?: Timing
  bellSaved: boolean
  canManage: boolean
  /** needed = periods a week from the subject allocation (null = not planned). */
  subjects: Array<{ id: string; name: string; code: string | null; teacherId: string | null; teacherName: string | null; perWeek: number; needed: number | null }>
  slots: SlotCell[]
}

export interface Overview {
  bellSaved: boolean
  teaching: number
  sections: Array<{ classId: string; classLabel: string; section: string; filled: number; total: number; noTeacher: number }>
  teachers: Array<{ staffId: string; name: string; periods: number; perDay: number }>
  canManage: boolean
}

export interface TeacherCell {
  day: number
  period: number
  classId: string
  section: string
  classLabel: string
  subject: string
  room: string | null
}

export interface TeacherView {
  staffId: string
  name: string
  date: string
  weekday: string
  schoolDay: boolean
  absent: boolean
  days: number[]
  periods: PeriodNow[]
  week: TeacherCell[]
  today: Array<PeriodNow & { own: TeacherCell | null; away: { substitute: string | null } | null; substitution: { classLabel: string; for: string } | null }>
  free: string[]
  perWeek: number
  /** The teacher's subject allocation, with how many of those periods are in the timetable. */
  teaches?: Array<{ classId: string; section: string; classLabel: string; subject: string; periodsPerWeek: number | null; placed: number }>
}

export interface Suggestion {
  allocated: number
  cells: SlotCell[]
  short: Array<{ subjectName: string; staffName: string; count: number; reason: string }>
}

/** A suggested week for a section (not saved): fills its empty cells from the subject allocation. */
export const fetchSuggestion = (classId: string, section: string, timing?: Timing) => api.get<Suggestion>('/timetable/class/suggest', { classId, section, timing })

export interface AbsentTeacher {
  absentStaffId: string
  name: string
  periods: Array<{ period: number; periodName: string; classLabel: string; substitute: string | null; note: string | null }>
}

export interface SubPlan {
  date: string
  weekday: string
  absentStaffId: string
  name: string
  periods: Array<{
    period: number
    periodName: string
    time: string
    classId: string
    section: string
    classLabel: string
    subject: string
    substituteId: string | null
    substitute: string | null
    saved: boolean
    note: string | null
    candidates: Array<{ staffId: string; name: string; load: number; knowsClass: boolean }>
  }>
}

export function useBell() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'timetable', 'bell'], queryFn: () => api.get<Bell>('/timetable/bell'), enabled })
}

export function useRooms() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'timetable', 'rooms'], queryFn: () => api.get<RoomRow[]>('/timetable/rooms'), enabled })
}

export function useOverview() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'timetable', 'overview'], queryFn: () => api.get<Overview>('/timetable/overview'), enabled })
}

export function useClassGrid(classId: string, section: string, timing?: Timing) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'timetable', 'class', classId, section, timing ?? ''],
    queryFn: () => api.get<ClassGrid>('/timetable/class', { classId, section, ...(timing ? { timing } : {}) }),
    enabled: enabled && !!classId && !!section,
  })
}

export function useTeacherView(staffId: string, date: string, on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'timetable', 'teacher', staffId, date],
    queryFn: () => api.get<TeacherView>('/timetable/teacher', { ...(staffId ? { staffId } : {}), date }),
    enabled: enabled && on,
    retry: false,
  })
}

export function useSubstitutions(date: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'timetable', 'subs', date], queryFn: () => api.get<AbsentTeacher[]>('/timetable/substitutions', { date }), enabled: enabled && !!date })
}

/** Staff on approved leave or marked absent / half day in the staff register on that date. */
export interface AwayStaff {
  staffId: string
  name: string
  why: string
  fullDay: boolean
  periods: number
}

export function useAway(date: string, on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'timetable', 'away', date], queryFn: () => api.get<AwayStaff[]>('/timetable/away', { date }), enabled: enabled && on && !!date, retry: false })
}

export function useSubPlan(date: string, absentStaffId: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'timetable', 'sub-plan', date, absentStaffId],
    queryFn: () => api.get<SubPlan>('/timetable/substitutions/plan', { date, absentStaffId }),
    enabled: enabled && !!date && !!absentStaffId,
    retry: false,
  })
}

export function useTimetableMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => qc.invalidateQueries({ queryKey: [...scope, 'timetable'] })
  return {
    saveBell: useMutation({ mutationFn: (b: { days: number[]; periods: BellPeriod[] }) => api.put<Bell>('/timetable/bell', b), onSuccess: done }),
    saveRoom: useMutation({
      mutationFn: ({ id, ...b }: { id?: string; name: string; capacity: number; note: string }) => (id ? api.put(`/timetable/rooms/${id}`, b) : api.post('/timetable/rooms', b)),
      onSuccess: done,
    }),
    removeRoom: useMutation({ mutationFn: (id: string) => api.delete(`/timetable/rooms/${id}`), onSuccess: done }),
    saveGrid: useMutation({
      mutationFn: (b: { classId: string; section: string; timing?: Timing; slots: Array<Pick<SlotCell, 'day' | 'period' | 'subjectId' | 'staffId' | 'roomId'>> }) => api.put<ClassGrid>('/timetable/class', b),
      onSuccess: done,
    }),
    saveSubs: useMutation({
      mutationFn: (b: { date: string; absentStaffId: string; items: Array<{ classId: string; section: string; period: number; staffId: string | null; note: string }> }) =>
        api.put<SubPlan>('/timetable/substitutions', b),
      onSuccess: done,
    }),
  }
}

// ---- exam plan ------------------------------------------------------------------------------------

export interface DateSheet {
  names: Array<{ name: string; classes: number; dated: boolean }>
  name: string | null
  classes: Array<{ examId: string; classId: string; classLabel: string; status: string; sections: string[]; papers: Array<{ subjectId: string; subjectName: string; examDate: string | null; startTime: string | null; endTime: string | null }> }>
  dates: string[]
  canManage: boolean
}

export interface GenerateInput {
  examIds: string[]
  from: string
  to: string | null
  gapDays: number
  offDays: number[]
  holidays: string[]
  startTime: string
  endTime: string
  dryRun: boolean
}

export interface GenerateReport {
  from: string
  to: string
  days: number
  dates: string[]
  plan: Array<{ examId: string; classLabel: string; papers: Array<{ subjectName: string; examDate: string }> }>
  preview: boolean
}

export interface Duty {
  date: string
  startTime: string
  roomId: string
  room: string
  staffId: string
  name: string
}

export interface Duties {
  name: string
  sittings: Array<{ date: string; startTime: string; endTime: string | null; papers: string[]; duties: Duty[] }>
  teachers: Array<{ staffId: string; name: string; count: number }>
  canManage: boolean
}

export interface AdmitCards {
  exam: { id: string; name: string; status: string; classLabel: string; sections: string[] }
  undated: string[]
  papers: Array<{ subjectName: string; examDate: string | null; startTime: string | null; endTime: string | null }>
  students: Array<{ studentId: string; name: string; rollNo: number | null; section: string; admissionNo: string; fatherName: string | null; dob: string | null; photo: string | null }>
}

export function useDateSheet(name: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'exam-plan', 'sheet', name], queryFn: () => api.get<DateSheet>('/exam-plan/date-sheet', name ? { name } : undefined), enabled })
}

export function useDuties(name: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'exam-plan', 'duties', name], queryFn: () => api.get<Duties>('/exam-plan/duties', { name }), enabled: enabled && !!name })
}

export function useAdmitCards(examId: string, section: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'exam-plan', 'admit', examId, section],
    queryFn: () => api.get<AdmitCards>(`/exam-plan/admit-cards/${examId}`, section ? { section } : undefined),
    enabled: enabled && !!examId,
  })
}

export function useExamPlanMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = (r?: { preview?: boolean }) => {
    if (!r?.preview) void qc.invalidateQueries({ queryKey: scope })
  }
  return {
    generate: useMutation({ mutationFn: (b: GenerateInput) => api.post<GenerateReport>('/exam-plan/date-sheet/generate', b), onSuccess: done }),
    autoDuties: useMutation({
      mutationFn: (b: { name: string; roomIds: string[]; perRoom: number; dryRun: boolean }) =>
        api.post<{ name: string; preview: boolean; sittings: Array<{ date: string; startTime: string; assigned: number; short: string[] }>; duties: Duties | null }>('/exam-plan/duties/auto', b),
      onSuccess: done,
    }),
    saveDuties: useMutation({ mutationFn: (b: { date: string; startTime: string; items: Array<{ roomId: string; staffId: string }> }) => api.put('/exam-plan/duties', b), onSuccess: () => done() }),
    roomsFromClasses: useMutation({ mutationFn: () => api.post<{ created: number }>('/exam-plan/rooms/from-classes', {}), onSuccess: () => done() }),
  }
}
