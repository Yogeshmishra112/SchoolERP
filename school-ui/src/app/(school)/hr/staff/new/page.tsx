import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { FormPage } from '@/components/screens/form-page'
import { STAFF_FORM } from '@/lib/screens/forms'

export const metadata: Metadata = { title: 'Add Staff' }

export default function Page() {
  // Reads today's date while rendering, so it streams in at request time.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FormPage form={STAFF_FORM} backHref="/hr/staff-management" backLabel="Staff Management" action="staff" />
    </Suspense>
  )
}
