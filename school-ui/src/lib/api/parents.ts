import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { useApiScope } from './scope'

/** Office side of parent logins (Student Management › Parent Logins). */

export interface ParentRow {
  id: string
  mobile: string
  name: string
  active: boolean
  /** Still on the temporary password: has not signed in and set their own yet. */
  mustChangePassword: boolean
  lastLoginAt: string | null
  passwordIssuedAt: string | null
  children: string[]
}

export interface ParentOverview {
  /** shortName is the name the app installs with; appName is the one the school typed (null: from the Short Name). */
  school: { code: string; shortName: string; name: string; appName: string | null; schoolShortName: string | null }
  counts: { total: number; waiting: number; signedIn: number; blocked: number; pendingFamilies: number; studentsWithoutMobile: number; unlinkedStudents: number }
  total: number
  page: number
  pageSize: number
  items: ParentRow[]
}

/** One family on a printed slip. The temporary password is shown once and never stored readable. */
export interface IssuedLogin {
  id: string
  mobile: string
  name: string
  children: string[]
  tempPassword: string
}

export type ParentStatus = 'all' | 'waiting' | 'signed-in' | 'blocked'

export function useParentOverview(params: { search: string; status: ParentStatus; page: number }) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'parents', params],
    queryFn: () => api.get<ParentOverview>('/parents', { search: params.search || undefined, status: params.status, page: params.page }),
    enabled,
    placeholderData: keepPreviousData,
  })
}

export function useStudentsWithoutMobile(on: boolean) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'parents', 'without-mobile'],
    queryFn: () => api.get<Array<{ id: string; name: string; admissionNo: string; classLabel: string | null; section: string | null; mobile: string | null }>>('/parents/without-mobile'),
    enabled: enabled && on,
  })
}

export function useParentMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => qc.invalidateQueries({ queryKey: [...scope, 'parents'] })
  return {
    sync: useMutation({ mutationFn: () => api.post<{ created: IssuedLogin[]; linked: number; unlinked: number; studentsWithoutMobile: number }>('/parents/sync'), onSuccess: done }),
    reset: useMutation({ mutationFn: (id: string) => api.post<IssuedLogin>(`/parents/${id}/reset-password`), onSuccess: done }),
    setAppName: useMutation({ mutationFn: (name: string | null) => api.put<{ appName: string | null; shortName: string }>('/parents/app-name', { name }), onSuccess: done }),
    setActive: useMutation({ mutationFn: ({ id, active }: { id: string; active: boolean }) => api.put(`/parents/${id}`, { active }), onSuccess: done }),
  }
}

/** The parent app's address for a school, on this site. */
export function parentAppUrl(code: string) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  return `${origin}/p/${code.toLowerCase()}`
}
