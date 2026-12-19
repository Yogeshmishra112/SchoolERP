'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, requestBlob } from './client'
import { useApiScope } from './scope'
import type { ApiStudent } from './students'

export type PhotoKind = 'student' | 'father' | 'mother' | 'guardian'

export const PHOTO_MAX_BYTES = 512 * 1024

/** The version of a photo the student has ("student:1765…" → "1765…"), or null when there is none. */
export function photoVersion(s: Pick<ApiStudent, 'photos'> | null | undefined, kind: PhotoKind): string | null {
  const hit = (s?.photos ?? []).find((p) => p.startsWith(`${kind}:`))
  return hit ? hit.slice(kind.length + 1) : null
}

/** An object URL for a stored photo, or null. Keyed by version, so a replaced photo is fetched again. */
export function usePhoto(studentId: string | null, kind: PhotoKind, version: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'photo', studentId, kind, version],
    queryFn: async () => {
      const blob = await requestBlob(`/students/${studentId}/photos/${kind}`)
      return blob ? URL.createObjectURL(blob) : null
    },
    enabled: enabled && !!studentId && !!version,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  })
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('Could not read the file'))
    r.readAsDataURL(blob)
  })
}

/**
 * Turns a chosen file into a PNG/JPG data URL of at most 0.5 MB. A larger photo is scaled down
 * (longest side 800 px, JPG) rather than refused, since phone pictures are usually several MB.
 */
export async function readPhotoFile(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg'].includes(file.type)) throw new Error('Choose a PNG or JPG image')
  if (file.size <= PHOTO_MAX_BYTES) return readAsDataUrl(file)
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Could not open the image'))
      i.src = url
    })
    for (const side of [800, 600, 400]) {
      const scale = Math.min(1, side / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
      if (blob && blob.size <= PHOTO_MAX_BYTES) return readAsDataUrl(blob)
    }
    throw new Error('The photo is too large even after shrinking it. Choose a smaller one.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function usePhotoMutations(studentId: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => qc.invalidateQueries({ queryKey: scope })
  return {
    save: useMutation({
      mutationFn: ({ kind, dataUrl }: { kind: PhotoKind; dataUrl: string }) => api.put<{ kind: string; bytes: number }>(`/students/${studentId}/photos/${kind}`, { dataUrl }),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (kind: PhotoKind) => api.delete(`/students/${studentId}/photos/${kind}`), onSuccess: done }),
  }
}

export interface HistoryItem {
  id: string
  action: string
  at: string
  by: string | null
  fields: string[]
}

export function useStudentHistory(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'student-history', id],
    queryFn: () => api.get<{ items: HistoryItem[] }>(`/students/${id}/history`),
    enabled: enabled && !!id,
  })
}

export interface AadhaarMatch {
  id: string
  name: string
  admissionNo: string
  fatherName: string | null
  dob: string
  mobile: string
  status: string
  enrolledThisSession: boolean
  classLabel: string | null
  lastSession: string | null
  lastClass: string | null
}

export function useAadhaarCheck(aadhaar: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'aadhaar-check', aadhaar],
    queryFn: () => api.get<{ matches: AadhaarMatch[] }>('/students/aadhaar-check', { aadhaar }),
    enabled: enabled && /^\d{12}$/.test(aadhaar),
    staleTime: 0,
  })
}

export function useEnrolStudent(id: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: (body: { classId: string; section: string; rollNo?: number | null; admissionDate?: string; feeStart?: 'session' | 'admission' }) =>
      api.post<ApiStudent>(`/students/${id}/enrol`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

export const ID_CARD_DESIGNS = ['classic', 'vertical', 'minimal'] as const
export type IdCardDesign = (typeof ID_CARD_DESIGNS)[number]
export const ID_CARD_FIELDS = ['class', 'roll', 'admissionNo', 'dob', 'father', 'mobile', 'address', 'bloodGroup', 'qr'] as const
export type IdCardField = (typeof ID_CARD_FIELDS)[number]
export const ID_CARD_FIELD_LABELS: Record<IdCardField, string> = {
  class: 'Class & section',
  roll: 'Roll number',
  admissionNo: 'Admission number',
  dob: 'Date of birth',
  father: "Father's name",
  mobile: 'Mobile',
  address: 'Address',
  bloodGroup: 'Blood group',
  qr: 'QR code',
}

export interface IdCardSettings {
  design: IdCardDesign
  accent: string
  fields: IdCardField[]
  signatory: string
  validTill: string | null
  note: string
  /** Version of the principal's signature image (null = none uploaded). Read-only. */
  signature?: string | null
}

export function useIdCardSettings() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'id-card-settings'], queryFn: () => api.get<IdCardSettings>('/school/id-card'), enabled })
}

export function useSaveIdCardSettings() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: (body: IdCardSettings) => api.put<IdCardSettings>('/school/id-card', body),
    onSuccess: (data) => qc.setQueryData([...scope, 'id-card-settings'], data),
  })
}

/** The principal's signature (object URL), stored once for the whole school. Keyed by version. */
export function useSignature(version: string | null | undefined) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'school-signature', version],
    queryFn: async () => {
      const blob = await requestBlob('/school/images/signature')
      return blob ? URL.createObjectURL(blob) : null
    },
    enabled: enabled && !!version,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  })
}

export function useSignatureMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => qc.invalidateQueries({ queryKey: [...scope, 'id-card-settings'] })
  return {
    save: useMutation({ mutationFn: (dataUrl: string) => api.put('/school/images/signature', { dataUrl }), onSuccess: done }),
    remove: useMutation({ mutationFn: () => api.delete('/school/images/signature'), onSuccess: done }),
  }
}

export interface SchoolProfile {
  id: string
  code: string
  name: string
  shortName: string | null
  address: string
  city: string
  state: string
  pincode: string | null
  phone: string | null
  email: string | null
  affiliationNo: string | null
  udiseCode: string | null
  logoUrl: string | null
}

export function useSchoolProfile() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'school-profile'], queryFn: () => api.get<SchoolProfile>('/school/profile'), enabled, staleTime: 5 * 60_000 })
}
