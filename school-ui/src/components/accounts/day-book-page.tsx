'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Landmark, Plus, Printer, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DataTable } from '@/components/shared/data-table'
import { MoneyCell } from '@/components/shared/table-parts'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { RangePicker, isoToday } from '@/components/fees/range-picker'
import { useDayBook, useEntries, useOpening, type Flow } from '@/lib/api/accounts'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'
import { EntriesTable, EntryDialog } from './entries'
import { errorMessage } from '@/lib/api/client'

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}
const SOURCE_TONE: Record<Flow['source'], Tone> = { Fee: 'success', Income: 'info', Expense: 'warning', Salary: 'primary', Refund: 'danger' }

/** Ledger / Accounts › Collections: the day book (every rupee in and out on a day) and other income. */
export function DayBookPage() {
  const { school, hasPermission } = useAuth()
  const today = isoToday()
  const [date, setDate] = useState(today)
  const [adding, setAdding] = useState(false)
  const q = useDayBook(date)
  const opening = useOpening()
  const d = q.data
  return (
    <div className="flex flex-col gap-5">
      <div className="no-print">
        <PageHeader title="Collections & Day Book" description="Every rupee that came in or went out on a day, in cash and in the bank, with the balance carried forward.">
          <Button variant="outline" onClick={() => window.print()} disabled={!d}>
            <Printer data-icon="inline-start" /> Print day book
          </Button>
          <Button onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" /> Add other income
          </Button>
        </PageHeader>
      </div>
      {opening.data && !opening.data.set ? (
        <p className="no-print rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          The cash in hand and bank balance at the start of the session are not set, so balances start from zero.{' '}
          {hasPermission('ledger.report') ? (
            <Link href="/ledger-account/ledger-report" className="font-medium underline">
              Set the opening balance
            </Link>
          ) : null}
        </p>
      ) : null}
      <Tabs defaultValue="day">
        <TabsList className="no-print">
          <TabsTrigger value="day">Day book</TabsTrigger>
          <TabsTrigger value="income">Other income</TabsTrigger>
        </TabsList>
        <TabsContent value="day" className="flex flex-col gap-4">
          <GlassPanel className="no-print flex flex-wrap items-center gap-2 p-3">
            <Button size="icon" variant="ghost" onClick={() => setDate(shift(date, -1))} aria-label="Previous day">
              <ChevronLeft />
            </Button>
            <Input type="date" className="w-44" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <Button size="icon" variant="ghost" onClick={() => setDate(shift(date, 1))} disabled={date >= today} aria-label="Next day">
              <ChevronRight />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDate(today)} disabled={date === today}>
              Today
            </Button>
          </GlassPanel>
          <div className="hidden text-center print:block">
            <p className="text-lg font-bold">{school?.name}</p>
            <p className="font-semibold">Day Book · {formatDate(date)}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Received" value={formatINR(d?.received.total ?? 0)} hint={d ? `Cash ${formatINR(d.received.cash)} · bank ${formatINR(d.received.bank)}` : undefined} icon={ArrowDownLeft} tone="success" loading={q.isLoading} />
            <StatCard label="Paid out" value={formatINR(d?.paid.total ?? 0)} hint={d ? `Cash ${formatINR(d.paid.cash)} · bank ${formatINR(d.paid.bank)}` : undefined} icon={ArrowUpRight} tone="danger" loading={q.isLoading} />
            <StatCard label="Cash in hand" value={formatINR(d?.closing.cash ?? 0)} hint={d ? `Opened at ${formatINR(d.opening.cash)}` : undefined} icon={Wallet} tone="primary" loading={q.isLoading} />
            <StatCard label="Bank" value={formatINR(d?.closing.bank ?? 0)} hint={d ? `Opened at ${formatINR(d.opening.bank)}` : undefined} icon={Landmark} tone="neutral" loading={q.isLoading} />
          </div>
          {d ? (
            <p className="text-xs text-muted-foreground">
              Cash in hand at day end should be <b className="text-foreground">{formatINR(d.closing.cash)}</b>: received {formatINR(d.received.cash)} and paid {formatINR(d.paid.cash)} in cash. Bank: received{' '}
              {formatINR(d.received.bank)}, paid {formatINR(d.paid.bank)}.
            </p>
          ) : null}
          <DataTable
            data={d?.rows}
            getRowKey={(r) => `${r.source}-${r.id}`}
            isLoading={q.isLoading}
            isError={q.isError}
            error={`Could not load the day book. ${errorMessage(q.error)}`}
            onRetry={() => void q.refetch()}
            density="compact"
            pageSize={0}
            emptyTitle="Nothing on this day"
            emptyText="No fee, salary, expense or income was entered for this date."
            cardTitle={(r) => r.party ?? r.head}
            columns={[
              {
                id: 'no',
                header: 'No.',
                sortValue: (r) => r.no,
                cell: (r) =>
                  r.source === 'Fee' ? (
                    <Link className="font-medium text-primary hover:underline" href={`/fee-management/receipt?id=${r.id}`}>
                      {r.no}
                    </Link>
                  ) : (
                    r.no
                  ),
                footer: `Total (${d?.rows.length ?? 0} entries)`,
              },
              { id: 'head', header: 'Head', sortValue: (r) => r.head, cell: (r) => <StatusBadge tone={SOURCE_TONE[r.source]}>{r.head}</StatusBadge> },
              { id: 'party', header: 'Party', sortValue: (r) => r.party ?? '', cell: (r) => r.party ?? '—', hideOnCard: true },
              { id: 'mode', header: 'Mode', sortValue: (r) => r.mode, cell: (r) => r.mode },
              { id: 'in', header: 'In', align: 'right', sortValue: (r) => r.inflow, cell: (r) => (r.inflow ? <MoneyCell value={r.inflow} tone="credit" /> : ''), footer: <MoneyCell value={d?.received.total ?? 0} /> },
              { id: 'out', header: 'Out', align: 'right', sortValue: (r) => r.outflow, cell: (r) => (r.outflow ? <MoneyCell value={r.outflow} className="text-destructive" /> : ''), footer: <MoneyCell value={d?.paid.total ?? 0} /> },
            ]}
          />
        </TabsContent>
        <TabsContent value="income">
          <IncomeTab />
        </TabsContent>
      </Tabs>
      {adding ? <EntryDialog kind="Income" onClose={() => setAdding(false)} /> : null}
    </div>
  )
}

function IncomeTab() {
  const today = isoToday()
  const [range, setRange] = useState({ from: `${today.slice(0, 7)}-01`, to: today })
  const q = useEntries({ kind: 'Income', ...range, cancelled: true })
  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="flex flex-wrap items-end justify-between gap-3 p-4">
        <RangePicker from={range.from} to={range.to} onChange={setRange} />
        <p className="text-sm">
          Other income: <b>{formatINR(q.data?.total ?? 0)}</b>
        </p>
      </GlassPanel>
      <EntriesTable rows={q.data?.items ?? []} loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty="No other income in this period" />
    </div>
  )
}
