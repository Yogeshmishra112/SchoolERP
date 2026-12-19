'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Ban, Check, Download, Eye, HandCoins, IndianRupee, Lock, Pencil, Plus, Printer, ShieldCheck, Trash2, Undo2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { AutoStatusBadge, StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { localToday } from '@/lib/api/dates'
import {
  monthName,
  PAY_MODES,
  useAdvances,
  useDeposits,
  usePayrollMonth,
  usePayrollMutations,
  useSalaryHeads,
  useSalaryTxns,
  type PayMode,
  type PayrollRow,
  type SalaryHead,
} from '@/lib/api/payroll'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'

const thisMonth = () => localToday().slice(0, 7)

/** Months of the selected session up to this month, newest first. */
function sessionMonths(session: string | null | undefined) {
  const start = Number(session?.slice(0, 4)) || Number(thisMonth().slice(0, 4))
  const out: string[] = []
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(start, 3 + i, 1))
    const m = d.toISOString().slice(0, 7)
    if (m <= thisMonth()) out.push(m)
  }
  return out.reverse()
}

function csv(rows: Array<Array<string | number | null>>, name: string) {
  const text = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

/** Human Resources › Payroll. */
export function PayrollPage() {
  const { hasPermission } = useAuth()
  if (!hasPermission('hr.payroll')) {
    return <EmptyState icon={Lock} title="No access" description="Payroll needs the HR payroll permission." />
  }
  return (
    <div className="flex flex-col gap-5">
      <title>Payroll · SchoolERP</title>
      <PageHeader title="Payroll" description="Monthly payslips, advances, security money and salary payouts. Set each person's salary in their staff profile › Salary." />
      <Tabs defaultValue="payroll">
        <TabsList className="flex-wrap">
          <TabsTrigger value="payroll">Payroll</TabsTrigger>
          <TabsTrigger value="advances">Advance Salary</TabsTrigger>
          <TabsTrigger value="heads">Salary Heads</TabsTrigger>
          <TabsTrigger value="security">Security Money</TabsTrigger>
          <TabsTrigger value="txns">Salary Transactions</TabsTrigger>
        </TabsList>
        <TabsContent value="payroll" className="mt-4">
          <MonthTab />
        </TabsContent>
        <TabsContent value="advances" className="mt-4">
          <AdvancesTab />
        </TabsContent>
        <TabsContent value="heads" className="mt-4">
          <HeadsTab />
        </TabsContent>
        <TabsContent value="security" className="mt-4">
          <SecurityTab />
        </TabsContent>
        <TabsContent value="txns" className="mt-4">
          <TxnsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---- Payroll (month) ----------------------------------------------------------------------------

function MonthTab() {
  const { session } = useAuth()
  const months = useMemo(() => sessionMonths(session), [session])
  const [month, setMonth] = useState(months[0] ?? thisMonth())
  const [filter, setFilter] = useState('All')
  const { data, isLoading, isError, error, refetch } = usePayrollMonth(month)
  const { createBulk, approve } = usePayrollMutations()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [creating, setCreating] = useState<PayrollRow | null>(null)
  const [paying, setPaying] = useState<PayrollRow | null>(null)
  const [rejecting, setRejecting] = useState<PayrollRow | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)

  const items = (data?.items ?? []).filter((i) => filter === 'All' || i.status === filter)
  const requested = items.filter((i) => i.status === 'Requested' && i.slip)
  const toCreate = (data?.items ?? []).filter((i) => (i.status === 'Not Created' || i.status === 'Rejected') && i.hasStructure).length
  const printable = items.filter((i) => i.slip)

  async function doApprove(ids: string[]) {
    try {
      const r = await approve.mutateAsync(ids)
      if (r.approved) toast.success(`${r.approved} payslip${r.approved === 1 ? '' : 's'} approved.`)
      for (const s of r.skipped) toast.error(`${s.slipNo}: ${s.reason}`)
      setSelected(new Set())
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function doBulk() {
    try {
      const r = await createBulk.mutateAsync({ month })
      toast.success(`${r.created} payslip${r.created === 1 ? '' : 's'} created for ${monthName(month)}.`)
      if (r.skipped.length) toast.warning(`Skipped ${r.skipped.length}: ${r.skipped.slice(0, 3).map((s) => `${s.name} (${s.reason})`).join(', ')}${r.skipped.length > 3 ? '…' : ''}`)
      setBulkOpen(false)
    } catch (err) {
      toast.error(errorMessage(err))
      setBulkOpen(false)
    }
  }

  function exportCsv() {
    csv(
      [
        ['Employee Name', 'Employee ID', 'Session', 'Month-Year', 'Department', 'Designation', 'Total Earning', 'Total Deduction', 'Net Pay', 'Paid', 'Status', 'Payslip No'],
        ...items.map((i) => [i.name, i.empCode, i.session, monthName(i.month), i.department, i.designation, i.slip?.earnings ?? '', i.slip?.deductions ?? '', i.slip?.net ?? '', i.slip?.paid ?? '', i.status, i.slip?.slipNo ?? '']),
      ],
      `payroll-${month}.csv`,
    )
  }

  const s = data?.summary
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pr-month">Month</Label>
            <select
              id="pr-month"
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value)
                setSelected(new Set())
              }}
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthName(m)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pr-status">Status</Label>
            <NativeSelect id="pr-status" className="w-36" options={['All', 'Not Created', 'Requested', 'Approved', 'Paid', 'Rejected']} value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {selected.size ? (
            <Button onClick={() => void doApprove([...selected])} disabled={approve.isPending}>
              <Check data-icon="inline-start" /> Approve {selected.size}
            </Button>
          ) : null}
          <Button variant="outline" onClick={exportCsv} disabled={!items.length}>
            <Download data-icon="inline-start" /> CSV Export
          </Button>
          <Button variant="outline" render={<Link href={`/hr/payroll/slip?month=${month}`} target="_blank" />} nativeButton={false} disabled={!printable.length}>
            <Printer data-icon="inline-start" /> Print For Bulk
          </Button>
          <Button onClick={() => setBulkOpen(true)} disabled={!toCreate}>
            <Plus data-icon="inline-start" /> Create ({toCreate})
          </Button>
        </div>
      </div>

      {s ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Chip label="Total Amount" value={formatINR(s.totalAmount)} hint={`${formatINR(s.paidAmount)} paid`} />
          <Chip label="Requested" value={s.requested} onClick={() => setFilter('Requested')} />
          <Chip label="Approved" value={s.approved} onClick={() => setFilter('Approved')} />
          <Chip label="Paid" value={s.paid} onClick={() => setFilter('Paid')} />
          <Chip label="Not Created" value={s.notCreated} onClick={() => setFilter('Not Created')} warn={s.notCreated > 0} />
          <Chip label="Rejected" value={s.rejected} onClick={() => setFilter('Rejected')} />
        </div>
      ) : null}

      <GlassPanel className="p-3 sm:p-4">
        {isLoading ? (
          <Skeleton className="h-96 w-full" />
        ) : isError || !data ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title="Nobody here" description={filter === 'All' ? 'No active staff had joined by this month.' : `No payslips are ${filter} for ${monthName(month)}.`} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <Checkbox
                    aria-label="Select all requested"
                    checked={requested.length > 0 && requested.every((r) => selected.has(r.slip!.id))}
                    disabled={!requested.length}
                    onCheckedChange={(v) => setSelected(v ? new Set(requested.map((r) => r.slip!.id)) : new Set())}
                  />
                </TableHead>
                <TableHead>Employee Name</TableHead>
                <TableHead>Employee ID</TableHead>
                <TableHead>Session</TableHead>
                <TableHead>Month-Year</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead className="text-right">Total Earning</TableHead>
                <TableHead className="text-right">Total Deduction</TableHead>
                <TableHead className="text-right">Net Pay</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.staffId}>
                  <TableCell>
                    {i.status === 'Requested' && i.slip ? (
                      <Checkbox
                        aria-label={`Select ${i.name}`}
                        checked={selected.has(i.slip.id)}
                        onCheckedChange={(v) => {
                          const next = new Set(selected)
                          if (v) next.add(i.slip!.id)
                          else next.delete(i.slip!.id)
                          setSelected(next)
                        }}
                      />
                    ) : null}
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap">
                    <Link href={`/hr/staff/${i.staffId}?tab=salary`} className="hover:underline">
                      {i.name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{i.empCode}</TableCell>
                  <TableCell className="whitespace-nowrap">{i.session}</TableCell>
                  <TableCell className="whitespace-nowrap">{monthName(i.month)}</TableCell>
                  <TableCell>{i.department ?? '—'}</TableCell>
                  <TableCell>{i.designation ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.slip ? formatINR(i.slip.earnings) : '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.slip ? formatINR(i.slip.deductions) : '—'}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{i.slip ? formatINR(i.slip.net) : '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{i.slip ? formatINR(i.slip.paid) : '—'}</TableCell>
                  <TableCell>
                    <span title={i.rejectReason ?? undefined}>
                      <AutoStatusBadge value={i.status} />
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {i.slip ? (
                        <Button size="icon-sm" variant="ghost" aria-label={`View payslip of ${i.name}`} render={<Link href={`/hr/payroll/slip?id=${i.slip.id}`} />} nativeButton={false}>
                          <Eye />
                        </Button>
                      ) : i.hasStructure ? (
                        <Button size="sm" variant="outline" onClick={() => setCreating(i)}>
                          Create
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" render={<Link href={`/hr/staff/${i.staffId}?tab=salary`} />} nativeButton={false}>
                          Set salary
                        </Button>
                      )}
                      {i.status === 'Requested' && i.slip ? (
                        <>
                          <Button size="icon-sm" variant="ghost" aria-label={`Approve payslip of ${i.name}`} onClick={() => void doApprove([i.slip!.id])}>
                            <Check />
                          </Button>
                          <Button size="icon-sm" variant="ghost" aria-label={`Reject payslip of ${i.name}`} onClick={() => setRejecting(i)}>
                            <Ban />
                          </Button>
                        </>
                      ) : null}
                      {i.status === 'Approved' ? (
                        <Button size="sm" variant="outline" onClick={() => setPaying(i)}>
                          <IndianRupee data-icon="inline-start" /> Pay
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>

      <ConfirmDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        title={`Create payslips for ${monthName(month)}?`}
        description={`${toCreate} staff members with a salary set will get a payslip, waiting for approval. Unpaid days come from Staff Attendance and Staff Leave (absent, half days, leave without pay); to change them for someone, use Create on their row first.`}
        confirmLabel="Create payslips"
        loading={createBulk.isPending}
        onConfirm={() => void doBulk()}
      />
      {creating ? <CreateSlipDialog row={creating} onClose={() => setCreating(null)} /> : null}
      {paying ? <PayDialog row={paying} onClose={() => setPaying(null)} /> : null}
      {rejecting ? <RejectDialog row={rejecting} onClose={() => setRejecting(null)} /> : null}
    </div>
  )
}

function Chip({ label, value, hint, warn, onClick }: { label: string; value: string | number; hint?: string; warn?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold tabular-nums ${warn ? 'text-amber-600 dark:text-amber-400' : ''}`}>{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className="rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-left transition-colors hover:bg-muted/60">
      {body}
    </button>
  ) : (
    <div className="rounded-xl border border-border/70 bg-card/60 px-3 py-2">{body}</div>
  )
}

function CreateSlipDialog({ row, onClose }: { row: PayrollRow; onClose: () => void }) {
  const { createSlip } = usePayrollMutations()
  const [unpaid, setUnpaid] = useState(String(row.unpaidSuggested ?? 0))
  const [remarks, setRemarks] = useState('')
  const n = Number(unpaid)
  const valid = Number.isFinite(n) && n >= 0 && n <= 31 && (n * 2) % 1 === 0

  async function submit() {
    try {
      const slip = await createSlip.mutateAsync({ staffId: row.staffId, month: row.month, unpaidDays: n, remarks: remarks.trim() || undefined })
      toast.success(`Payslip ${slip.slipNo} created: net ${formatINR(slip.net)}. It waits for approval.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Create payslip · {row.name}, {monthName(row.month)}
          </DialogTitle>
          <DialogDescription>Salary is worked out from their salary structure. Unpaid days reduce Basic and the heads marked “prorate”. An open advance or security money is deducted automatically.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="unpaid">Unpaid leave days</Label>
            <Input id="unpaid" type="number" min={0} max={31} step={0.5} value={unpaid} onChange={(e) => setUnpaid(e.target.value)} aria-invalid={!valid} />
            <p className="text-xs text-muted-foreground">
              {row.unpaidSuggested
                ? `Filled in from Staff Attendance and Staff Leave: ${row.unpaidSuggested} day${row.unpaidSuggested === 1 ? '' : 's'} (absent, half days, leave without pay). Change it if needed. `
                : 'Nothing unpaid in Staff Attendance or Staff Leave this month. '}
              Half days allowed (0.5). Days before joining are left out on their own.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="remarks">Remarks</Label>
            <Textarea id="remarks" rows={2} maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!valid || createSlip.isPending}>
            Create payslip
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PayoutFields({ mode, setMode, reference, setReference, date, setDate }: { mode: PayMode; setMode: (m: PayMode) => void; reference: string; setReference: (s: string) => void; date: string; setDate: (s: string) => void }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="po-date">Date</Label>
          <Input id="po-date" type="date" max={localToday()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="po-mode">Mode</Label>
          <NativeSelect id="po-mode" options={PAY_MODES} value={mode} onChange={(e) => setMode(e.target.value as PayMode)} />
        </div>
      </div>
      {mode !== 'Cash' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="po-ref">
            {mode === 'Cheque' ? 'Cheque number' : 'Transaction ID / UTR'} <span className="text-destructive">*</span>
          </Label>
          <Input id="po-ref" maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} />
        </div>
      ) : null}
    </>
  )
}

function PayDialog({ row, onClose }: { row: PayrollRow; onClose: () => void }) {
  const { pay } = usePayrollMutations()
  const due = (row.slip?.net ?? 0) - (row.slip?.paid ?? 0)
  const [amount, setAmount] = useState(String(due))
  const [mode, setMode] = useState<PayMode>((PAY_MODES as readonly string[]).includes(row.paymentMode) ? (row.paymentMode as PayMode) : 'Bank Transfer')
  const [reference, setReference] = useState('')
  const [date, setDate] = useState(localToday())
  const n = Number(amount)
  const valid = n > 0 && n <= due && (mode === 'Cash' || reference.trim().length > 0) && !!date

  async function submit() {
    try {
      const r = await pay.mutateAsync({ id: row.slip!.id, amount: n, mode, reference: reference.trim() || undefined, paidOn: date })
      toast.success(r.status === 'Paid' ? `${row.name} paid in full.` : `${formatINR(n)} paid. ${formatINR(r.net - r.paid)} still due.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pay salary · {row.name}</DialogTitle>
          <DialogDescription>
            {row.slip?.slipNo}, {monthName(row.month)}. Net {formatINR(row.slip?.net)}, already paid {formatINR(row.slip?.paid)}. You can pay part now and the rest later.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pay-amount">Amount</Label>
            <Input id="pay-amount" type="number" min={1} max={due} value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!(n > 0 && n <= due)} />
          </div>
          <PayoutFields mode={mode} setMode={setMode} reference={reference} setReference={setReference} date={date} setDate={setDate} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!valid || pay.isPending}>
            Pay {formatINR(n || 0)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RejectDialog({ row, onClose }: { row: PayrollRow; onClose: () => void }) {
  const { reject } = usePayrollMutations()
  const [reason, setReason] = useState('')
  async function submit() {
    try {
      await reject.mutateAsync({ id: row.slip!.id, reason: reason.trim() })
      toast.success(`Payslip rejected. You can create it again for ${row.name}.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject payslip · {row.name}</DialogTitle>
          <DialogDescription>The payslip stays on record as rejected and the month shows them again so it can be created with the right figures.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="rej">
            Reason <span className="text-destructive">*</span>
          </Label>
          <Textarea id="rej" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unpaid days were wrong" />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => void submit()} disabled={reason.trim().length < 3 || reject.isPending}>
            Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- staff picker (people in this month's payroll) ---------------------------------------------

function StaffPicker({ value, onChange, exclude }: { value: string; onChange: (id: string) => void; exclude?: Set<string> }) {
  const { data } = usePayrollMonth(thisMonth())
  const staff = (data?.items ?? []).filter((s) => !exclude?.has(s.staffId))
  return (
    <select id="staff" className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Pick a staff member</option>
      {staff.map((s) => (
        <option key={s.staffId} value={s.staffId}>
          {s.name} · {s.empCode}
          {s.designation ? ` · ${s.designation}` : ''}
        </option>
      ))}
    </select>
  )
}

// ---- Advance Salary ------------------------------------------------------------------------------

function AdvancesTab() {
  const { data, isLoading, isError, error, refetch } = useAdvances()
  const [open, setOpen] = useState(false)
  const items = data?.items ?? []
  const owing = new Set(items.filter((a) => a.status === 'Open').map((a) => a.staffId))
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">An advance is recovered from each payslip, a fixed amount a month, until it is paid back. One open advance per person.</p>
        <Button onClick={() => setOpen(true)}>
          <HandCoins data-icon="inline-start" /> Give Advance
        </Button>
      </div>
      <GlassPanel className="p-3 sm:p-4">
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : !items.length ? (
          <EmptyState icon={HandCoins} title="No advances" description="Advances you give appear here with what is still to recover." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Given on</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Monthly recovery</TableHead>
                <TableHead className="text-right">Recovered</TableHead>
                <TableHead className="text-right">Outstanding</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Remarks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">
                    {a.staffName} <span className="font-mono text-xs text-muted-foreground">{a.empCode}</span>
                  </TableCell>
                  <TableCell>{formatDate(a.givenOn)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(a.amount)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(a.monthlyRecovery)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(a.recovered)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatINR(a.outstanding)}</TableCell>
                  <TableCell>
                    <StatusBadge tone={a.status === 'Open' ? 'warning' : 'success'}>{a.status === 'Open' ? 'Recovering' : 'Recovered'}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{a.remarks ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {open ? <AdvanceDialog exclude={owing} onClose={() => setOpen(false)} /> : null}
    </div>
  )
}

function AdvanceDialog({ exclude, onClose }: { exclude: Set<string>; onClose: () => void }) {
  const { giveAdvance } = usePayrollMutations()
  const [staffId, setStaffId] = useState('')
  const [amount, setAmount] = useState('')
  const [monthly, setMonthly] = useState('')
  const [remarks, setRemarks] = useState('')
  const [mode, setMode] = useState<PayMode>('Cash')
  const [reference, setReference] = useState('')
  const [date, setDate] = useState(localToday())
  const a = Number(amount)
  const m = Number(monthly)
  const valid = !!staffId && a > 0 && m > 0 && m <= a && (mode === 'Cash' || !!reference.trim()) && !!date

  async function submit() {
    try {
      await giveAdvance.mutateAsync({ staffId, amount: a, monthlyRecovery: m, givenOn: date, mode, reference: reference.trim() || undefined, remarks: remarks.trim() || undefined })
      toast.success(`Advance of ${formatINR(a)} recorded. ${formatINR(m)} will be deducted from each payslip.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Give advance salary</DialogTitle>
          <DialogDescription>The payout is recorded in Salary Transactions. Recovery starts with the next payslip created.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff">Staff member</Label>
            <StaffPicker value={staffId} onChange={setStaffId} exclude={exclude} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adv-amount">Amount</Label>
              <Input id="adv-amount" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adv-monthly">Recover per month</Label>
              <Input id="adv-monthly" type="number" min={1} value={monthly} onChange={(e) => setMonthly(e.target.value)} aria-invalid={m > a && a > 0} />
            </div>
          </div>
          {a > 0 && m > 0 && m <= a ? <p className="text-xs text-muted-foreground">Paid back in {Math.ceil(a / m)} payslips.</p> : null}
          <PayoutFields mode={mode} setMode={setMode} reference={reference} setReference={setReference} date={date} setDate={setDate} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adv-remarks">Remarks</Label>
            <Input id="adv-remarks" maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!valid || giveAdvance.isPending}>
            Give advance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- Salary Heads --------------------------------------------------------------------------------

function HeadsTab() {
  const { data, isLoading, isError, error, refetch } = useSalaryHeads()
  const { removeHead } = usePayrollMutations()
  const [editing, setEditing] = useState<SalaryHead | 'new' | null>(null)
  const [deleting, setDeleting] = useState<SalaryHead | null>(null)
  const items = data?.items ?? []

  async function confirmDelete() {
    if (!deleting) return
    try {
      await removeHead.mutateAsync(deleting.id)
      toast.success(`${deleting.name} deleted.`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
    setDeleting(null)
  }

  const describe = (h: SalaryHead) =>
    h.system === 'advance' ? 'From Advance Salary' : h.system === 'security' ? 'From Security Money' : h.calc === 'PercentOfBasic' ? `${h.rate}% of Basic` : 'Fixed amount per person'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Earnings and deductions that make up a salary. Amounts are set per person in the staff profile › Salary.</p>
        <Button onClick={() => setEditing('new')}>
          <Plus data-icon="inline-start" /> Add Head
        </Button>
      </div>
      <GlassPanel className="p-3 sm:p-4">
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Head</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Worked out as</TableHead>
                <TableHead>Cut for unpaid days</TableHead>
                <TableHead className="text-right">Staff using it</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="font-medium">
                    {h.name} {h.system ? <StatusBadge tone="neutral">System</StatusBadge> : null}
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={h.type === 'Earning' ? 'success' : 'warning'}>{h.type}</StatusBadge>
                  </TableCell>
                  <TableCell>{describe(h)}</TableCell>
                  <TableCell>{h.system === 'advance' || h.system === 'security' ? '—' : h.prorate ? 'Yes' : 'No'}</TableCell>
                  <TableCell className="text-right tabular-nums">{h.system === 'advance' || h.system === 'security' ? '—' : (h.staffCount ?? 0)}</TableCell>
                  <TableCell>
                    <StatusBadge tone={h.active ? 'success' : 'neutral'}>{h.active ? 'Active' : 'Inactive'}</StatusBadge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={`Edit ${h.name}`} onClick={() => setEditing(h)}>
                        <Pencil />
                      </Button>
                      {!h.system ? (
                        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${h.name}`} onClick={() => setDeleting(h)}>
                          <Trash2 />
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {editing ? <HeadDialog key={editing === 'new' ? 'new' : editing.id} target={editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? ''}?`}
        description="Payslips already made keep this head. It is refused while any staff salary still uses it."
        confirmLabel="Delete"
        destructive
        loading={removeHead.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

function HeadDialog({ target, onClose }: { target: SalaryHead | 'new'; onClose: () => void }) {
  const { saveHead } = usePayrollMutations()
  const edit = target !== 'new' ? target : null
  const [name, setName] = useState(edit?.name ?? '')
  const [type, setType] = useState<'Earning' | 'Deduction'>(edit?.type ?? 'Earning')
  const [calc, setCalc] = useState(edit?.calc ?? 'Fixed')
  const [rate, setRate] = useState(String(edit?.rate || ''))
  const [prorate, setProrate] = useState(edit?.prorate ?? true)
  const [active, setActive] = useState(edit?.active ?? true)
  const system = !!edit?.system
  const valid = name.trim().length > 0 && (calc === 'Fixed' || Number(rate) > 0)

  async function submit() {
    try {
      const body = system
        ? { id: edit!.id, name: name.trim() }
        : { ...(edit ? { id: edit.id } : { type }), name: name.trim(), calc, rate: calc === 'Fixed' ? 0 : Number(rate), prorate, active }
      await saveHead.mutateAsync(body)
      toast.success(`${name.trim()} saved.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{edit ? `Edit ${edit.name}` : 'Add salary head'}</DialogTitle>
          {system ? <DialogDescription>This head is used by the system: only its name can change.</DialogDescription> : null}
        </DialogHeader>
        <div className="grid gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="h-name">Name</Label>
            <Input id="h-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dearness Allowance" />
          </div>
          {!system ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="h-type">Type</Label>
                  <NativeSelect id="h-type" options={['Earning', 'Deduction']} value={type} disabled={!!edit} onChange={(e) => setType(e.target.value as 'Earning' | 'Deduction')} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="h-calc">Worked out as</Label>
                  <select id="h-calc" className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm" value={calc} onChange={(e) => setCalc(e.target.value as SalaryHead['calc'])}>
                    <option value="Fixed">Fixed amount</option>
                    <option value="PercentOfBasic">% of Basic</option>
                  </select>
                </div>
              </div>
              {calc === 'PercentOfBasic' ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="h-rate">Percent of Basic</Label>
                  <Input id="h-rate" type="number" min={0.01} max={100} step={0.01} value={rate} onChange={(e) => setRate(e.target.value)} />
                </div>
              ) : null}
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  Cut for unpaid days
                  <span className="block text-xs text-muted-foreground">Reduced in proportion when someone has unpaid leave.</span>
                </span>
                <Switch checked={prorate} onCheckedChange={setProrate} />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Active</span>
                <Switch checked={active} onCheckedChange={setActive} />
              </label>
            </>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!valid || saveHead.isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- Security Money ------------------------------------------------------------------------------

function SecurityTab() {
  const { data, isLoading, isError, error, refetch } = useDeposits()
  const [open, setOpen] = useState(false)
  const [refunding, setRefunding] = useState<string | null>(null)
  const items = data?.items ?? []
  const active = new Set(items.filter((d) => d.status !== 'Refunded').map((d) => d.staffId))
  const target = items.find((d) => d.id === refunding)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Security money is deducted each month until the total is held, then refunded when the person leaves.</p>
        <Button onClick={() => setOpen(true)}>
          <ShieldCheck data-icon="inline-start" /> Start Security Money
        </Button>
      </div>
      <GlassPanel className="p-3 sm:p-4">
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : !items.length ? (
          <EmptyState icon={ShieldCheck} title="No security money" description="Start security money for a staff member to deduct it from their payslips." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Since</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Per month</TableHead>
                <TableHead className="text-right">Held</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">
                    {d.staffName} <span className="font-mono text-xs text-muted-foreground">{d.empCode}</span>
                  </TableCell>
                  <TableCell>{formatDate(d.since)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(d.target)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(d.monthlyDeduction)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatINR(d.held)}</TableCell>
                  <TableCell>
                    <AutoStatusBadge value={d.status} />
                    {d.refundedOn ? <span className="ml-2 text-xs text-muted-foreground">{formatDate(d.refundedOn)}</span> : null}
                  </TableCell>
                  <TableCell className="text-right">
                    {d.status !== 'Refunded' ? (
                      <Button size="sm" variant="outline" onClick={() => setRefunding(d.id)}>
                        <Undo2 data-icon="inline-start" /> Refund
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {open ? <SecurityDialog exclude={active} onClose={() => setOpen(false)} /> : null}
      {target ? <RefundDialog id={target.id} name={target.staffName ?? ''} held={target.held} onClose={() => setRefunding(null)} /> : null}
    </div>
  )
}

function SecurityDialog({ exclude, onClose }: { exclude: Set<string>; onClose: () => void }) {
  const { startSecurity } = usePayrollMutations()
  const [staffId, setStaffId] = useState('')
  const [target, setTarget] = useState('')
  const [monthly, setMonthly] = useState('')
  const [since, setSince] = useState(localToday())
  const t = Number(target)
  const m = Number(monthly)
  const valid = !!staffId && t > 0 && m > 0 && m <= t && !!since
  async function submit() {
    try {
      await startSecurity.mutateAsync({ staffId, target: t, monthlyDeduction: m, since })
      toast.success(`Security money started: ${formatINR(m)} a month up to ${formatINR(t)}.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start security money</DialogTitle>
          <DialogDescription>Deducted from each payslip created from now on, until the total is held.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff">Staff member</Label>
            <StaffPicker value={staffId} onChange={setStaffId} exclude={exclude} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sec-total">Total to hold</Label>
              <Input id="sec-total" type="number" min={1} value={target} onChange={(e) => setTarget(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sec-monthly">Deduct per month</Label>
              <Input id="sec-monthly" type="number" min={1} value={monthly} onChange={(e) => setMonthly(e.target.value)} aria-invalid={m > t && t > 0} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sec-since">Since</Label>
            <Input id="sec-since" type="date" value={since} onChange={(e) => setSince(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!valid || startSecurity.isPending}>
            Start
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RefundDialog({ id, name, held, onClose }: { id: string; name: string; held: number; onClose: () => void }) {
  const { refund } = usePayrollMutations()
  const [mode, setMode] = useState<PayMode>('Bank Transfer')
  const [reference, setReference] = useState('')
  const [date, setDate] = useState(localToday())
  const valid = (mode === 'Cash' || !!reference.trim()) && !!date
  async function submit() {
    try {
      await refund.mutateAsync({ id, mode, reference: reference.trim() || undefined, paidOn: date })
      toast.success(`${formatINR(held)} security money refunded to ${name}.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund security money · {name}</DialogTitle>
          <DialogDescription>{formatINR(held)} held will be paid back and deductions stop. This cannot be undone.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <PayoutFields mode={mode} setMode={setMode} reference={reference} setReference={setReference} date={date} setDate={setDate} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!valid || refund.isPending}>
            Refund {formatINR(held)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- Salary Transactions -------------------------------------------------------------------------

function TxnsTab() {
  const { session } = useAuth()
  const months = useMemo(() => sessionMonths(session), [session])
  const [month, setMonth] = useState('')
  const [kind, setKind] = useState('')
  const [page, setPage] = useState(1)
  const { data, isLoading, isError, error, refetch } = useSalaryTxns({ month: month || undefined, kind: kind || undefined, page })
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tx-month">Paid in</Label>
          <select
            id="tx-month"
            className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All months</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tx-kind">Type</Label>
          <NativeSelect
            id="tx-kind"
            className="w-40"
            placeholder="All types"
            options={['Salary', 'Advance', 'Security refund']}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value)
              setPage(1)
            }}
          />
        </div>
        {data ? <p className="ml-auto text-sm text-muted-foreground">Total paid out: <span className="font-semibold text-foreground">{formatINR(data.totalAmount)}</span></p> : null}
      </div>
      <GlassPanel className="p-3 sm:p-4">
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : isError || !data ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : !data.items.length ? (
          <EmptyState icon={Wallet} title="No payouts" description="Salary, advance and refund payouts appear here." />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Txn No</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>For</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-mono text-xs">{t.txnNo}</TableCell>
                    <TableCell>{formatDate(t.paidOn)}</TableCell>
                    <TableCell className="font-medium">
                      {t.staffName} <span className="font-mono text-xs text-muted-foreground">{t.empCode}</span>
                    </TableCell>
                    <TableCell>{t.kind}</TableCell>
                    <TableCell>{t.payslip ? `${t.payslip.slipNo} · ${monthName(t.payslip.month)}` : (t.remarks ?? '—')}</TableCell>
                    <TableCell>{t.mode}</TableCell>
                    <TableCell className="font-mono text-xs">{t.reference ?? '—'}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatINR(t.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="mt-3 flex items-center justify-end gap-2 text-sm">
              <span className="text-muted-foreground">
                Page {page} of {pages} · {data.total} payouts
              </span>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </>
        )}
      </GlassPanel>
    </div>
  )
}
