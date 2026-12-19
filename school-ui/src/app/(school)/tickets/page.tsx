import { Suspense } from 'react'
import { SchoolTickets } from '@/components/platform/school-tickets'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SchoolTickets />
    </Suspense>
  )
}
