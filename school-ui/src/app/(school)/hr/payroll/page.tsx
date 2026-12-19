import { Suspense } from 'react'
import { PayrollPage } from '@/components/hr/payroll-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayrollPage />
    </Suspense>
  )
}
