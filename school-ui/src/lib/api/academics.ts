import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Page } from './client'
import { useApiScope } from './scope'

export interface Subject {
  id: string
  name: string
  code: string | null
  type: 'Theory' | 'Practical' | 'Both'
  classIds: string[]
}

export interface SubjectTeacherRow {
  subjectId: string
  subjectName: string
  subjectCode: string | null
  staffId: string | null
  staffName: string | null
  periodsPerWeek: number | null
}

/** One section's subject in the school-wide subject allocation. */
export interface AllocationRow {
  classId: string
  classLabel: string
  section: string
  subjectId: string
  subjectName: string
  staffId: string | null
  staffName: string | null
  periodsPerWeek: number | null
}

export interface AllocationKey {
  classId: string
  section: string
  subjectId: string
}

export function useAllocation() {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'allocation'],
    queryFn: () => api.get<{ canManage: boolean; rows: AllocationRow[] }>('/academics/allocation'),
    enabled,
  })
}

export interface Chapter {
  id?: string
  unitNo: number
  unitName: string
  name: string
  topics: string[]
  periods: number | null
  targetMonth: string | null
  sectionsStarted?: string[]
}

export type ChapterStatus = 'NotStarted' | 'InProgress' | 'Completed'

export interface ChapterProgress extends Required<Omit<Chapter, 'sectionsStarted'>> {
  sectionsStarted: string[]
  status: ChapterStatus
  startedOn: string | null
  completedOn: string | null
  periodsTaken: number | null
  note: string | null
  updatedBy: string | null
  updatedAt: string | null
}

export interface SectionProgress {
  canUpdate: boolean
  teacher: string | null
  thisMonth: string
  chapters: ChapterProgress[]
}

export interface TrackerRow {
  classId: string
  classLabel: string
  section: string
  subjectId: string
  subject: string
  teacher: string | null
  total: number
  completed: number
  inProgress: number
  expected: number
  percent: number
  behind: number
  periodsPlanned: number | null
  periodsTaken: number | null
  lastUpdate: string | null
  lastCompleted: string | null
}

export function useSubjects() {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'subjects'],
    queryFn: async () => (await api.get<Page<Subject>>('/subjects', { pageSize: 100 })).items,
    enabled,
  })
}

export function useStaffOptions() {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'staff-options'],
    queryFn: async () => (await api.get<Page<{ id: string; name: string; designation: string; empCode: string; primaryRole?: string }>>('/staff', { pageSize: 100, active: true })).items,
    enabled,
    staleTime: 60_000,
  })
}

export function useSubjectTeachers(classId: string, section: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'subject-teachers', classId, section],
    queryFn: () => api.get<SubjectTeacherRow[]>('/academics/subject-teachers', { classId, section }),
    enabled: enabled && !!classId && !!section,
  })
}

export function useSyllabus(classId: string, subjectId: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'syllabus', classId, subjectId],
    queryFn: () => api.get<Chapter[]>('/academics/syllabus', { classId, subjectId }),
    enabled: enabled && !!classId && !!subjectId,
  })
}

export function useSectionProgress(classId: string, section: string, subjectId: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'syllabus-progress', classId, section, subjectId],
    queryFn: () => api.get<SectionProgress>('/academics/syllabus/progress', { classId, section, subjectId }),
    enabled: enabled && !!classId && !!section && !!subjectId,
    retry: false,
  })
}

export function useTracker(params: { classId?: string; mine?: boolean }) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'syllabus-tracker', params.classId ?? '', params.mine ?? false],
    queryFn: () => api.get<{ thisMonth: string; rows: TrackerRow[] }>('/academics/syllabus/tracker', { classId: params.classId || undefined, mine: params.mine ? 'true' : undefined }),
    enabled,
  })
}

export function useAcademicsMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => qc.invalidateQueries({ queryKey: scope })
  return {
    saveTeachers: useMutation({
      mutationFn: (b: { classId: string; section: string; items: Array<{ subjectId: string; staffId: string | null; periodsPerWeek?: number | null }> }) => api.put<SubjectTeacherRow[]>('/academics/subject-teachers', b),
      onSuccess: done,
    }),
    saveAllocation: useMutation({
      mutationFn: (b: { staffId: string; assign: Array<AllocationKey & { periodsPerWeek: number | null }>; unassign: AllocationKey[] }) => api.put<{ rows: AllocationRow[] }>('/academics/allocation', b),
      onSuccess: done,
    }),
    saveSyllabus: useMutation({ mutationFn: (b: { classId: string; subjectId: string; chapters: Chapter[] }) => api.put<Chapter[]>('/academics/syllabus', b), onSuccess: done }),
    copySyllabus: useMutation({
      mutationFn: (b: { fromSessionId: string; classId?: string }) => api.post<{ chapters: number; subjects: number; from: string }>('/academics/syllabus/copy', b),
      onSuccess: done,
    }),
    saveProgress: useMutation({
      mutationFn: (b: { chapterId: string; section: string; status: ChapterStatus; startedOn?: string | null; completedOn?: string | null; periodsTaken?: number | null; note?: string | null }) =>
        api.put<SectionProgress>('/academics/syllabus/progress', b),
      onSuccess: done,
    }),
    createSubject: useMutation({ mutationFn: (b: Omit<Subject, 'id'>) => api.post<Subject>('/subjects', b), onSuccess: done }),
    updateSubject: useMutation({ mutationFn: ({ id, ...b }: Partial<Subject> & { id: string }) => api.patch<Subject>(`/subjects/${id}`, b), onSuccess: done }),
    removeSubject: useMutation({ mutationFn: (id: string) => api.delete(`/subjects/${id}`), onSuccess: done }),
  }
}

export const monthLabel = (m: string | null) => (m ? new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—')
