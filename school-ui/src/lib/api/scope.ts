'use client'

import { useAuth } from '@/lib/auth/auth-context'

/**
 * Root of every school query key: school and session are part of it, so switching either never
 * shows the other's rows, and invalidating `scope` refreshes the whole school after a write.
 */
export function useApiScope() {
  const { schoolId, sessionId } = useAuth()
  return { scope: ['api', schoolId, sessionId] as const, enabled: !!schoolId && !!sessionId }
}
