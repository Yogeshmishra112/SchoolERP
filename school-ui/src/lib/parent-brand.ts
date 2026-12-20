import { cacheLife } from 'next/cache'
import { API_URL } from '@/lib/api/client'
import type { ParentBrand } from '@/lib/api/parent-app'

/**
 * A school's parent app name and logo flag, read on the server for the page title, the install
 * manifest and the app icon. Cached for minutes, so a new Short Name or logo shows within the hour.
 */
export async function getParentBrand(code: string): Promise<ParentBrand | null> {
  'use cache'
  cacheLife('minutes')
  try {
    const res = await fetch(`${API_URL}/parent/${encodeURIComponent(code.toLowerCase())}/brand`)
    return res.ok ? ((await res.json()) as ParentBrand) : null
  } catch {
    return null
  }
}

/** Where a school's parent app lives on this site. */
export const parentBase = (code: string) => `/p/${code.toLowerCase()}`
