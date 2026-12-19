import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export const EXAM_KINDS = ['Unit Test', 'Class Test', 'Half Yearly', 'Pre Board', 'Annual', 'Other'] as const
export type ExamKind = (typeof EXAM_KINDS)[number]
export type ExamStatus = 'Draft' | 'Open' | 'Locked' | 'Published'
export type ResultStatus = 'Pass' | 'Compartment' | 'Fail' | 'Pending' | 'NotSet'

export const STATUS_LABEL: Record<ExamStatus, string> = { Draft: 'Draft', Open: 'Marks entry open', Locked: 'Locked', Published: 'Published' }
export const STATUS_TONE: Record<ExamStatus, 'neutral' | 'info' | 'warning' | 'success'> = { Draft: 'neutral', Open: 'info', Locked: 'warning', Published: 'success' }
export const RESULT_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = { Pass: 'success', Compartment: 'warning', Fail: 'danger', Pending: 'neutral', NotSet: 'neutral' }
/** What moving an exam to a status is called on its button. */
export const MOVE_LABEL: Record<ExamStatus, string> = { Draft: 'Back to draft', Open: 'Open marks entry', Locked: 'Lock marks', Published: 'Publish result' }

export interface GradeBand {
  min: number
  grade: string
  remark?: string
}

export interface ExamSettings {
  passPercent: number
  compartmentMax: number
  grades: GradeBand[]
  showRank: boolean
  saved: boolean
}

export interface ExamRow {
  id: string
  name: string
  kind: ExamKind
  classId: string
  classLabel: string
  sections: string[]
  startDate: string | null
  endDate: string | null
  status: ExamStatus
  weight: number
  papers: number
  marksEntered: number
  marksExpected: number
}

export interface PaperInput {
  subjectId: string
  maxTheory: number
  maxPractical: number
  passMarks: number | null
  examDate: string | null
}

export interface ExamInput {
  name: string
  kind: ExamKind
  classId: string
  sections: string[]
  startDate: string | null
  endDate: string | null
  weight: number
  note: string | null
  subjects: PaperInput[]
}

export interface ExamDetail extends Omit<ExamInput, 'subjects'> {
  id: string
  classLabel: string
  status: ExamStatus
  canManage: boolean
  moves: ExamStatus[]
  subjects: Array<
    PaperInput & {
      id: string
      subjectName: string
      sections: Array<{ section: string; entered: number; students: number; teacher: string | null; canEnter: boolean }>
    }
  >
}

export interface MarksSheet {
  exam: { id: string; name: string; status: ExamStatus; classLabel: string; section: string }
  paper: { subjectId: string; subjectName: string; maxTheory: number; maxPractical: number; passMarks: number }
  canEdit: boolean
  rows: Array<{ studentId: string; rollNo: number | null; name: string; admissionNo: string; status: string; theory: number | null; practical: number | null; absent: boolean }>
}

export interface MyPaper {
  examId: string
  examName: string
  status: ExamStatus
  classLabel: string
  section: string
  subjectId: string
  subjectName: string
  examDate: string | null
  entered: number
  students: number
}

export interface ResultRow {
  studentId: string
  section: string
  rollNo: number | null
  name: string
  admissionNo: string
  percent: number | null
  obtained?: number
  max?: number
  grade: string | null
  result: ResultStatus
  failed: string[]
  cells: Array<number | 'AB' | null>
  rank: number | null
}

export interface Results {
  classLabel: string
  exam: { id: string; name: string; status: ExamStatus } | null
  finalExams: Array<{ id: string; name: string; weight: number; status: ExamStatus }>
  exams: Array<{ id: string; name: string; status: ExamStatus; weight: number }>
  columns: Array<{ subjectId: string; subjectName: string; max: number | null }>
  rules: { passPercent: number; compartmentMax: number; showRank: boolean }
  summary: { students: number; pass: number; compartment: number; fail: number; pending: number }
  rows: ResultRow[]
}

export interface ReportPaper {
  subjectId: string
  subjectName: string
  maxTheory: number
  maxPractical: number
  max: number
  passMarks: number
  theory: number | null
  practical: number | null
  obtained: number | null
  absent: boolean
  pending: boolean
  percent: number | null
  grade: string | null
  passed: boolean | null
}

