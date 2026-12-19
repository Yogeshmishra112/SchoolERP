import { Suspense } from 'react'
import { DateSheetPage } from '@/components/exams/date-sheet-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DateSheetPage />
    </Suspense>
  )
}
