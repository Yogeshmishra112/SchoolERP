import { Suspense } from 'react'
import { EnquiriesPage } from '@/components/admissions/enquiries-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EnquiriesPage />
    </Suspense>
  )
}
