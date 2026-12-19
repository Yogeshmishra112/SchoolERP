import { Suspense } from 'react'
import { TimetablePage } from '@/components/academics/timetable-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TimetablePage />
    </Suspense>
  )
}
