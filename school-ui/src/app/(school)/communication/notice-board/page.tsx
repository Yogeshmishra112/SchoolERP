import { Suspense } from 'react'
import { NoticeBoardPage } from '@/components/communication/notice-board-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NoticeBoardPage />
    </Suspense>
  )
}
