'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

export interface ApiStaffDetail {
  id: string
  empCode: string
  name: string
  firstName: string
  middleName: string | null
  lastName: string | null
  gender: string | null
  primaryRole: string
  designation: string
  departmentId: string | null
  department: string
  mobile: string
  email: string | null
  joiningDate: string | null
  employmentType: string | null
  paymentMode: string | null
  biometricId: string
  salary: number
  active: boolean
  hasLogin: boolean
  maritalStatus?: string | null
  dob?: string | null
  altMobile?: string | null
  pan?: string | null
  address?: { current?: { line?: string | null; city?: string | null; state?: string | null; pin?: string | null } }
  bank?: Record<string, string | null>
  leaveBalance?: Record<string, number>
}

export interface StaffAccess {
  staffId: string
  name: string
  login: string | null
  role: string
  enabled: boolean
  hasLogin: boolean
  permissions: string[]
  defaults: string[]
}

export function useStaff(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'staff', id], queryFn: () => api.get<ApiStaffDetail>(`/staff/${id}`), enabled: enabled && !!id, retry: false })
}

export function useStaffAccess(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'staff-access', id], queryFn: () => api.get<StaffAccess>(`/staff/${id}/access`), enabled: enabled && !!id, retry: false })
}

export function useStaffMutations(id: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const refresh = () => qc.invalidateQueries({ queryKey: scope })
  return {
    update: useMutation({ mutationFn: (body: Record<string, unknown>) => api.patch<ApiStaffDetail>(`/staff/${id}`, body), onSuccess: refresh }),
    setAccess: useMutation({
      mutationFn: (body: { enabled: boolean; permissions: string[]; password?: string }) => api.put<StaffAccess>(`/staff/${id}/access`, body),
      onSuccess: refresh,
    }),
  }
}
