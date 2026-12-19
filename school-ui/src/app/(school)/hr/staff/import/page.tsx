import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { StaffImportPage } from '@/components/staff/staff-import-page'

export const metadata: Metadata = { title: 'Import staff' }

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffImportPage />
    </Suspense>
  )
}
