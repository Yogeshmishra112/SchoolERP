'use client'

import { useState } from 'react'
import { Download, Users, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DataTable } from '@/components/shared/data-table'
import { MoneyCell } from '@/components/shared/table-parts'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { useOldDues } from '@/lib/api/rollover'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'
import { errorMessage } from '@/lib/api/client'

/** Students who still owe fees of an earlier session: the carry-forward list for the new year. */
export function OldDuesPage() {
  const [fromId, setFromId] = useState('')
  const { data, isLoading, isError, error, refetch } = useOldDues(fromId)
  const { session, setSession } = useAuth()
  const rows = data?.rows ?? []

  const exportCsv = () => {
    const head = ['Student', 'Admission no', 'Father', 'Mobile', `Class in ${data?.from?.name}`, `Now in (${session})`, 'Status', 'Annual fee', 'Paid', 'Due']
    const body = rows.map((r) => [r.name, r.admissionNo, r.fatherName ?? '', r.mobile, r.classLabel, r.nowIn ?? '', r.status, r.annualFee, r.paid, r.dues])
    const csv = [head, ...body].map((l) => l.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `old-dues-${data?.from?.name ?? ''}.csv`
    a.click()
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Old Dues" description={`Fees of an earlier session still unpaid. To collect, switch the header to that session and use Collect Fee there; the receipt goes into that year's books.`}>
        {data?.sessions.length ? (
          <NativeSelect
            aria-label="Earlier session"
            className="w-40"
            options={data.sessions.map((s) => s.name)}
            value={data.from?.name ?? ''}
            onChange={(e) => setFromId(data.sessions.find((s) => s.name === e.target.value)?.id ?? '')}
          />
        ) : null}
        <Button variant="outline" onClick={exportCsv} disabled={!rows.length}>
          <Download /> Export
        </Button>
        {data?.from ? (
          <Button variant="outline" onClick={() => setSession(data.from!.name)}>
            Switch to {data.from.name} to collect
          </Button>
        ) : null}
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label={`Due from ${data?.from?.name ?? 'earlier session'}`} value={formatINR(data?.total ?? 0)} icon={Wallet} tone={data?.total ? 'warning' : 'success'} loading={isLoading} />
        <StatCard label="Students who owe" value={String(rows.length)} icon={Users} loading={isLoading} hint={rows.filter((r) => r.status !== 'Active').length ? `${rows.filter((r) => r.status !== 'Active').length} have left the school` : undefined} />
      </div>

      <DataTable
        data={rows}
        getRowKey={(r) => r.studentId}
        isLoading={isLoading}
        isError={isError}
        error={`Could not load old dues. ${errorMessage(error)}`}
        onRetry={() => void refetch()}
        emptyTitle="No old dues"
        emptyText={data?.note ?? `Everyone has paid the fees of ${data?.from?.name ?? 'the earlier session'}.`}
        cardTitle={(r) => r.name}
        columns={[
          {
            id: 'student',
            header: 'Student',
            sortValue: (r) => r.name,
            sticky: true,
            hideOnCard: true,
            cell: (r) => (
              <>
                <span className="font-medium">{r.name}</span>
                <span className="block text-xs text-muted-foreground">{r.admissionNo}</span>
              </>
            ),
            footer: 'Total',
          },
          { id: 'father', header: 'Father · mobile', cell: (r) => <span className="text-muted-foreground">{r.fatherName ?? '—'} · {r.mobile}</span> },
          { id: 'class', header: `Class in ${data?.from?.name ?? 'that session'}`, sortValue: (r) => r.classLabel, cell: (r) => r.classLabel },
          {
            id: 'now',
            header: 'Now in',
            cell: (r) => (r.status !== 'Active' ? <StatusBadge tone="danger">{r.status}</StatusBadge> : (r.nowIn ?? <span className="text-muted-foreground">Not placed yet</span>)),
          },
          { id: 'annual', header: 'Annual fee', align: 'right', sortValue: (r) => r.annualFee, cell: (r) => <MoneyCell value={r.annualFee} />, footer: <MoneyCell value={rows.reduce((a, r) => a + r.annualFee, 0)} /> },
          { id: 'paid', header: 'Paid', align: 'right', sortValue: (r) => r.paid, cell: (r) => <MoneyCell value={r.paid} />, footer: <MoneyCell value={rows.reduce((a, r) => a + r.paid, 0)} /> },
          { id: 'due', header: 'Due', align: 'right', sortValue: (r) => r.dues, cell: (r) => <MoneyCell value={r.dues} tone="due" />, footer: <MoneyCell value={data?.total ?? 0} tone="due" /> },
        ]}
      />
    </div>
  )
}
