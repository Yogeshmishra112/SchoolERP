import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { PageSkeleton } from '@/components/shared/page-skeleton'
import { ScreenPage } from '@/components/screens/screen-page'
import { screens, screenRoutes } from '@/lib/screens/registry'

export function generateStaticParams() {
  return screenRoutes.map((route) => ({ slug: route.slice(1).split('/') }))
}

async function Screen({ params }: { params: PageProps<'/[...slug]'>['params'] }) {
  const { slug } = await params
  const route = `/${slug.join('/')}`
  if (!screens[route]) notFound()
  return <ScreenPage route={route} />
}

export default function Page(props: PageProps<'/[...slug]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Screen params={props.params} />
    </Suspense>
  )
}
