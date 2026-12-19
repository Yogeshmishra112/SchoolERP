import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Page } from './client'
import { useApiScope } from './scope'

export type CertificateType = 'TC' | 'Bonafide' | 'Character' | 'Fee'

export interface Certificate {
  id: string
  type: CertificateType
  source: 'Issued' | 'Offline'
  certNo: string
  issueDate: string
  status: 'Issued' | 'Cancelled'
  studentId: string | null
  studentName: string
  admissionNo: string | null
  classLabel: string | null
  session: string
  details: Record<string, string | number | boolean | null>
  cancelReason: string | null
  createdAt: string
}

export const CERTIFICATE_TITLE: Record<CertificateType, string> = {
  TC: 'Transfer Certificate',
  Bonafide: 'Bonafide Certificate',
  Character: 'Character Certificate',
  Fee: 'Fee Certificate',
}

export function useCertificate(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'certificate', id], queryFn: () => api.get<Certificate>(`/certificates/${id}`), enabled: enabled && !!id, retry: false })
}

export function useCertificateMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => qc.invalidateQueries({ queryKey: scope })
  return {
    issue: useMutation({
      mutationFn: (body: { type: CertificateType; studentId: string; issueDate?: string; details: Record<string, unknown>; allowDues?: boolean }) => api.post<Certificate>('/certificates', body),
      onSuccess: done,
    }),
    offline: useMutation({ mutationFn: (body: Record<string, unknown>) => api.post<Certificate>('/certificates/offline', body), onSuccess: done }),
    cancel: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post<Certificate & { reactivated: boolean }>(`/certificates/${id}/cancel`, { reason }), onSuccess: done }),
  }
}

export const listCertificates = (params: Record<string, string | number | undefined>) => api.get<Page<Certificate>>('/certificates', params)
