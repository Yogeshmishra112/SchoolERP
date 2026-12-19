import { Suspense } from 'react'
import { UserGuidePage } from '@/components/guide/user-guide-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UserGuidePage />
    </Suspense>
  )
}
