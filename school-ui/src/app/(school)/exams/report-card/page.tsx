import { Suspense } from 'react'
import { ReportCardPage } from '@/components/exams/report-card-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportCardPage />
    </Suspense>
  )
}
