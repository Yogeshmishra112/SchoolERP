import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/lib/auth/auth-context'
import { api } from './client'
import { useApiScope } from './scope'

export interface SetupStep {
  key: string
  title: string
  done: boolean
  optional: boolean
  detail: string
  href: string
}
export interface SetupChecklist {
  steps: SetupStep[]
  done: number
  total: number
  ready: boolean
}

/** Getting started: worked out live from the school's data, so it needs no saving. */
export function useSetupChecklist() {
  const { scope, enabled } = useApiScope()
  const { hasPermission } = useAuth()
  return useQuery({
    queryKey: [...scope, 'onboarding'],
    queryFn: () => api.get<SetupChecklist>('/onboarding/checklist'),
    enabled: enabled && hasPermission('school.manage'),
    staleTime: 60_000,
  })
}
