'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, X } from 'lucide-react'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { addDays } from '@/lib/mock/random'

/**
 * Billing reminder as a dismissible banner — never a modal over forms
 * (CONTEXT.md: a billing reminder must not block admission, staff creation or edits).
 */
export function BillingBanner() {
  const { school } = useAuth()
  const [dismissed, setDismissed] = useState(false)
  if (!school || school.subscription !== 'expired' || dismissed) return null

  return (
    <div className="no-print flex items-center gap-2 border-b border-destructive/20 bg-destructive/8 px-4 py-2 text-sm text-destructive">
      <AlertTriangle className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 truncate">
        Your service charge was due on {school.subscriptionEnd ? formatDate(addDays(school.subscriptionEnd, 1)) : '01 Dec 2026'}. You can keep working; renew to avoid interruption.
      </p>
      <Link href="/school-management/bills-usage" className="shrink-0 font-medium underline-offset-4 hover:underline">
        See more
      </Link>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="rounded-md p-1 hover:bg-destructive/10"
        aria-label="Remind me later"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
