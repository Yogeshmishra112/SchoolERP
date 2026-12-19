import { Suspense } from 'react'
import { CheckAadhaarPage } from '@/components/students/check-aadhaar'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CheckAadhaarPage />
    </Suspense>
  )
}
