import { Suspense } from 'react'
import { MarkAttendance } from '@/components/attendance/mark-attendance'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MarkAttendance />
    </Suspense>
  )
}
