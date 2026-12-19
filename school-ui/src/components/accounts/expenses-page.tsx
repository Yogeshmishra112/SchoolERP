'use client'

import { useState } from 'react'
import { Download, ListOrdered, Plus, Tag, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { RangePicker, isoToday } from '@/components/fees/range-picker'
import { downloadCsv, useEntries, useHeads } from '@/lib/api/accounts'
import { formatINR } from '@/lib/format'
import { EntriesTable, EntryDialog, HeadsPanel } from './entries'

/** Ledger / Accounts › Expenses: what the school spent, by head, with bills. */
export function ExpensesPage() {
  const today = isoToday()
  const [range, setRange] = useState({ from: `${today.slice(0, 7)}-01`, to: today })
  const [headId, setHeadId] = useState('')
  const [cancelled, setCancelled] = useState(false)
  const [adding, setAdding] = useState(false)
  const heads = useHeads()
  const q = useEntries({ kind: 'Expense', ...range, headId: headId || undefined, cancelled })
  const rows = q.data?.items ?? []
  const byHead = new Map<string, number>()
  for (const e of rows) if (e.status === 'Active') byHead.set(e.head, (byHead.get(e.head) ?? 0) + e.amount)
  const top = [...byHead.entries()].sort((a, b) => b[1] - a[1])[0]
  const csv = () =>
    downloadCsv(
      `expenses-${range.from}-to-${range.to}.csv`,
      ['Voucher', 'Date', 'Head', 'Paid to', 'Reference', 'Mode', 'Amount', 'Status', 'Note'],
      rows.map((e) => [e.entryNo, e.date, e.head, e.party, e.reference, e.mode, e.amount, e.status, e.note]),
    )
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Expenses" description="Enter what the school spends, with the bill. Salaries and fee refunds come into the books by themselves.">
        <Button variant="outline" onClick={csv} disabled={!rows.length}>
          <Download data-icon="inline-start" /> Excel
        </Button>
        <Button onClick={() => setAdding(true)}>
          <Plus data-icon="inline-start" /> Add expense
        </Button>
      </PageHeader>
      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">Expenses</TabsTrigger>
          <TabsTrigger value="heads">Heads</TabsTrigger>
        </TabsList>
        <TabsContent value="list" className="flex flex-col gap-4">
          <GlassPanel className="flex flex-wrap items-end gap-4 p-4">
            <RangePicker from={range.from} to={range.to} onChange={setRange} />
            <div className="grid gap-1">
              <Label htmlFor="ex-head" className="text-xs text-muted-foreground">
                Head
              </Label>
              <NativeSelect
                id="ex-head"
                className="w-48"
                placeholder="All heads"
                options={(heads.data ?? []).filter((h) => h.kind === 'Expense').map((h) => ({ value: h.id, label: h.name }))}
                value={headId}
                onChange={(e) => setHeadId(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={cancelled} onCheckedChange={setCancelled} /> Show cancelled
            </label>
          </GlassPanel>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Spent in period" value={formatINR(q.data?.total ?? 0)} icon={Wallet} tone="danger" loading={q.isLoading} />
            <StatCard label="Entries" value={String(rows.filter((e) => e.status === 'Active').length)} icon={ListOrdered} tone="info" loading={q.isLoading} />
            <StatCard label="Biggest head" value={top ? `${top[0]} · ${formatINR(top[1])}` : '—'} icon={Tag} tone="warning" loading={q.isLoading} />
          </div>
          <EntriesTable rows={rows} loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty="No expenses in this period" />
        </TabsContent>
        <TabsContent value="heads">
          <HeadsPanel />
        </TabsContent>
      </Tabs>
      {adding ? <EntryDialog kind="Expense" onClose={() => setAdding(false)} /> : null}
    </div>
  )
}
