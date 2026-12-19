import { Suspense } from 'react'
import { HomeworkPage } from '@/components/homework/homework-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HomeworkPage />
    </Suspense>
  )
}
