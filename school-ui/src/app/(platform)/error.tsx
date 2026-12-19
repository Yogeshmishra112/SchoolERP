'use client'

import { RouteError } from '@/components/shared/route-error'

/** A crash inside one screen: the app shell and menu stay, the screen shows a retry. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} home="/super-admin" />
}
