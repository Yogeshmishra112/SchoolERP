import { Suspense } from 'react'
import { AdmitCardPage } from '@/components/exams/admit-card-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdmitCardPage />
    </Suspense>
  )
}
