import { Suspense } from 'react'
import { SessionSettingsPage } from '@/components/sessions/session-settings-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SessionSettingsPage />
    </Suspense>
  )
}
