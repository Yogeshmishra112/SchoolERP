import { Suspense } from 'react'
import { SyllabusPage } from '@/components/academics/syllabus-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SyllabusPage />
    </Suspense>
  )
}
