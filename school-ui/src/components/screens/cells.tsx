'use client'

import Link from 'next/link'
import { toast } from 'sonner'
import { MoreHorizontal } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { AutoStatusBadge, StatusBadge } from '@/components/shared/status-badge'
import { isRecordId } from '@/lib/api/ids'
import { formatDate, formatINR, formatNumber, initials } from '@/lib/format'
import type { ColumnSpec, Row, RowAction, Stacked } from '@/lib/screens/types'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { errorMessage } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import { cn } from '@/lib/utils'

export function fillTemplate(template: string, row: Row): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(row[key] ?? ''))
}

/**
 * The link for a row, or null when it would open a record that does not exist:
 * sample rows on screens not yet connected carry ids like "stu-0003", which the API rejects.
 */
export function rowLink(template: string, row: Row): string | null {
  if (template.includes('{id}') && !isRecordId(row.id)) return null
  return fillTemplate(template, row)
}

export const SAMPLE_ROW_NOTE = 'This row is sample data, so there is no record to open. This screen is not connected yet.'

function isStacked(v: unknown): v is Stacked {
  return typeof v === 'object' && v !== null && 'title' in v
}

/** Plain-text value for search and CSV export. */
export function cellText(value: unknown, col?: ColumnSpec): string {
  if (value === null || value === undefined) return ''
  if (isStacked(value)) return value.sub ? `${value.title} (${value.sub})` : value.title
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (col?.kind === 'money' && typeof value === 'number') return String(value)
  return String(value)
}

export function Cell({ col, row }: { col: ColumnSpec; row: Row }) {
  const v = row[col.key]
  const content = renderValue(col, row, v)
  const link = col.href && col.kind !== 'actions' ? rowLink(col.href, row) : null
  if (link) {
    return (
      <Link href={link} className="hover:text-primary hover:underline" onClick={(e) => e.stopPropagation()}>
        {content}
      </Link>
    )
  }
  return <>{content}</>
}

function renderValue(col: ColumnSpec, row: Row, v: unknown): React.ReactNode {
  switch (col.kind) {
    case 'actions':
      return <RowActions col={col} row={row} />
    case 'money':
      return <span className="tabular-nums">{typeof v === 'number' ? formatINR(v) : String(v ?? '—')}</span>
    case 'number':
      return <span className="tabular-nums">{typeof v === 'number' ? formatNumber(v) : String(v ?? '—')}</span>
    case 'date':
      return <span className="whitespace-nowrap">{formatDate(typeof v === 'string' ? v : undefined)}</span>
    case 'status':
      if (Array.isArray(v)) return <span className="flex flex-wrap gap-1">{v.map((s) => <AutoStatusBadge key={String(s)} value={String(s)} />)}</span>
      return v ? <AutoStatusBadge value={String(v)} /> : '—'
    case 'tags':
      return (
        <span className="flex flex-wrap gap-1">
          {(Array.isArray(v) ? v : v ? [v] : []).map((t) => (
            <StatusBadge key={String(t)} tone="neutral">
              {String(t)}
            </StatusBadge>
          ))}
        </span>
      )
    case 'bool':
      return v ? <StatusBadge tone="success">Yes</StatusBadge> : <StatusBadge tone="neutral">No</StatusBadge>
    case 'strong':
      return <span className="font-medium">{cellText(v)}</span>
    case 'muted':
      return <span className="text-muted-foreground">{cellText(v) || '—'}</span>
    case 'mono':
      return <span className="font-mono text-xs">{cellText(v) || '—'}</span>
    case 'progress': {
      const n = typeof v === 'number' ? v : 0
      return (
        <span className="flex min-w-24 items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <span className={cn('block h-full rounded-full', n >= 75 ? 'bg-success' : n >= 50 ? 'bg-warning' : 'bg-destructive')} style={{ width: `${Math.min(100, n)}%` }} />
          </span>
          <span className="w-9 text-right text-xs tabular-nums">{n}%</span>
        </span>
      )
    }
    case 'avatar':
    case 'stacked': {
      const s = isStacked(v) ? v : { title: cellText(v) }
      return (
        <span className="flex min-w-0 items-center gap-2.5">
          {col.kind === 'avatar' ? (
            <Avatar className="size-8">
              <AvatarFallback className="bg-primary/10 text-[11px] font-medium text-primary">{initials(s.title)}</AvatarFallback>
            </Avatar>
          ) : null}
          <span className="min-w-0">
            <span className="block truncate font-medium">{s.title || '—'}</span>
            {s.sub ? <span className="block truncate text-xs text-muted-foreground">{s.sub}</span> : null}
          </span>
        </span>
      )
    }
    default:
      return cellText(v) || <span className="text-muted-foreground">—</span>
  }
}

function RowActions({ col, row }: { col: ColumnSpec; row: Row }) {
  const actions = (col.actions ?? [{ label: 'View' }, { label: 'Edit' }]).filter((a) => !a.when || a.when(row))
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const [asking, setAsking] = useState<RowAction | null>(null)
  const [busy, setBusy] = useState(false)
  async function run(a: RowAction) {
    setBusy(true)
    try {
      const msg = await a.run!(row)
      toast.success(msg || `${a.label}: done.`)
      setAsking(null)
      await qc.invalidateQueries({ queryKey: scope })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  // MSM style: the first two everyday actions as pill buttons, the rest (and anything destructive) in the "⋯" menu.
  const safe = actions.filter((a) => !a.destructive)
  const inline = (actions.length <= 2 ? safe : safe.slice(0, 2))
  const more = actions.filter((a) => !inline.includes(a))
  const fire = (a: RowAction) => {
    if (a.onClick) return a.onClick(row)
    if (a.run) return a.confirm ? setAsking(a) : void run(a)
    toast.info(a.href ? SAMPLE_ROW_NOTE : (a.toast ?? `${a.label}: not connected yet. This screen shows sample data.`))
  }
  return (
    <div onClick={(e) => e.stopPropagation()} className="no-print flex items-center gap-1.5">
      {asking?.confirm ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsking(null)}
          title={fillTemplate(asking.confirm.title, row)}
          description={fillTemplate(asking.confirm.description, row)}
          confirmLabel={asking.label}
          destructive={asking.destructive}
          loading={busy}
          onConfirm={() => void run(asking)}
        />
      ) : null}
      {inline.map((a) => {
        const link = a.href && !a.onClick ? rowLink(a.href, row) : null
        const cls = 'h-7 rounded-full px-3 text-xs'
        const variant = a.destructive ? 'destructive' : 'outline'
        return link ? (
          <Button key={a.label} size="sm" variant={variant} className={cls} render={<Link href={link} />} nativeButton={false}>
            {a.label}
          </Button>
        ) : (
          <Button key={a.label} size="sm" variant={variant} className={cls} disabled={busy} onClick={() => fire(a)}>
            {a.label}
          </Button>
        )
      })}
      {more.length ? (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="More actions" />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {more.map((a) => {
            const link = a.href && !a.onClick ? rowLink(a.href, row) : null
            return link ? (
              <DropdownMenuItem key={a.label} render={<Link href={link} />}>
                {a.icon ? <a.icon /> : null}
                {a.label}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem key={a.label} variant={a.destructive ? 'destructive' : 'default'} disabled={busy && !!a.run} onClick={() => fire(a)}>
                {a.icon ? <a.icon /> : null}
                {a.label}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      ) : null}
    </div>
  )
}
