import Link from 'next/link'
import type { Metadata } from 'next'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const metadata: Metadata = { title: 'Page not found · School AI' }

/** An address that is not a SchoolERP page (a mistyped or old link). */
export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Compass className="size-6" />
      </div>
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="max-w-sm text-sm text-muted-foreground">This address is not a page in School AI. The link may be old or mistyped.</p>
      <Button nativeButton={false} render={<Link href="/dashboard" />}>
        Go to the dashboard
      </Button>
    </main>
  )
}
