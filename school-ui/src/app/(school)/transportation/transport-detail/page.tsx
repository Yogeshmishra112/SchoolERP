import { Suspense } from 'react'
import { VehiclesPage } from '@/components/transport/vehicles-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <VehiclesPage />
    </Suspense>
  )
}
