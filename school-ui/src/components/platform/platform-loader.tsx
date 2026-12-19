'use client'

import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { refreshPlatform, usePlatform } from '@/lib/platform/store'

/**
 * Super admin pages show once the platform store has loaded, so forms start from real data.
 * The page itself always renders (hidden until then) so prerendering and Next's instant-navigation
 * check can see the segment; the key remounts it when the data arrives.
 */
export function PlatformLoader({ children }: { children: React.ReactNode }) {
  const platform = usePlatform('platform')
  const failed = !!platform.error && !platform.schools.length
  const ready = platform.loaded && !failed
  return (
    <>
      {!platform.loaded ? (
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : failed ? (
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">Could not load platform data: {platform.error}</p>
          <Button variant="outline" onClick={() => void refreshPlatform('platform')}>
            Try again
          </Button>
        </div>
      ) : null}
      <div key={ready ? 'ready' : 'loading'} className={ready ? 'contents' : 'hidden'}>
        {children}
      </div>
    </>
  )
}
