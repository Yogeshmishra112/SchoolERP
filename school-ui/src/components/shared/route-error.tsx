'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { AlertOctagon, Home, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/shared/glass-panel'
import { errorMessage } from '@/lib/api/client'

/**
 * Shown when a screen crashes while rendering (an error.tsx boundary). The menu around it keeps
 * working, so the user can retry or go elsewhere; the details go to the browser console.
 */
export function RouteError({ error, retry, home = '/dashboard' }: { error: unknown; retry: () => void; home?: string }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  const digest = error instanceof Error && 'digest' in error ? String((error as Error & { digest?: string }).digest ?? '') : ''
  return (
    <GlassPanel className="mx-auto my-10 flex max-w-lg flex-col items-center gap-3 p-8 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertOctagon className="size-6" />
      </div>
      <h1 className="text-lg font-semibold">This screen ran into a problem</h1>
      <p className="text-sm text-muted-foreground text-pretty">
        Nothing was lost. Try again, or go back to the dashboard. If it keeps happening, tell support what you were doing{digest ? ` and quote ref ${digest.slice(0, 10)}` : ''}.
      </p>
      <p className="max-w-full truncate rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground" title={errorMessage(error)}>
        {errorMessage(error)}
      </p>
      <div className="mt-1 flex gap-2">
        <Button onClick={() => retry()}>
          <RefreshCw /> Try again
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href={home} />}>
          <Home /> Dashboard
        </Button>
      </div>
    </GlassPanel>
  )
}
