'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CheckCheck, Printer, Save, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GridInput } from '@/components/shared/table-parts'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { LEAVE_TYPE_NAME, MARK_NAME, useHrMutations, useStaffMonth, useStaffRegister, type Mark, type RegisterRow } from '@/lib/api/hr'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

const todayIso = () => new Date().toLocaleDateString('en-CA')
type Edit = { status: Mark | null; inTime: string | null; outTime: string | null; note: string | null }

const MARK_TONE: Record<Mark, string> = {
  P: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  A: 'border-red-500/60 bg-red-500/15 text-red-700 dark:text-red-300',
  H: 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300',
}

export function StaffAttendancePage() {
  const router = useRouter()
  const search = useSearchParams()
  const tab = search.get('tab') ?? 'register'
  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(search.toString())
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v)
    else next.delete(k)
    router.replace(`?${next.toString()}`, { scroll: false })
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Staff Attendance" description="Mark staff present, absent or half day each day. Approved leave fills in by itself. Absent days, half days and leave without pay become unpaid days in Payroll." />
      <Tabs value={tab} onValueChange={(v) => go({ tab: String(v) })}>
        <TabsList>
          <TabsTrigger value="register">Daily register</TabsTrigger>
          <TabsTrigger value="month">Monthly sheet</TabsTrigger>
        </TabsList>
        <TabsContent value="register" className="mt-4">
          <RegisterTab date={search.get('date') ?? todayIso()} onDate={(d) => go({ date: d })} />
        </TabsContent>
        <TabsContent value="month" className="mt-4">
          <MonthTab month={search.get('month') ?? todayIso().slice(0, 7)} onMonth={(m) => go({ month: m })} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---- daily register --------------------------------------------------------------------------------

