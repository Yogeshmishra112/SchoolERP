import { Suspense } from 'react'
import { AdmissionVisualsPage } from '@/components/admissions/visuals-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdmissionVisualsPage />
    </Suspense>
  )
}
