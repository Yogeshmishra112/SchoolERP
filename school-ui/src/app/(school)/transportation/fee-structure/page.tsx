import { Suspense } from 'react'
import { RoutesPage } from '@/components/transport/routes-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RoutesPage feesOnly />
    </Suspense>
  )
}
