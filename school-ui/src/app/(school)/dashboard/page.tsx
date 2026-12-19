import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { Dashboard } from '@/components/dashboard/dashboard'

export const metadata: Metadata = { title: 'Dashboard' }

export default function Page() {
  // Reads today's date while rendering, so it streams in at request time.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  )
}
