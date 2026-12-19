import { Suspense } from 'react'
import { ComplaintsPage } from '@/components/complaints/complaints'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ComplaintsPage />
    </Suspense>
  )
}
