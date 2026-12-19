import { Suspense } from 'react'
import { BulkEditPage } from '@/components/students/bulk-edit-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BulkEditPage />
    </Suspense>
  )
}
