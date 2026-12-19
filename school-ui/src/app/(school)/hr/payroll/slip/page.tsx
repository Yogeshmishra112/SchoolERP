import { Suspense } from 'react'
import { PayslipView } from '@/components/hr/payslip-view'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayslipView />
    </Suspense>
  )
}
