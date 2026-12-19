import { Suspense } from 'react'
import { FormFeesPage } from '@/components/admissions/admission-masters'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FormFeesPage />
    </Suspense>
  )
}
