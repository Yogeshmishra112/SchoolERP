'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Page } from './client'
import { useApiScope } from './scope'
import { classLabel, fetchClasses, type ApiClass } from '@/lib/screens/sources'

export type EnquiryStatus = 'Open' | 'Follow Up' | 'Converted' | 'Closed'
export const ENQUIRY_STATUSES: EnquiryStatus[] = ['Open', 'Follow Up', 'Converted', 'Closed']

export interface Enquiry {
  id: string
  enquiryNo: string
  enquiryDate: string
  classId: string | null
  classLabel: string
  formNumber: string | null
  source: string | null
  nextFollowUp: string | null
  firstName: string
  middleName: string | null
  lastName: string | null
  name: string
  gender: string | null
  category: string | null
  mobile: string | null
  email: string | null
  fatherName: string | null
  motherName: string | null
  details: Record<string, unknown>
  probability: number | null
  status: EnquiryStatus
  remarks: string | null
  studentId: string | null
  convertedOn: string | null
  counselorId: string | null
  counselor: string | null
  previousSchoolId: string | null
  previousSchool: string | null
  previousClassId: string | null
  previousClass: string | null
  followUps: number
  createdAt: string
}

export interface FollowUp {
  id: string
  followUpDate: string
  note: string
  outcome: 'Follow Up' | 'Closed'
  nextFollowUp: string | null
  by: string | null
  createdAt: string
}

export interface EnquiryDetail extends Enquiry {
  history: FollowUp[]
}

export interface EnquiryStats {
  total: number
  byStatus: Record<EnquiryStatus, number>
  followUpsDue: number
  thisWeek: number
}

export interface PreviousSchool {
  id: string
  name: string
  address: string
  state: string
  district: string
  pin: string | null
  enquiryCount: number
  classes: string[]
}

export interface CounselorRow {
  id: string
  staffId: string
  name: string
  empCode: string | null
  designation: string | null
  mobile: string | null
  classIds: string[]
  classes: string[]
  expense: number
  active: boolean
  assigned: number
  open: number
}

export interface FormFee {
  id: string
  classId: string
  className: string
  amount: number
  commission: number
}

export interface VisualRow {
  id: string
  enquiryNo: string
  studentName: string
  className: string
  counselorId: string | null
  counselor: string
  time: string
  what: string
  mobile: string | null
  status: EnquiryStatus
}

export interface Visuals {
  date: string
  counselorScope: 'mine' | 'all'
  stats: { enquiries: number; followUpsDue: number; convertedThisMonth: number; conversionRate: number }
  counselorView: VisualRow[]
  principalView: VisualRow[]
  managementView: VisualRow[]
}

function useKeys() {
  const { scope, enabled } = useApiScope()
  return { scope, enabled, key: (...parts: unknown[]) => [...scope, 'admissions', ...parts] }
}

export function useEnquiries(params: { q?: string; status?: string; counselorId?: string; due?: boolean; page: number; pageSize?: number }) {
  const { key, enabled } = useKeys()
  return useQuery({
    queryKey: key('enquiries', params),
    queryFn: () => api.get<Page<Enquiry>>('/enquiries', { ...params, q: params.q || undefined, status: params.status || undefined, counselorId: params.counselorId || undefined, due: params.due || undefined, pageSize: params.pageSize ?? 20 }),
    enabled,
    placeholderData: (prev) => prev,
  })
}

export function useEnquiryStats() {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('stats'), queryFn: () => api.get<EnquiryStats>('/enquiries/stats'), enabled })
}

export function useEnquiry(id: string | null) {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('enquiry', id), queryFn: () => api.get<EnquiryDetail>(`/enquiries/${id}`), enabled: enabled && !!id })
}

export function useVisuals(date: string) {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('visuals', date), queryFn: () => api.get<Visuals>('/enquiries/visuals', { date }), enabled })
}

export function usePreviousSchools() {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('previous-schools'), queryFn: () => api.get<{ items: PreviousSchool[] }>('/previous-schools'), enabled })
}

export function useCounselors() {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('counselors'), queryFn: () => api.get<{ items: CounselorRow[] }>('/counselors'), enabled })
}

export function useCounselorStaffChoices(on: boolean) {
  const { key, enabled } = useKeys()
  return useQuery({
    queryKey: key('counselor-staff'),
    queryFn: () => api.get<{ items: Array<{ id: string; name: string; empCode: string; designation: string | null }> }>('/counselors/staff-choices'),
    enabled: enabled && on,
  })
}

export function useFormFees() {
  const { key, enabled } = useKeys()
  return useQuery({ queryKey: key('form-fees'), queryFn: () => api.get<{ items: FormFee[] }>('/admission-form-fees'), enabled })
}

/** This school's classes, in order, with their "Name-Stream" labels. */
export function useSchoolClasses() {
  const { key, enabled } = useKeys()
  return useQuery({
    queryKey: key('classes'),
    queryFn: async () => (await fetchClasses()).map((c: ApiClass) => ({ id: c.id, label: classLabel(c) })),
    enabled,
    staleTime: 60_000,
  })
}

export interface PreviousSchoolInput {
  name: string
  address: string
  state: string
  district: string
  pin?: string
}

/** Every admission write refreshes the school/session scope: lists, counts and dashboards read it. */
export function useAdmissionMutations() {
  const qc = useQueryClient()
  const { scope } = useKeys()
  const o = { onSuccess: () => qc.invalidateQueries({ queryKey: scope }) }
  return {
    updateEnquiry: useMutation({ mutationFn: ({ id, ...b }: { id: string } & Record<string, unknown>) => api.patch<EnquiryDetail>(`/enquiries/${id}`, b), ...o }),
    addFollowUp: useMutation({
      mutationFn: ({ id, ...b }: { id: string; followUpDate: string; note: string; outcome: 'Follow Up' | 'Closed'; nextFollowUp?: string | null }) =>
        api.post<EnquiryDetail>(`/enquiries/${id}/followups`, b),
      ...o,
    }),
    saveSchool: useMutation({ mutationFn: ({ id, ...b }: PreviousSchoolInput & { id?: string }) => (id ? api.patch(`/previous-schools/${id}`, b) : api.post('/previous-schools', b)), ...o }),
    removeSchool: useMutation({ mutationFn: (id: string) => api.delete(`/previous-schools/${id}`), ...o }),
    saveCounselor: useMutation({
      mutationFn: ({ id, ...b }: { id?: string; staffId?: string; classIds: string[]; expense: number; active: boolean }) =>
        id ? api.patch(`/counselors/${id}`, b) : api.post('/counselors', b),
      ...o,
    }),
    removeCounselor: useMutation({ mutationFn: (id: string) => api.delete(`/counselors/${id}`), ...o }),
    saveFormFee: useMutation({
      mutationFn: ({ id, ...b }: { id?: string; classId: string; amount: number; commission: number }) => (id ? api.patch(`/admission-form-fees/${id}`, b) : api.post('/admission-form-fees', b)),
      ...o,
    }),
    removeFormFee: useMutation({ mutationFn: (id: string) => api.delete(`/admission-form-fees/${id}`), ...o }),
  }
}
