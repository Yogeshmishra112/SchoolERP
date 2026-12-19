import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { FormPage } from '@/components/screens/form-page'
import { ENQUIRY_FORM } from '@/lib/screens/forms'

export const metadata: Metadata = { title: 'New Enquiry' }

export default function Page() {
  // Reads today's date while rendering, so it streams in at request time.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FormPage form={ENQUIRY_FORM} backHref="/admission-enquiry/enquiry" backLabel="Enquiry" action="enquiry" />
    </Suspense>
  )
}
