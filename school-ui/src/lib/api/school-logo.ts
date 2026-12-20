'use client'

import { useQuery } from '@tanstack/react-query'
import { requestBlob } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'

/** Query key of the open school's logo: Settings › School logo refreshes it after an upload or removal. */
export const schoolLogoKey = (scope: readonly unknown[]) => [...scope, 'school-image', 'logo']

/** The open school's logo (object URL), or null when it has none. Shown in the sidebar and Settings. */
export function useSchoolLogo() {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: schoolLogoKey(scope),
    queryFn: async () => {
      const blob = await requestBlob('/school/images/logo')
      return blob ? URL.createObjectURL(blob) : null
    },
    enabled,
    staleTime: 30 * 60_000,
    meta: { inlineError: true },
  })
}
