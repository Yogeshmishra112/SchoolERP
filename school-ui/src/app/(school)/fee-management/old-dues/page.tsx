import { Suspense } from 'react'
import { OldDuesPage } from '@/components/sessions/old-dues-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OldDuesPage />
    </Suspense>
  )
}
