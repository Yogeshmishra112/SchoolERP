import { Suspense } from 'react'
import { JoiningApprovalPage } from '@/components/hr/joining-approval-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <JoiningApprovalPage />
    </Suspense>
  )
}
