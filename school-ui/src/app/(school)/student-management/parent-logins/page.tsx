import { Suspense } from 'react'
import { ParentLoginsPage } from '@/components/parents/parent-logins-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ParentLoginsPage />
    </Suspense>
  )
}
