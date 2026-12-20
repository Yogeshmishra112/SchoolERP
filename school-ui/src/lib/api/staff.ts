'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, requestBlob } from './client'
import { useApiScope } from './scope'

export interface ApiStaffDetail {
  id: string
  /** When the photo last changed; null: no photo. */
  photoVersion: string | null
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

export interface AccessOverviewRow {
  id: string
  empCode: string
  name: string
  designation: string | null
  primaryRole: string | null
  role: string
  login: string | null
  hasLogin: boolean
  enabled: boolean
  self: boolean
  permissions: string[]
}

export interface AccessOverview {
  groups: Record<string, string[]>
  roleDefaults: Record<string, string[]>
  staff: AccessOverviewRow[]
}

/** Access Control: the permission catalogue, role defaults and every active staff member's access. */
export function useAccessOverview() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'access-overview'], queryFn: () => api.get<AccessOverview>('/permissions/overview'), enabled, retry: false })
}

/** Saves one staff member's login switch and permissions, then refreshes every staff view. */
export function useSetStaffAccess() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; enabled: boolean; permissions: string[]; password?: string }) => api.put<StaffAccess>(`/staff/${id}/access`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
}

/** A staff member's photo (object URL), fetched again only when photoVersion changes. */
export function useStaffPhoto(id: string | null | undefined, version: string | null | undefined) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'staff-photo', id, version],
    queryFn: async () => {
      const blob = await requestBlob(`/staff/${id}/photo?v=${encodeURIComponent(version!)}`)
      return blob ? URL.createObjectURL(blob) : null
    },
    enabled: enabled && !!id && !!version,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  })
}

/** Set or remove a staff photo (HR, or the staff member); refreshes the profile, lists and the sidebar. */
export function useStaffPhotoMutations(id: string) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const refresh = () => qc.invalidateQueries({ queryKey: [...scope, 'staff'] })
  return {
    save: (dataUrl: string) => api.put<{ photoVersion: string | null }>(`/staff/${id}/photo`, { dataUrl }).then(refresh),
    remove: () => api.delete(`/staff/${id}/photo`).then(refresh),
  }
}
