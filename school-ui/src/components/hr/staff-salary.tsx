'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Eye, Lock, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { AutoStatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { monthName, usePayrollMutations, useStaffSalary, type SalaryHead, type StaffSalary } from '@/lib/api/payroll'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'

/** Staff profile › Salary: the salary structure and payslip history. */
export function StaffSalaryTab({ staffId }: { staffId: string }) {
  const { hasPermission } = useAuth()
  const allowed = hasPermission('hr.payroll')
  const { data, isLoading, isError, error, refetch } = useStaffSalary(staffId, allowed)
  const [editing, setEditing] = useState(false)

  if (!allowed) return <EmptyState icon={Lock} title="Salary is hidden" description="Salary needs the HR payroll permission." />
  if (isLoading) return <Skeleton className="h-72 w-full rounded-2xl" />
  if (isError || !data) return <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <GlassPanel className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Salary structure (per month)</h3>
          {!editing ? (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <Pencil data-icon="inline-start" /> {data.structure ? 'Edit' : 'Set salary'}
            </Button>
          ) : null}
        </div>
        {editing ? (
          <StructureEditor data={data} onDone={() => setEditing(false)} />
        ) : data.preview ? (
          <Breakdown data={data} />
        ) : (
          <p className="text-sm text-muted-foreground">No salary set yet, so no payslip can be created. Set it to include this person in payroll.</p>
        )}
        {data.advance ? (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
            Advance: {formatINR(data.advance.outstanding)} still to recover, {formatINR(data.advance.monthlyRecovery)} a month.
          </p>
        ) : null}
        {data.security ? (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
            Security money: {formatINR(data.security.held)} held of {formatINR(data.security.target)} ({data.security.status}).
          </p>
        ) : null}
      </GlassPanel>

      <GlassPanel className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Payslips</h3>
          <Button size="sm" variant="ghost" render={<Link href="/hr/payroll" />} nativeButton={false}>
            Open Payroll
          </Button>
        </div>
        {data.slips.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead className="text-right">Net pay</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.slips.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>{monthName(s.month)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(s.net)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(s.paid)}</TableCell>
                  <TableCell>
                    <AutoStatusBadge value={s.status} />
                  </TableCell>
                  <TableCell>
                    <Button size="icon-sm" variant="ghost" aria-label={`View payslip ${monthName(s.month)}`} render={<Link href={`/hr/payroll/slip?id=${s.id}`} />} nativeButton={false}>
                      <Eye />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-muted-foreground">No payslips this session yet.</p>
        )}
      </GlassPanel>
    </div>
  )
}

function Breakdown({ data }: { data: StaffSalary }) {
  const p = data.preview!
  return (
    <dl className="grid gap-1 text-sm">
      {p.lines.map((l) => (
        <div key={l.headId} className="flex justify-between gap-3">
          <dt className="text-muted-foreground">
            {l.name} {l.type === 'Deduction' ? <span className="text-xs">(deduction)</span> : null}
          </dt>
          <dd className="tabular-nums">{l.type === 'Deduction' ? `− ${formatINR(l.amount)}` : formatINR(l.amount)}</dd>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t border-border/70 pt-2 font-medium">
        <dt>Gross</dt>
        <dd className="tabular-nums">{formatINR(p.earnings)}</dd>
      </div>
      <div className="flex justify-between font-semibold">
        <dt>Net pay (full month)</dt>
        <dd className="tabular-nums">{formatINR(p.net)}</dd>
      </div>
    </dl>
  )
}

const editable = (h: SalaryHead) => h.system !== 'advance' && h.system !== 'security' && (h.active || h.system === 'basic')

function StructureEditor({ data, onDone }: { data: StaffSalary; onDone: () => void }) {
  const { saveStructure } = usePayrollMutations()
  const heads = data.heads.filter(editable)
  const current = new Map((data.structure?.lines ?? []).map((l) => [l.headId, l.amount]))
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(heads.map((h) => [h.id, h.system === 'basic' || current.has(h.id)])))
  const [amounts, setAmounts] = useState<Record<string, string>>(() => Object.fromEntries(heads.map((h) => [h.id, String(current.get(h.id) ?? '')])))

  const basic = heads.find((h) => h.system === 'basic')
  const basicAmount = Number(amounts[basic?.id ?? ''] || 0)
  const valid = basicAmount > 0 && heads.every((h) => !on[h.id] || h.calc !== 'Fixed' || Number(amounts[h.id] || 0) >= 0)
  const amountOf = (h: SalaryHead) => (h.calc === 'PercentOfBasic' ? Math.round((basicAmount * h.rate) / 100) : Number(amounts[h.id] || 0))
  const earn = heads.filter((h) => on[h.id] && h.type === 'Earning').reduce((n, h) => n + amountOf(h), 0)
  const ded = heads.filter((h) => on[h.id] && h.type === 'Deduction').reduce((n, h) => n + amountOf(h), 0)

  async function save() {
    try {
      await saveStructure.mutateAsync({ staffId: data.staff.id, lines: heads.filter((h) => on[h.id]).map((h) => ({ headId: h.id, amount: h.calc === 'Fixed' ? Number(amounts[h.id] || 0) : 0 })) })
      toast.success('Salary saved. New payslips use it; payslips already made keep their figures.')
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {heads.map((h) => (
        <div key={h.id} className="flex items-center gap-3">
          <Checkbox
            aria-label={`Include ${h.name}`}
            checked={!!on[h.id]}
            disabled={h.system === 'basic'}
            onCheckedChange={(v) => setOn({ ...on, [h.id]: !!v })}
          />
          <span className="flex-1 text-sm">
            {h.name} <span className="text-xs text-muted-foreground">{h.type === 'Deduction' ? 'deduction' : ''}</span>
          </span>
          {h.calc === 'Fixed' ? (
            <Input
              aria-label={`${h.name} amount`}
              className="w-32 text-right"
              type="number"
              min={0}
              disabled={!on[h.id]}
              value={amounts[h.id]}
              onChange={(e) => setAmounts({ ...amounts, [h.id]: e.target.value })}
            />
          ) : (
            <span className="w-32 text-right text-sm text-muted-foreground tabular-nums">
              {h.rate}% = {formatINR(on[h.id] ? amountOf(h) : 0)}
            </span>
          )}
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t border-border/70 pt-2 text-sm font-medium">
        <span>Gross {formatINR(earn)} · Deductions {formatINR(ded)}</span>
        <span>Net {formatINR(earn - ded)}</span>
      </div>
      {earn - ded < 0 ? <p className="text-xs text-destructive">Deductions are more than earnings.</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={() => void save()} disabled={!valid || earn - ded < 0 || saveStructure.isPending}>
          Save salary
        </Button>
      </div>
    </div>
  )
}
