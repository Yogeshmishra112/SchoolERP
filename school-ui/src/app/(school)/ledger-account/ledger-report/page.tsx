import { Suspense } from 'react'
import { LedgerPage } from '@/components/accounts/ledger-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LedgerPage />
    </Suspense>
  )
}
