import { Suspense } from 'react'
import { SchoolDetail } from '@/components/platform/school-detail'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { placeholderParams } from '@/lib/platform/seed-ids'

export function generateStaticParams() {
  return placeholderParams()
}

async function Detail({ params }: { params: PageProps<'/super-admin/schools/[id]'>['params'] }) {
  const { id } = await params
  return <SchoolDetail id={id} />
}

export default function Page(props: PageProps<'/super-admin/schools/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail params={props.params} />
    </Suspense>
  )
}
