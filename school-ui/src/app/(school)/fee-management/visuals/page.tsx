import { Suspense } from 'react'
import { FeeReportPage } from '@/components/fees/fee-report-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FeeReportPage visuals />
    </Suspense>
  )
}
