import { Suspense } from 'react'
import { RidersPage } from '@/components/transport/riders-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RidersPage />
    </Suspense>
  )
}
