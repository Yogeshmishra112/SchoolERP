import { Suspense } from 'react'
import { CounselorsPage } from '@/components/admissions/admission-masters'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CounselorsPage />
    </Suspense>
  )
}
