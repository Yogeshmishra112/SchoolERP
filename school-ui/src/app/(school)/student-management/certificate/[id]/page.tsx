import { Suspense } from 'react'
import { CertificateView } from '@/components/certificates/certificate-view'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { placeholderParams } from '@/lib/platform/seed-ids'

export function generateStaticParams() {
  return placeholderParams()
}

async function View({ params }: { params: PageProps<'/student-management/certificate/[id]'>['params'] }) {
  const { id } = await params
  return <CertificateView id={id} />
}

export default function Page(props: PageProps<'/student-management/certificate/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <View params={props.params} />
    </Suspense>
  )
}
