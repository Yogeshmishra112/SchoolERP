import { Suspense } from 'react'
import { AttendanceDashboard } from '@/components/attendance/attendance-dashboard'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AttendanceDashboard />
    </Suspense>
  )
}
