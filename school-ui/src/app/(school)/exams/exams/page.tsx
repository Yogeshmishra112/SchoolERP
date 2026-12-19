import { Suspense } from 'react'
import { ExamsPage } from '@/components/exams/exams-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExamsPage />
    </Suspense>
  )
}
