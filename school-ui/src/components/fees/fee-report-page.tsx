'use client'

import { useState } from 'react'
import { BadgePercent, Download, Gavel, IndianRupee, Percent, Receipt, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DataTable } from '@/components/shared/data-table'
import { AmountShareTable, MoneyCell } from '@/components/shared/table-parts'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { downloadCsv, useFeeReport, type FeeReport, type KeyAmount } from '@/lib/api/accounts'
import { formatINR } from '@/lib/format'
import { RangePicker, isoToday, useSessionDates } from './range-picker'

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' })

/** Fee Report (tables) and Fee Visuals (charts) share one page and one set of numbers. */
export function FeeReportPage({ visuals = false }: { visuals?: boolean }) {
  const { start, end } = useSessionDates()
  const today = isoToday()
  const [range, setRange] = useState({ from: start, to: today > end ? end : today })
  const q = useFeeReport(range.from, range.to)
  const r = q.data

  const csv = () =>
    r &&
    downloadCsv(
      `fee-report-${r.from}-to-${r.to}.csv`,
      ['Class', 'Students', 'Annual fee', 'Paid (session)', 'Due now', 'Students owing', `Collected ${r.from} to ${r.to}`, 'Receipts'],
      r.byClass.map((c) => [c.classLabel, c.students, c.annual, c.paid, c.dues, c.defaulters, c.collected, c.receipts]),
    )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={visuals ? 'Fee Visuals' : 'Fee Report'} description={visuals ? 'Where the session’s fees stand, at a glance.' : 'What was collected in a period, and where every class stands for the session.'}>
        <Button variant="outline" onClick={csv} disabled={!r}>
          <Download data-icon="inline-start" /> Excel
        </Button>
      </PageHeader>
      <GlassPanel className="p-4">
        <RangePicker from={range.from} to={range.to} onChange={setRange} />
      </GlassPanel>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 3xl:grid-cols-8">
        <StatCard label="Collected" value={formatINR(r?.total ?? 0)} icon={IndianRupee} tone="success" loading={q.isLoading} />
        <StatCard label="Receipts" value={String(r?.receipts ?? 0)} icon={Receipt} tone="info" loading={q.isLoading} />
        <StatCard label="Discount" value={formatINR(r?.discount ?? 0)} icon={BadgePercent} tone="warning" loading={q.isLoading} />
        <StatCard label="Fine" value={formatINR(r?.fine ?? 0)} icon={Gavel} tone="neutral" loading={q.isLoading} />
        <StatCard label="Annual fee" value={formatINR(r?.session.annual ?? 0)} icon={Wallet} tone="primary" loading={q.isLoading} />
        <StatCard label="Paid (session)" value={formatINR(r?.session.paid ?? 0)} icon={TrendingUp} tone="success" loading={q.isLoading} />
        <StatCard label="Due now" value={formatINR(r?.session.dues ?? 0)} icon={TrendingDown} tone="danger" loading={q.isLoading} />
        <StatCard label="Collected %" value={r && r.session.annual ? `${Math.round((r.session.paid / r.session.annual) * 100)}%` : '—'} icon={Percent} tone="info" loading={q.isLoading} />
      </div>

      {q.isLoading ? (
        <Skeleton className="h-64" />
      ) : q.isError || !r ? (
        <EmptyState title="Could not load the report" description="Check the dates and try again." />
      ) : visuals ? (
        <Charts r={r} />
      ) : (
        <Tabs defaultValue="class">
          <TabsList>
            <TabsTrigger value="class">Class-wise</TabsTrigger>
            <TabsTrigger value="head">By fee</TabsTrigger>
            <TabsTrigger value="mode">By mode &amp; person</TabsTrigger>
            <TabsTrigger value="day">Day-wise</TabsTrigger>
          </TabsList>
          <TabsContent value="class">
            <DataTable
              data={r.byClass}
              getRowKey={(c) => c.classId}
              pageSize={0}
              cards={false}
              emptyTitle="No classes"
              columns={[
                { id: 'class', header: 'Class', cell: (c) => <span className="font-medium">{c.classLabel}</span>, sortValue: (c) => c.classLabel, sticky: true, footer: 'Total' },
                { id: 'students', header: 'Students', align: 'right', cell: (c) => <span className="tabular-nums">{c.students}</span>, sortValue: (c) => c.students, footer: <span className="tabular-nums">{r.byClass.reduce((a, c) => a + c.students, 0)}</span> },
                { id: 'annual', header: 'Annual fee', align: 'right', cell: (c) => <MoneyCell value={c.annual} />, sortValue: (c) => c.annual, footer: <MoneyCell value={r.session.annual} /> },
                { id: 'paid', header: 'Paid', align: 'right', cell: (c) => <MoneyCell value={c.paid} />, sortValue: (c) => c.paid, footer: <MoneyCell value={r.session.paid} /> },
                { id: 'dues', header: 'Due now', align: 'right', cell: (c) => <MoneyCell value={c.dues} tone="due" />, sortValue: (c) => c.dues, footer: <MoneyCell value={r.session.dues} tone="due" /> },
                { id: 'owing', header: 'Students owing', align: 'right', cell: (c) => <span className="tabular-nums">{c.defaulters}</span>, sortValue: (c) => c.defaulters, footer: <span className="tabular-nums">{r.byClass.reduce((a, c) => a + c.defaulters, 0)}</span> },
                { id: 'collected', header: 'Collected in period', align: 'right', cell: (c) => <MoneyCell value={c.collected} />, sortValue: (c) => c.collected, footer: <MoneyCell value={r.total} /> },
              ]}
            />
          </TabsContent>
          <TabsContent value="head">
            <AmountTable title="Collected by fee" rows={r.byHead} />
          </TabsContent>
          <TabsContent value="mode" className="grid gap-4 lg:grid-cols-2">
            <AmountTable title="By payment mode" rows={r.byMode} />
            <AmountTable title="By person who collected" rows={r.byCollector.map((c) => ({ key: `${c.name} (${c.receipts} receipts)`, amount: c.total }))} />
          </TabsContent>
          <TabsContent value="day">
            <AmountTable title="Collected each day" rows={[...r.byDay].reverse().map((d) => ({ key: d.key.split('-').reverse().join('/'), amount: d.amount }))} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

function AmountTable({ title, rows }: { title: string; rows: KeyAmount[] }) {
  return <AmountShareTable title={title} rows={rows} />
}

/** Monthly collection (one series) and each class's paid vs due (two series, with a legend). */
function Charts({ r }: { r: FeeReport }) {
  const months = new Map<string, number>()
  for (const d of r.byDay) months.set(d.key.slice(0, 7), (months.get(d.key.slice(0, 7)) ?? 0) + d.amount)
  const monthRows = [...months.entries()].sort(([a], [b]) => a.localeCompare(b))
  const maxMonth = Math.max(1, ...monthRows.map(([, v]) => v))
  const maxClass = Math.max(1, ...r.byClass.map((c) => c.paid + c.dues))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <GlassPanel className="p-4">
        <p className="text-sm font-medium">Collected each month</p>
        {!monthRows.length ? (
          <p className="mt-3 text-sm text-muted-foreground">Nothing collected in this period.</p>
        ) : (
          <div className="mt-4 flex h-56 items-end gap-2 border-b border-border/70">
            {monthRows.map(([m, v]) => (
              <div key={m} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                <span className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow group-hover:block">
                  {monthLabel(m)}: {formatINR(v)}
                </span>
                <div className="w-full max-w-10 rounded-t-[4px] bg-primary" style={{ height: `${Math.max(2, (v / maxMonth) * 100)}%` }} />
              </div>
            ))}
          </div>
        )}
        <div className="mt-1 flex gap-2">
          {monthRows.map(([m]) => (
            <span key={m} className="flex-1 text-center text-[10px] text-muted-foreground">
              {monthLabel(m)}
            </span>
          ))}
        </div>
      </GlassPanel>
      <GlassPanel className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">Each class: paid and due now</p>
          <div className="flex gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-primary" /> Paid
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-destructive/70" /> Due now
            </span>
          </div>
        </div>
        <div className="mt-3 grid gap-1.5">
          {r.byClass.map((c) => (
            <div key={c.classId} className="group grid grid-cols-[5.5rem_1fr_6rem] items-center gap-2 text-xs" title={`${c.classLabel}: paid ${formatINR(c.paid)}, due ${formatINR(c.dues)}`}>
              <span className="truncate">{c.classLabel}</span>
              <div className="flex h-3.5 gap-0.5">
                <div className="rounded-l-[4px] bg-primary" style={{ width: `${(c.paid / maxClass) * 100}%` }} />
                {c.dues > 0 ? <div className="rounded-r-[4px] bg-destructive/70" style={{ width: `${(c.dues / maxClass) * 100}%` }} /> : null}
              </div>
              <span className="text-right tabular-nums text-muted-foreground">{formatINR(c.dues)}</span>
            </div>
          ))}
        </div>
      </GlassPanel>
    </div>
  )
}
