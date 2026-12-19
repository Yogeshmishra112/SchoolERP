import { Suspense } from 'react'
import { IdCardPage } from '@/components/students/id-card-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <IdCardPage />
    </Suspense>
  )
}
