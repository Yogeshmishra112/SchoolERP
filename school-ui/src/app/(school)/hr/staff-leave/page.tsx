import { Suspense } from 'react'
import { StaffLeavePage } from '@/components/hr/staff-leave-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffLeavePage />
    </Suspense>
  )
}
