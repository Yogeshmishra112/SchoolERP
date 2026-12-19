import { Suspense } from 'react'
import { ReceiptView } from '@/components/fees/receipt-view'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReceiptView />
    </Suspense>
  )
}
