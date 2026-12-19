import { Suspense } from 'react'
import { DayBookPage } from '@/components/accounts/day-book-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DayBookPage />
    </Suspense>
  )
}
