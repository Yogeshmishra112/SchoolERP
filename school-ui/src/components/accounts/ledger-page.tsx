'use client'

import { useState } from 'react'
import { Download, Landmark, Scale, TrendingDown, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { DataTable } from '@/components/shared/data-table'
import { AmountShareTable, MoneyCell } from '@/components/shared/table-parts'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { RangePicker, isoToday, useSessionDates } from '@/components/fees/range-picker'
import { downloadCsv, useBooksMutations, useLedger, useOpening } from '@/lib/api/accounts'
import { errorMessage } from '@/lib/api/client'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'
import { ErrorState } from '@/components/shared/error-state'

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Ledger / Accounts › Ledger Report: income and spending by head, month by month, with balances. */
export function LedgerPage() {
  const { hasPermission } = useAuth()
  const { start, end } = useSessionDates()
  const today = isoToday()
  const [range, setRange] = useState({ from: start, to: today > end ? end : today })
  const [opening, setOpening] = useState(false)
  const q = useLedger(range.from, range.to)
  const open = useOpening()
  const r = q.data
  const csv = () =>
    r &&
    downloadCsv(
      `ledger-${r.from}-to-${r.to}.csv`,
      ['Type', 'Head', 'Amount'],
      [...r.income.map((x) => ['Income', x.head, x.amount]), ...r.expense.map((x) => ['Expense', x.head, x.amount]), ['', 'Net', r.net]],
    )
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Ledger Report" description="Fees, other income, salaries, refunds and expenses together: what came in, what went out, and what is left.">
        {hasPermission('ledger.report') ? (
          <Button variant="outline" onClick={() => setOpening(true)}>
            <Landmark data-icon="inline-start" /> Opening balance
          </Button>
        ) : null}
        <Button variant="outline" onClick={csv} disabled={!r}>
          <Download data-icon="inline-start" /> Excel
        </Button>
      </PageHeader>
      {open.data && !open.data.set ? (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          Set the cash in hand and bank balance at the start of the session; until then balances start from zero and may show below zero.
        </p>
      ) : null}
      <GlassPanel className="p-4">
        <RangePicker from={range.from} to={range.to} onChange={setRange} />
      </GlassPanel>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Money in" value={formatINR(r?.inflow ?? 0)} icon={TrendingUp} tone="success" loading={q.isLoading} />
        <StatCard label="Money out" value={formatINR(r?.outflow ?? 0)} icon={TrendingDown} tone="danger" loading={q.isLoading} />
        <StatCard label="Net" value={formatINR(r?.net ?? 0)} icon={Scale} tone={(r?.net ?? 0) >= 0 ? 'primary' : 'warning'} loading={q.isLoading} />
        <StatCard label="Cash in hand" value={formatINR(r?.closing.cash ?? 0)} hint={r ? `Bank ${formatINR(r.closing.bank)}` : undefined} icon={Landmark} tone="neutral" loading={q.isLoading} />
      </div>
      {q.isLoading ? (
        <Skeleton className="h-60" />
      ) : q.isError ? (
        <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : !r ? (
        <EmptyState title="Could not load the ledger" />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <HeadTable title="Income" rows={r.income} total={r.inflow} />
            <HeadTable title="Expenses" rows={r.expense} total={r.outflow} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">Month by month</p>
            <DataTable
              data={r.byMonth}
              getRowKey={(m) => m.month}
              density="compact"
              pageSize={0}
              cards={false}
              columns={[
                { id: 'month', header: 'Month', cell: (m) => monthLabel(m.month), footer: 'Total' },
                { id: 'in', header: 'In', align: 'right', cell: (m) => <MoneyCell value={m.inflow} />, footer: <MoneyCell value={r.inflow} /> },
                { id: 'out', header: 'Out', align: 'right', cell: (m) => <MoneyCell value={m.outflow} />, footer: <MoneyCell value={r.outflow} /> },
                { id: 'net', header: 'Net', align: 'right', cell: (m) => <MoneyCell value={m.net} className={m.net < 0 ? 'font-medium text-destructive' : 'font-medium'} />, footer: <MoneyCell value={r.net} className={r.net < 0 ? 'text-destructive' : ''} /> },
              ]}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Opening on {r.from.split('-').reverse().join('/')}: cash {formatINR(r.opening.cash)}, bank {formatINR(r.opening.bank)}. Money taken in cash counts as cash; UPI, NEFT, cheque and card count as bank.
          </p>
        </>
      )}
      {opening ? <OpeningDialog onClose={() => setOpening(false)} /> : null}
    </div>
  )
}

function HeadTable({ title, rows, total }: { title: string; rows: Array<{ head: string; amount: number }>; total: number }) {
  return <AmountShareTable title={title} label="Head" rows={rows.map((x) => ({ key: x.head, amount: x.amount }))} total={total} />
}

function OpeningDialog({ onClose }: { onClose: () => void }) {
  const open = useOpening()
  const m = useBooksMutations()
  const [f, setF] = useState({ cash: String(open.data?.cash ?? 0), bank: String(open.data?.bank ?? 0) })
  const save = () =>
    m.setOpening.mutate(
      { cash: Number(f.cash) || 0, bank: Number(f.bank) || 0 },
      {
        onSuccess: () => {
          toast.success('Opening balance saved')
          onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Opening balance</DialogTitle>
          <DialogDescription>Cash in hand and money in the bank on the first day of this session.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ob-cash">Cash in hand (₹)</Label>
            <Input id="ob-cash" type="number" min={0} value={f.cash} onChange={(e) => setF({ ...f, cash: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ob-bank">Bank balance (₹)</Label>
            <Input id="ob-bank" type="number" min={0} value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={m.setOpening.isPending} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