export interface ReportCard {
  session: string
  student: { studentId: string; name: string; admissionNo: string; rollNo: number | null; fatherName: string | null; motherName: string | null; dob: string; gender: string | null; classLabel: string; section: string; classId: string }
  attendance: { present: number; total: number }
  rules: { passPercent: number; grades: GradeBand[]; showRank: boolean }
  exams: Array<{ id: string; name: string; kind: string; status: ExamStatus; weight: number; obtained: number; max: number; percent: number | null; grade: string | null; result: ResultStatus; rank: number | null; remark: string | null; papers: ReportPaper[] }>
  final: null | {
    percent: number | null
    grade: string | null
    result: ResultStatus
    subjects: Array<{ subjectId: string; subjectName: string; percent: number | null; passed: boolean | null }>
    failedSubjects: string[]
    exams: Array<{ name: string; weight: number; status: ExamStatus }>
  }
}

export function useExamSettings() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'exam-settings'], queryFn: () => api.get<ExamSettings>('/exams/settings'), enabled })
}

export function useExams(classId?: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'exams', classId ?? ''], queryFn: () => api.get<ExamRow[]>('/exams', { classId: classId || undefined }), enabled })
}

export function useExam(id: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'exam', id], queryFn: () => api.get<ExamDetail>(`/exams/${id}`), enabled: enabled && !!id, retry: false })
}

export function useMarksSheet(examId: string, section: string, subjectId: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'exam-marks', examId, section, subjectId],
    queryFn: () => api.get<MarksSheet>(`/exams/${examId}/marks`, { section, subjectId }),
    enabled: enabled && !!examId && !!section && !!subjectId,
    retry: false,
  })
}

export function useMyPapers() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'exam-my-papers'], queryFn: () => api.get<MyPaper[]>('/exams/my-papers'), enabled })
}

export function useResults(classId: string, section: string, examId: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'exam-results', classId, section, examId],
    queryFn: () => api.get<Results>('/exams/results', { classId, section: section || undefined, examId: examId || undefined }),
    enabled: enabled && !!classId,
  })
}

export function useReportCard(studentId: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'report-card', studentId], queryFn: () => api.get<ReportCard>(`/exams/report-card/${studentId}`), enabled: enabled && !!studentId, retry: false })
}

export function useRemarks(examId: string, section: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'exam-remarks', examId, section],
    queryFn: () => api.get<{ canEdit: boolean; rows: Array<{ studentId: string; rollNo: number | null; name: string; remark: string }> }>(`/exams/${examId}/remarks`, { section }),
    enabled: enabled && !!examId && !!section,
  })
}

export function useExamMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => qc.invalidateQueries({ queryKey: scope })
  return {
    saveSettings: useMutation({ mutationFn: (b: Omit<ExamSettings, 'saved'>) => api.put<ExamSettings>('/exams/settings', b), onSuccess: done }),
    create: useMutation({ mutationFn: (b: ExamInput) => api.post<ExamDetail>('/exams', b), onSuccess: done }),
    update: useMutation({ mutationFn: ({ id, ...b }: ExamInput & { id: string }) => api.put<ExamDetail>(`/exams/${id}`, b), onSuccess: done }),
    setStatus: useMutation({ mutationFn: ({ id, status }: { id: string; status: ExamStatus }) => api.patch<ExamDetail>(`/exams/${id}/status`, { status }), onSuccess: done }),
    copy: useMutation({
      mutationFn: ({ id, ...b }: { id: string; toClassIds: string[]; name?: string }) => api.post<{ created: Array<{ classLabel: string; papers: number; skipped: number }> }>(`/exams/${id}/copy`, b),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.delete(`/exams/${id}`), onSuccess: done }),
    saveMarks: useMutation({
      mutationFn: ({ id, ...b }: { id: string; section: string; subjectId: string; rows: Array<{ studentId: string; theory: number | null; practical: number | null; absent: boolean }> }) =>
        api.put<{ saved: number; cleared: number }>(`/exams/${id}/marks`, b),
      onSuccess: done,
    }),
    saveRemarks: useMutation({
      mutationFn: ({ id, section, items }: { id: string; section: string; items: Array<{ studentId: string; remark: string }> }) => api.put(`/exams/${id}/remarks?section=${encodeURIComponent(section)}`, { items }),
      onSuccess: done,
    }),
  }
}

export const fmtMarks = (n: number | null | undefined) => (n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, ''))
