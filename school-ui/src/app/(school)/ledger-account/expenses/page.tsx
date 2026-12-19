import { Suspense } from 'react'
import { ExpensesPage } from '@/components/accounts/expenses-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExpensesPage />
    </Suspense>
  )
}
