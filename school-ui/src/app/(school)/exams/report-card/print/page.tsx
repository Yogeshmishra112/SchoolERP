import { Suspense } from 'react'
import { ReportCardPrintPage } from '@/components/exams/report-card-print'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportCardPrintPage />
    </Suspense>
  )
}
