import { Suspense } from 'react'
import { PermissionPage } from '@/components/access/permission-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PermissionPage />
    </Suspense>
  )
}
