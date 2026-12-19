'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { localToday } from '@/lib/api/dates'
import { useLeaveBalance, useLeaves, useStaffMonth } from '@/lib/api/hr'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ErrorState } from '@/components/shared/error-state'

const TONE: Record<string, string> = {
  P: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  A: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 font-semibold',
  H: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  L: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
}

/** One staff member's month: a calendar strip of marks and the month's totals (same data as HR › Staff Attendance). */
export function StaffAttendanceTab({ staffId }: { staffId: string }) {
  const [month, setMonth] = useState(localToday().slice(0, 7))
  const q = useStaffMonth(month, staffId)
  const row = q.data?.rows.find((r) => r.staffId === staffId)
  return (
    <GlassPanel className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <Label htmlFor="sp-month">Month</Label>
          <Input id="sp-month" type="month" className="w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </div>
        <p className="pb-2 text-xs text-muted-foreground">P present · A absent · H half day · L leave. Marked in HR › Staff Attendance.</p>
      </div>
      {q.isLoading ? (
        <Skeleton className="h-28" />
      ) : q.isError ? (
        <EmptyState title="Cannot open this month" description={errorMessage(q.error)} />
      ) : !row || !q.data ? (
        <EmptyState title="Nothing for this month" description="This staff member was not on the register in this month." />
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1 sm:grid-cols-[repeat(auto-fill,minmax(3rem,1fr))]">
            {q.data.dates.map((d, i) => {
              const c = row.cells[i]
              return (
                <div key={d.date} title={`${formatDate(d.date)}${c ? ` · ${c}` : ''}`} className={cn('rounded-md border px-1 py-1 text-center text-xs', !d.schoolDay && 'bg-muted/50 text-muted-foreground', c && TONE[c[0]!])}>
                  <div className="text-[10px] text-muted-foreground">
                    {d.day.slice(0, 2)} {Number(d.date.slice(8))}
                  </div>
                  <div className="h-4 tabular-nums">{c ?? (d.schoolDay && !d.future ? '·' : '')}</div>
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            {(
              [
                ['Present', row.totals.present],
                ['Absent', row.totals.absent],
                ['Half day', row.totals.halfDay],
                ['Leave', row.totals.leave],
                ['Unpaid days', row.totals.unpaid],
              ] as const
            ).map(([k, v]) => (
              <span key={k} className={cn('rounded-lg border px-2.5 py-1', k === 'Unpaid days' && v > 0 && 'border-red-500/30 text-red-700 dark:text-red-300')}>
                {k} <b className="tabular-nums">{v}</b>
              </span>
            ))}
          </div>
        </>
      )}
    </GlassPanel>
  )
}

const STATUS_TONE = { Pending: 'warning', Approved: 'success', Rejected: 'danger', Cancelled: 'neutral' } as const

/** Leave balance and every application of one staff member (apply or decide in HR › Staff Leave). */
export function StaffLeaveTab({ staffId }: { staffId: string }) {
  const balance = useLeaveBalance(staffId)
  const leaves = useLeaves({ staffId })
  const items = leaves.data?.items ?? []
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <GlassPanel className="p-4">
        <h3 className="mb-2 font-semibold">Leave balance</h3>
        {balance.isLoading ? (
          <Skeleton className="h-24" />
        ) : balance.isError || !balance.data ? (
          <p className="text-sm text-muted-foreground">{balance.error ? errorMessage(balance.error) : 'No balance set.'}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Allowed</TableHead>
                <TableHead className="text-right">Used</TableHead>
                <TableHead className="text-right">Left</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {balance.data.balances.map((b) => (
                <TableRow key={b.type}>
                  <TableCell className="font-medium">{b.type}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.allowed}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {b.used}
                    {b.pending ? <span className="text-xs text-muted-foreground"> +{b.pending} pending</span> : null}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{b.left}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="font-medium">LWP</TableCell>
                <TableCell className="text-right text-muted-foreground">No limit</TableCell>
                <TableCell className="text-right tabular-nums">{balance.data.lwp}</TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      <GlassPanel className="min-w-0 p-4">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h3 className="font-semibold">Applications</h3>
          <Link href="/hr/staff-leave" className="text-xs text-primary hover:underline">
            Apply or approve in Staff Leave
          </Link>
        </div>
        {leaves.isLoading ? (
          <Skeleton className="h-24" />
        ) : leaves.isError ? (
          <ErrorState description={errorMessage(leaves.error)} onRetry={() => void leaves.refetch()} />
        ) : !items.length ? (
          <p className="text-sm text-muted-foreground">No leave applied this session.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Dates</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Days</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    {formatDate(l.fromDate)}
                    {l.toDate !== l.fromDate ? ` – ${formatDate(l.toDate)}` : ''}
                    {l.halfDay ? <span className="text-xs text-muted-foreground"> ({l.halfDay.toLowerCase()} half)</span> : null}
                  </TableCell>
                  <TableCell>{l.type}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.days}</TableCell>
                  <TableCell className="min-w-40 whitespace-normal">{l.reason}</TableCell>
                  <TableCell>
                    <StatusBadge tone={STATUS_TONE[l.status as keyof typeof STATUS_TONE] ?? 'neutral'}>{l.status}</StatusBadge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
    </div>
  )
}
