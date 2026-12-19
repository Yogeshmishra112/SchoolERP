import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { GettingStartedPage } from '@/components/onboarding/getting-started-page'

export const metadata: Metadata = { title: 'Getting started' }

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GettingStartedPage />
    </Suspense>
  )
}
