import { Suspense } from 'react'
import { TransferCertificatePage } from '@/components/certificates/certificates-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TransferCertificatePage />
    </Suspense>
  )
}
