import { Suspense } from 'react'
import { CollectFee } from '@/components/fees/collect-fee'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CollectFee />
    </Suspense>
  )
}
