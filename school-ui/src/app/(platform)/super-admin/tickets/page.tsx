import { Suspense } from 'react'
import type { Metadata } from 'next'
import { TicketInbox } from '@/components/platform/ticket-inbox'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export const metadata: Metadata = { title: 'Tickets · Super Admin' }

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TicketInbox side="vendor" author="Ribhava Support" title="Ticket inbox" description="Bugs, complaints and requests raised by schools. Replying moves an open ticket to In Progress." />
    </Suspense>
  )
}
