import { Suspense } from 'react'
import { StudentProfile } from '@/components/profiles/student-profile'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { placeholderParams } from '@/lib/platform/seed-ids'

export function generateStaticParams() {
  return placeholderParams()
}

async function Profile({ params }: { params: PageProps<'/student-management/students/[id]'>['params'] }) {
  const { id } = await params
  return <StudentProfile id={id} />
}

export default function Page(props: PageProps<'/student-management/students/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Profile params={props.params} />
    </Suspense>
  )
}
