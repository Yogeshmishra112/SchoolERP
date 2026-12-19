import { Suspense } from 'react'
import { MiscCertificatePage } from '@/components/certificates/certificates-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MiscCertificatePage />
    </Suspense>
  )
}
