import { Suspense } from 'react'
import { StaffAttendancePage } from '@/components/hr/staff-attendance-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffAttendancePage />
    </Suspense>
  )
}
