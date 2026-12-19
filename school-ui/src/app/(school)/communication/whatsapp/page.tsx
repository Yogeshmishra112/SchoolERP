import { Suspense } from 'react'
import { MessagingPage } from '@/components/communication/messaging-page'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MessagingPage channel="WhatsApp" />
    </Suspense>
  )
}
