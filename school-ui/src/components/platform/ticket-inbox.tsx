'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Inbox, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { GlassPanel } from '@/components/shared/glass-panel'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { TicketStatusBadge } from '@/components/platform/shared'
import { TicketThread } from '@/components/platform/ticket-thread'
import { formatDate } from '@/lib/format'
import { refreshPlatform, usePlatform, type Ticket, type TicketStatus } from '@/lib/platform/store'
import { cn } from '@/lib/utils'

type Filter = 'Active' | TicketStatus | 'All'
const FILTERS: Filter[] = ['Active', 'Open', 'In Progress', 'Resolved', 'All']

/**
 * Shared by the vendor inbox (all schools) and a school's "My tickets" (its own only).
 */
export function TicketInbox({
  side,
  author,
  schoolId,
  title,
  description,
  actions,
}: {
  side: 'school' | 'vendor'
  author: string
  schoolId?: string
  title: string
  description: string
  actions?: React.ReactNode
}) {
  const platform = usePlatform(side === 'school' ? 'school' : 'platform', schoolId)
  const params = useSearchParams()
  const [picked, setPicked] = useState<string | null>(params.get('open'))
  const [filter, setFilter] = useState<Filter>(side === 'vendor' ? 'Active' : 'All')
  const [q, setQ] = useState('')

  const schoolName = (id: string) => platform.tickets.find((t) => t.schoolId === id)?.schoolName ?? platform.schools.find((s) => s.id === id)?.name ?? '—'
  const mine = platform.tickets.filter((t) => !schoolId || t.schoolId === schoolId)
  const term = q.trim().toLowerCase()
  const list = mine.filter((t) => {
    if (filter === 'Active' && t.status === 'Resolved') return false
    if (filter !== 'Active' && filter !== 'All' && t.status !== filter) return false
    if (!term) return true
    return [t.number, t.title, t.module, schoolName(t.schoolId)].some((x) => x.toLowerCase().includes(term))
  })
  const current: Ticket | undefined = mine.find((t) => t.id === picked) ?? list[0]
  const count = (f: Filter) => mine.filter((t) => (f === 'All' ? true : f === 'Active' ? t.status !== 'Resolved' : t.status === f)).length

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={title} description={description}>
        {actions}
      </PageHeader>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.filter((f) => side === 'vendor' || f !== 'Active').map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn('rounded-lg px-2.5 py-1 text-xs font-medium transition-colors', filter === f ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70')}
          >
            {f} <span className="tabular-nums opacity-70">{count(f)}</span>
          </button>
        ))}
      </div>

      {mine.length === 0 ? (
        <GlassPanel className="p-6">
          <EmptyState icon={Inbox} title="Nothing here yet" description={side === 'school' ? 'Raise a ticket and track replies from the support team here.' : 'Tickets raised by schools arrive here.'} />
        </GlassPanel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
          <GlassPanel className="flex flex-col gap-2 p-3">
            <label className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tickets" className="pl-8" />
            </label>
            <ul className="flex max-h-[32rem] flex-col gap-1 overflow-y-auto scrollbar-thin">
              {list.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(t.id)}
                    className={cn('flex w-full flex-col gap-1 rounded-xl p-2.5 text-left transition-colors', current?.id === t.id ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-muted/60')}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
                      <TicketStatusBadge status={t.status} />
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {t.number} · {side === 'vendor' ? `${schoolName(t.schoolId)} · ` : ''}
                      {t.module} · {formatDate(t.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
              {platform.error && !platform.tickets.length ? (
                <li className="flex flex-col items-center gap-2 p-4 text-center text-sm text-destructive">
                  Could not load the tickets. {platform.error}
                  <button type="button" className="text-xs font-medium underline" onClick={() => void refreshPlatform(side === 'school' ? 'school' : 'platform', schoolId)}>
                    Try again
                  </button>
                </li>
              ) : list.length === 0 ? (
                <li className="p-4 text-center text-sm text-muted-foreground">No tickets match.</li>
              ) : null}
            </ul>
          </GlassPanel>
          <GlassPanel className="flex h-[36rem] flex-col p-4">
            {current ? (
              <TicketThread key={current.id} ticket={current} side={side} author={author} schoolName={side === 'vendor' ? schoolName(current.schoolId) : undefined} />
            ) : (
              <EmptyState icon={Inbox} title="Pick a ticket" />
            )}
          </GlassPanel>
        </div>
      )}
    </div>
  )
}
