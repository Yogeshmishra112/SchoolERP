import { Suspense } from 'react'
import { SyllabusProgressPage } from '@/components/academics/syllabus-progress'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SyllabusProgressPage />
    </Suspense>
  )
}
