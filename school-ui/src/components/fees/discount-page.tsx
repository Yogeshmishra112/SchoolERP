'use client'

import { useState } from 'react'
import Link from 'next/link'
import { BadgePercent, Ban, CalendarClock, GraduationCap, ListOrdered, Plus, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { MoneyCell, RowActions } from '@/components/shared/table-parts'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { StudentSearch } from '@/components/shared/student-search'
import { useConcessions, useDiscountReport, useFeeDeskMutations, type Concession } from '@/lib/api/accounts'
import { errorMessage } from '@/lib/api/client'
import { sessionMonths, useFeeTypes } from '@/lib/api/fee-structures'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'
import { RangePicker, isoToday, useSessionDates } from './range-picker'
import { ErrorState } from '@/components/shared/error-state'

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const thisMonth = () => isoToday().slice(0, 7)

/** Discount: standing scholarships and concessions, and every rupee let off at the counter. */
export function DiscountPage() {
  const { hasPermission } = useAuth()
  const canGive = hasPermission('fees.discount')
  const canReport = hasPermission('fees.report')
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Discount" description="Scholarships and concessions lower a student’s fee every month; counter discounts and waived fines are listed with who gave them." />
      <Tabs defaultValue="concessions">
        <TabsList>
          <TabsTrigger value="concessions">Scholarships &amp; concessions</TabsTrigger>
          {canReport ? <TabsTrigger value="given">Discounts given</TabsTrigger> : null}
        </TabsList>
        <TabsContent value="concessions">
          <ConcessionsTab canGive={canGive} />
        </TabsContent>
        {canReport ? (
          <TabsContent value="given">
            <GivenTab />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  )
}

function ConcessionsTab({ canGive }: { canGive: boolean }) {
  const q = useConcessions()
  const [adding, setAdding] = useState(false)
  const [ending, setEnding] = useState<Concession | null>(null)
  const rows = q.data ?? []
  const month = thisMonth()
  const live = rows.filter((c) => !c.untilMonth || c.untilMonth >= month)
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Students with a concession" value={String(new Set(live.map((c) => c.studentId)).size)} icon={GraduationCap} tone="primary" loading={q.isLoading} />
        <StatCard label="Running concessions" value={String(live.length)} icon={ListOrdered} tone="info" loading={q.isLoading} />
        <StatCard label="Saved for families this session" value={formatINR(rows.reduce((a, c) => a + c.saving, 0))} icon={BadgePercent} tone="success" loading={q.isLoading} />
      </div>
      <GlassPanel className="overflow-x-auto p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <p className="text-sm font-medium">Scholarships &amp; concessions</p>
          {canGive ? (
            <Button size="sm" onClick={() => setAdding(true)}>
              <Plus data-icon="inline-start" /> Add concession
            </Button>
          ) : null}
        </div>
        {q.isLoading ? (
          <Skeleton className="m-4 h-32" />
        ) : q.isError ? (
          <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : !rows.length ? (
          <EmptyState icon={GraduationCap} title="No concessions yet" description="Add a scholarship, sibling or staff-ward concession: the student’s monthly fee drops by that much from the month you pick." />
        ) : (
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Student</TableHead>
                <TableHead>Fee</TableHead>
                <TableHead>Concession</TableHead>
                <TableHead>Months</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Saves (session)</TableHead>
                {canGive ? <TableHead className="no-print">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => {
                const over = !!c.untilMonth && c.untilMonth < month
                return (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link href={`/student-management/students/${c.studentId}`} className="font-medium hover:underline">
                        {c.studentName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {c.admissionNo} · {c.classLabel ?? '—'}
                      </p>
                    </TableCell>
                    <TableCell>{c.feeType}</TableCell>
                    <TableCell className="font-medium">{c.kind === 'Percent' ? `${c.value}% off` : `${formatINR(c.value)} off / month`}</TableCell>
                    <TableCell className="text-xs">
                      {monthLabel(c.fromMonth)} – {c.untilMonth ? monthLabel(c.untilMonth) : 'session end'} {over ? <StatusBadge tone="neutral">Ended</StatusBadge> : null}
                    </TableCell>
                    <TableCell className="text-xs">
                      {c.reason}
                      <p className="text-muted-foreground">Approved by {c.approvedByName}</p>
                    </TableCell>
                    <TableCell className="text-right">
                      <MoneyCell value={c.saving} />
                    </TableCell>
                    {canGive ? (
                      <TableCell className="no-print">
                        {!over ? <RowActions actions={[{ label: 'End', icon: XCircle, danger: true, onClick: () => setEnding(c) }]} /> : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {adding ? <ConcessionDialog onClose={() => setAdding(false)} /> : null}
      {ending ? <EndDialog row={ending} onClose={() => setEnding(null)} /> : null}
    </div>
  )
}

function ConcessionDialog({ onClose }: { onClose: () => void }) {
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)
  const months = sessionMonths(session?.startDate, session?.endDate)
  const types = useFeeTypes()
  const m = useFeeDeskMutations()
  const now = thisMonth()
  const [student, setStudent] = useState<{ id: string; label: string } | null>(null)
  const [f, setF] = useState({ feeTypeId: '', kind: 'Percent' as 'Percent' | 'Amount', value: '', fromMonth: months.includes(now) ? now : (months[0] ?? now), untilMonth: '', reason: '', approvedByName: '', note: '' })
  const options = [...(types.data?.items ?? []).filter((t) => t.active).map((t) => ({ value: t.id, label: t.name })), { value: 'transport', label: 'Transport Fee' }]
  const save = () => {
    if (!student) return
    m.addConcession.mutate(
      { studentId: student.id, feeTypeId: f.feeTypeId, kind: f.kind, value: Number(f.value), fromMonth: f.fromMonth, untilMonth: f.untilMonth || null, reason: f.reason, approvedByName: f.approvedByName, note: f.note || null },
      {
        onSuccess: () => {
          toast.success('Concession added; the student’s dues are updated')
          onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add scholarship or concession</DialogTitle>
          <DialogDescription>Lowers one fee every month in the period. Months already paid keep what was paid.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {student ? (
            <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
              <span className="font-medium">{student.label}</span>
              <Button size="sm" variant="ghost" onClick={() => setStudent(null)}>
                Change
              </Button>
            </div>
          ) : (
            <StudentSearch onPick={(s) => setStudent({ id: s.id, label: `${s.name} · ${s.classLabel}` })} />
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5 sm:col-span-3">
              <Label htmlFor="cn-fee">Fee</Label>
              <NativeSelect id="cn-fee" placeholder="Pick a fee" options={options} value={f.feeTypeId} onChange={(e) => setF({ ...f, feeTypeId: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cn-kind">Type</Label>
              <NativeSelect id="cn-kind" options={[{ value: 'Percent', label: '% off' }, { value: 'Amount', label: '₹ off a month' }]} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as 'Percent' | 'Amount' })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cn-val">{f.kind === 'Percent' ? 'Percent' : 'Rupees'}</Label>
              <Input id="cn-val" type="number" min={0} max={f.kind === 'Percent' ? 100 : undefined} value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} />
            </div>
            <div />
            <div className="grid gap-1.5">
              <Label htmlFor="cn-from">From</Label>
              <NativeSelect id="cn-from" options={months.map((x) => ({ value: x, label: monthLabel(x) }))} value={f.fromMonth} onChange={(e) => setF({ ...f, fromMonth: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cn-until">Until</Label>
              <NativeSelect id="cn-until" placeholder="Session end" options={months.filter((x) => x >= f.fromMonth).map((x) => ({ value: x, label: monthLabel(x) }))} value={f.untilMonth} onChange={(e) => setF({ ...f, untilMonth: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="cn-reason">Reason</Label>
              <Input id="cn-reason" placeholder="Merit scholarship, sibling, staff ward…" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cn-by">Approved by</Label>
              <Input id="cn-by" placeholder="Principal / Manager" value={f.approvedByName} onChange={(e) => setF({ ...f, approvedByName: e.target.value })} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cn-note">Note (optional)</Label>
            <Textarea id="cn-note" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!student || !f.feeTypeId || !Number(f.value) || f.reason.trim().length < 2 || f.approvedByName.trim().length < 2 || m.addConcession.isPending}>
            Add concession
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EndDialog({ row, onClose }: { row: Concession; onClose: () => void }) {
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)
  const months = sessionMonths(session?.startDate, session?.endDate).filter((x) => x >= row.fromMonth && (!row.untilMonth || x <= row.untilMonth))
  const now = thisMonth()
  const [until, setUntil] = useState(months.includes(now) ? now : '')
  const m = useFeeDeskMutations()
  const end = () =>
    m.endConcession.mutate(
      { id: row.id, untilMonth: until || null },
      {
        onSuccess: () => {
          toast.success(until ? `Ends after ${monthLabel(until)}` : 'Concession removed')
          onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>End concession</DialogTitle>
          <DialogDescription>
            {row.studentName}: {row.feeType}. The full fee applies from the month after the last month you pick. Removing it charges the full fee for every unpaid month.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="cn-end">Last month with the concession</Label>
          <NativeSelect id="cn-end" placeholder="Remove it completely" options={months.map((x) => ({ value: x, label: monthLabel(x) }))} value={until} onChange={(e) => setUntil(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={until ? 'default' : 'destructive'} onClick={end} disabled={m.endConcession.isPending}>
            {until ? 'End concession' : 'Remove concession'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function GivenTab() {
  const { start, end } = useSessionDates()
  const today = isoToday()
  const [range, setRange] = useState({ from: start, to: today > end ? end : today })
  const q = useDiscountReport(range.from, range.to)
  const r = q.data
  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="p-4">
        <RangePicker from={range.from} to={range.to} onChange={setRange} />
      </GlassPanel>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Discount at the counter" value={formatINR(r?.totals.given ?? 0)} icon={BadgePercent} tone="warning" loading={q.isLoading} />
        <StatCard label="Advance-payment discount" value={formatINR(r?.totals.advance ?? 0)} icon={CalendarClock} tone="info" loading={q.isLoading} />
        <StatCard label="Fines waived" value={formatINR(r?.totals.fineWaived ?? 0)} icon={Ban} tone="neutral" loading={q.isLoading} />
      </div>
      {r && r.byPerson.length ? (
        <GlassPanel className="overflow-x-auto p-0">
          <p className="border-b px-3 py-2 text-sm font-medium">By person who collected</p>
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Person</TableHead>
                <TableHead>Receipts</TableHead>
                <TableHead className="text-right">Discount given</TableHead>
                <TableHead className="text-right">Fine waived</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.byPerson.map((p) => (
                <TableRow key={p.name}>
                  <TableCell>{p.name}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{p.receipts}</TableCell>
                  <TableCell className="text-right">
                    <MoneyCell value={p.given} />
                  </TableCell>
                  <TableCell className="text-right">
                    <MoneyCell value={p.fineWaived} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </GlassPanel>
      ) : null}
      <GlassPanel className="overflow-x-auto p-0">
        {q.isLoading ? (
          <Skeleton className="m-4 h-32" />
        ) : q.isError ? (
          <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : !r?.items.length ? (
          <EmptyState title="No discounts in this period" />
        ) : (
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Receipt</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Fee</TableHead>
                <TableHead className="text-right">Discount</TableHead>
                <TableHead className="text-right">Advance</TableHead>
                <TableHead className="text-right">Fine waived</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.items.map((x) => (
                <TableRow key={x.receiptId}>
                  <TableCell>
                    <Link href={`/fee-management/receipt?id=${x.receiptId}`} className="font-medium text-primary hover:underline">
                      {x.receiptNo}
                    </Link>
                    <p className="text-xs text-muted-foreground">{formatDate(x.paidOn)}</p>
                  </TableCell>
                  <TableCell>
                    {x.studentName}
                    <p className="text-xs text-muted-foreground">{x.classLabel ?? '—'}</p>
                  </TableCell>
                  <TableCell className="text-xs">{x.heads}</TableCell>
                  <TableCell className="text-right">{x.given ? <MoneyCell value={x.given} /> : '—'}</TableCell>
                  <TableCell className="text-right">{x.advance ? <MoneyCell value={x.advance} /> : '—'}</TableCell>
                  <TableCell className="text-right">{x.fineWaived ? <MoneyCell value={x.fineWaived} /> : '—'}</TableCell>
                  <TableCell className="text-xs">{x.reason ?? '—'}</TableCell>
                  <TableCell className="text-xs">{x.collectedBy}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
    </div>
  )
}
