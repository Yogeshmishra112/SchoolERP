'use client'

import { useSyncExternalStore } from 'react'

/** True while the media query matches. False on the server and on the first client render. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', onChange)
      return () => m.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** The `3xl` breakpoint (1920 px): wide enough for a list with a detail panel beside it. */
export const WIDE_QUERY = '(min-width: 120rem)'
