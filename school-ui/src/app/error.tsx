'use client'

import { RouteError } from '@/components/shared/route-error'

/** A crash on a page outside the app shell (sign-in, school picker, change password). */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <RouteError error={error} retry={retry} home="/" />
    </div>
  )
}
