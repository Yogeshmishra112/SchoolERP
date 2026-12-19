import { Suspense } from 'react'
import { ExamDetailPage } from '@/components/exams/exam-detail'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExamDetailPage />
    </Suspense>
  )
}
