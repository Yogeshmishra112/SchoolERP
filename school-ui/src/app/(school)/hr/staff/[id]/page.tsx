import { Suspense } from 'react'
import { StaffProfile } from '@/components/profiles/staff-profile'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { placeholderParams } from '@/lib/platform/seed-ids'

export function generateStaticParams() {
  return placeholderParams()
}

async function Profile({ params }: { params: PageProps<'/hr/staff/[id]'>['params'] }) {
  const { id } = await params
  return <StaffProfile id={id} />
}

export default function Page(props: PageProps<'/hr/staff/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Profile params={props.params} />
    </Suspense>
  )
}