function RegisterTab({ date, onDate }: { date: string; onDate: (d: string) => void }) {
  const reg = useStaffRegister(date)
  const { saveRegister } = useHrMutations()
  // Unsaved changes belong to one date; switching dates drops them.
  const [edits, setEdits] = useState<{ date: string; rows: Record<string, Edit> }>({ date, rows: {} })
  const changed = edits.date === date ? edits.rows : {}
  const dirty = Object.keys(changed).length > 0

  const current = (r: RegisterRow): Edit => changed[r.staffId] ?? { status: r.status, inTime: r.inTime, outTime: r.outTime, note: r.note }
  const edit = (r: RegisterRow, patch: Partial<Edit>) => setEdits({ date, rows: { ...changed, [r.staffId]: { ...current(r), ...patch } } })
  const onFullLeave = (r: RegisterRow) => !!r.leave && !r.leave.halfDay

  function allPresent() {
    if (!reg.data) return
    const rows = { ...changed }
    for (const r of reg.data.rows) if (!onFullLeave(r) && !current(r).status) rows[r.staffId] = { ...current(r), status: 'P' }
    setEdits({ date, rows })
  }

  async function save() {
    try {
      await saveRegister.mutateAsync({ date, rows: Object.entries(changed).map(([staffId, e]) => ({ staffId, ...e })) })
      setEdits({ date, rows: {} })
      toast.success(`Staff attendance saved for ${formatDate(date)}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const d = reg.data
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="sa-date">Date</Label>
          <Input id="sa-date" type="date" className="w-44" value={date} max={todayIso()} onChange={(e) => e.target.value && onDate(e.target.value)} />
        </div>
        {d ? (
          <div className="flex flex-wrap gap-2 pb-1 text-xs">
            <StatusBadge tone="success">Present {d.counts.present}</StatusBadge>
            <StatusBadge tone="danger">Absent {d.counts.absent}</StatusBadge>
            <StatusBadge tone="warning">Half day {d.counts.halfDay}</StatusBadge>
            <StatusBadge tone="info">On leave {d.counts.leave}</StatusBadge>
            <StatusBadge tone="neutral">Not marked {d.counts.unmarked}</StatusBadge>
          </div>
        ) : null}
        <div className="ml-auto flex gap-2">
          {dirty ? (
            <Button variant="outline" onClick={() => setEdits({ date, rows: {} })}>
              <Undo2 /> Undo changes
            </Button>
          ) : null}
          <Button variant="outline" onClick={allPresent} disabled={!d}>
            <CheckCheck /> Unmarked → present
          </Button>
          <Button onClick={save} disabled={!dirty || saveRegister.isPending}>
            <Save /> Save attendance
          </Button>
        </div>
      </div>
      {d && !d.schoolDay ? <p className="text-sm text-muted-foreground">{d.weekday} is not a school day in the bell schedule. Mark only staff who came in.</p> : null}

      <GlassPanel className="min-w-0 overflow-x-auto p-0">
        {reg.isLoading ? (
          <div className="p-4">
            <Skeleton className="h-60" />
          </div>
        ) : reg.isError ? (
          <EmptyState title="Cannot open the register" description={errorMessage(reg.error)} />
        ) : !d?.rows.length ? (
          <EmptyState title="No staff" description="Nobody had joined by this date." />
        ) : (
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Staff</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>In</TableHead>
                <TableHead>Out</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.rows.map((r) => {
                const e = current(r)
                const locked = onFullLeave(r)
                return (
                  <TableRow key={r.staffId} className={cn('', changed[r.staffId] && 'bg-primary/5')}>
                    <TableCell>
                      <div className="font-medium">{r.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.empCode} · {[r.designation, r.department].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </TableCell>
                    <TableCell>
                      {locked ? (
                        <StatusBadge tone="info">On leave · {LEAVE_TYPE_NAME[r.leave!.type]}</StatusBadge>
                      ) : (
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          {(['P', 'A', 'H'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              aria-label={`${r.name}: ${MARK_NAME[m]}`}
                              aria-pressed={e.status === m}
                              onClick={() => edit(r, { status: e.status === m ? null : m })}
                              className={cn('h-8 min-w-9 rounded-md border px-2 text-xs font-semibold transition-colors', e.status === m ? MARK_TONE[m] : 'border-border/60 text-muted-foreground hover:bg-muted')}
                            >
                              {m}
                            </button>
                          ))}
                          {r.leave ? <span className="text-xs text-muted-foreground">{r.leave.halfDay} half on {r.leave.type}</span> : null}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <GridInput type="time" aria-label={`${r.name}: in time`} className="w-28" disabled={locked || !e.status || e.status === 'A'} value={e.inTime ?? ''} onChange={(ev) => edit(r, { inTime: ev.target.value || null })} />
                    </TableCell>
                    <TableCell>
                      <GridInput type="time" aria-label={`${r.name}: out time`} className="w-28" disabled={locked || !e.status || e.status === 'A'} value={e.outTime ?? ''} onChange={(ev) => edit(r, { outTime: ev.target.value || null })} />
                    </TableCell>
                    <TableCell>
                      <GridInput aria-label={`${r.name}: note`} className="min-w-40" disabled={locked} maxLength={120} value={e.note ?? ''} onChange={(ev) => edit(r, { note: ev.target.value || null })} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {d?.rows.some((r) => r.markedByName) ? <p className="text-xs text-muted-foreground">Last marked by {[...new Set(d.rows.flatMap((r) => (r.markedByName ? [r.markedByName] : [])))].join(', ')}.</p> : null}
    </div>
  )
}

// ---- monthly sheet ------------------------------------------------------------------------------

const CELL_TONE: Record<string, string> = {
  P: 'text-emerald-600 dark:text-emerald-400',
  A: 'text-red-600 dark:text-red-400 font-semibold',
  H: 'text-amber-600 dark:text-amber-400',
  L: 'text-sky-600 dark:text-sky-400',
}

function MonthTab({ month, onMonth }: { month: string; onMonth: (m: string) => void }) {
  const q = useStaffMonth(month)
  const d = q.data
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="sa-month">Month</Label>
          <Input id="sa-month" type="month" className="w-44" value={month} onChange={(e) => e.target.value && onMonth(e.target.value)} />
        </div>
        <p className="pb-2 text-xs text-muted-foreground">P present · A absent · H half day · L leave · L½ half-day leave. Unpaid = absent + ½ per half day + leave without pay.</p>
        <Button variant="outline" className="no-print ml-auto" onClick={() => window.print()} disabled={!d?.rows.length}>
          <Printer /> Print
        </Button>
      </div>
      <GlassPanel className="min-w-0 overflow-x-auto p-0">
        {q.isLoading ? (
          <div className="p-4">
            <Skeleton className="h-60" />
          </div>
        ) : q.isError ? (
          <EmptyState title="Cannot open this month" description={errorMessage(q.error)} />
        ) : !d?.rows.length ? (
          <EmptyState title="No staff" description="Nobody to show for this month." />
        ) : (
          <Table framed={false} density="compact" className="w-max min-w-full text-xs [&_td]:px-1.5 [&_th]:px-1.5">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="sticky left-0 z-10 bg-muted">Staff</TableHead>
                {d.dates.map((x) => (
                  <TableHead key={x.date} className={cn('text-center', !x.schoolDay && 'bg-muted/50')}>
                    <div>{Number(x.date.slice(8))}</div>
                    <div className="text-[10px] font-normal">{x.day.slice(0, 2)}</div>
                  </TableHead>
                ))}
                {['P', 'A', 'H', 'Leave', 'Unpaid'].map((h) => (
                  <TableHead key={h} className="text-right">
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.rows.map((r) => (
                <TableRow key={r.staffId}>
                  <TableCell className="sticky left-0 z-10 bg-card">
                    <span className="font-medium">{r.name}</span> <span className="text-muted-foreground">{r.empCode}</span>
                  </TableCell>
                  {r.cells.map((c, i) => (
                    <TableCell key={d.dates[i]!.date} className={cn('text-center', !d.dates[i]!.schoolDay && 'bg-muted/50', c && CELL_TONE[c[0]!])}>
                      {c ?? (d.dates[i]!.schoolDay && !d.dates[i]!.future ? <span className="text-muted-foreground/50">·</span> : '')}
                    </TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">{r.totals.present}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.totals.absent}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.totals.halfDay}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.totals.leave}</TableCell>
                  <TableCell className={cn('text-right font-semibold tabular-nums', r.totals.unpaid > 0 && 'text-red-600 dark:text-red-400')}>{r.totals.unpaid}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
    </div>
  )
}
