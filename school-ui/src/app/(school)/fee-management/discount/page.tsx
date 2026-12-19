import { Suspense } from 'react'
import { DiscountPage } from '@/components/fees/discount-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DiscountPage />
    </Suspense>
  )
}
