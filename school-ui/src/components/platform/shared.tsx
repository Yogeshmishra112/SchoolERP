'use client'

import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { SUBSCRIPTION_LABEL, subscriptionState, type PlatformSchool, type SchoolStatus, type SubscriptionState, type TicketStatus } from '@/lib/platform/store'
import { TODAY } from '@/lib/mock/data'

const SUB_TONE: Record<SubscriptionState, Tone> = { active: 'success', expiring: 'warning', expired: 'danger' }
const STATUS_TONE: Record<SchoolStatus, Tone> = { active: 'success', suspended: 'danger', inactive: 'neutral' }
const STATUS_LABEL: Record<SchoolStatus, string> = { active: 'Active', suspended: 'Suspended', inactive: 'Inactive' }
const TICKET_TONE: Record<TicketStatus, Tone> = { Open: 'warning', 'In Progress': 'info', Resolved: 'success' }

export function SubscriptionBadge({ school }: { school: Pick<PlatformSchool, 'subscriptionEnd'> }) {
  const s = subscriptionState(school)
  return <StatusBadge tone={SUB_TONE[s]}>{SUBSCRIPTION_LABEL[s]}</StatusBadge>
}

export function SchoolStatusBadge({ status }: { status: SchoolStatus }) {
  return <StatusBadge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusBadge>
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return <StatusBadge tone={TICKET_TONE[status]}>{status}</StatusBadge>
}

/** Days from TODAY to `iso` (negative when past). */
export function daysUntil(iso: string) {
  return Math.round((Date.parse(iso) - Date.parse(TODAY)) / 86_400_000)
}

export function dueText(end: string) {
  const d = daysUntil(end)
  if (d < 0) return `Expired ${-d} day${d === -1 ? '' : 's'} ago`
  if (d === 0) return 'Expires today'
  return `${d} day${d === 1 ? '' : 's'} left`
}

/** Students used against the limit, as a thin meter. */
export function UsageMeter({ used, limit }: { used: number; limit: number }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0
  const tone = pct >= 95 ? 'bg-destructive' : pct >= 80 ? 'bg-warning' : 'bg-primary'
  return (
    <span className="flex min-w-32 items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="text-xs whitespace-nowrap tabular-nums text-muted-foreground">
        {used}/{limit}
      </span>
    </span>
  )
}
