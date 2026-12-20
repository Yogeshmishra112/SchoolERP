import { Suspense } from 'react'
import { ParentApp } from '@/components/parent-app/parent-app'

async function App({ params }: { params: PageProps<'/p/[code]'>['params'] }) {
  const { code } = await params
  return <ParentApp code={code.toLowerCase()} />
}

/** A school's parent app, at /p/<school code>. */
export default function Page(props: PageProps<'/p/[code]'>) {
  return (
    <Suspense fallback={<main className="min-h-svh" />}>
      <App params={props.params} />
    </Suspense>
  )
}
