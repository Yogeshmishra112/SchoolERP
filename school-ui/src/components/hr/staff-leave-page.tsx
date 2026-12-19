'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarPlus, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RowActions } from '@/components/shared/table-parts'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { useStaffOptions } from '@/lib/api/academics'
import { errorMessage } from '@/lib/api/client'
import { LEAVE_TYPE_NAME, useHrMutations, useLeaveBalance, useLeaves, useMyDay, type LeaveRow, type LeaveStatus, type LeaveType } from '@/lib/api/hr'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { ErrorState } from '@/components/shared/error-state'

const todayIso = () => new Date().toLocaleDateString('en-CA')
const STATUS_TONE: Record<LeaveStatus, Tone> = { Pending: 'warning', Approved: 'success', Rejected: 'danger', Cancelled: 'neutral' }
const period = (l: Pick<LeaveRow, 'fromDate' | 'toDate' | 'halfDay'>) =>
  l.fromDate === l.toDate ? `${formatDate(l.fromDate)}${l.halfDay ? ` (${l.halfDay.toLowerCase()} half)` : ''}` : `${formatDate(l.fromDate)} – ${formatDate(l.toDate)}`

export function StaffLeavePage() {
  const { hasPermission } = useAuth()
  const hr = hasPermission('hr.view')
  const me = useMyDay()
  const mineOk = !!me.data?.staffId
  const router = useRouter()
  const search = useSearchParams()
  const tab = search.get('tab') ?? (hr ? 'all' : 'mine')
  const [applyOpen, setApplyOpen] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Staff Leave" description="Staff apply for leave here; HR or the principal approves. Casual, sick and privilege leave come out of each person's yearly allowance (set on the staff profile); leave without pay is unpaid in Payroll.">
        {mineOk || hr ? (
          <Button onClick={() => setApplyOpen(true)}>
            <CalendarPlus /> Apply for leave
          </Button>
        ) : null}
      </PageHeader>
      {me.isLoading ? (
        <Skeleton className="h-40" />
      ) : me.isError ? (
        <ErrorState description={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      ) : (
        <Tabs value={tab} onValueChange={(v) => router.replace(`?tab=${String(v)}`, { scroll: false })}>
          <TabsList>
            {hr ? <TabsTrigger value="all">Applications</TabsTrigger> : null}
            {mineOk ? <TabsTrigger value="mine">My leave</TabsTrigger> : null}
          </TabsList>
          {hr ? (
            <TabsContent value="all" className="mt-4">
              <ApplicationsTab />
            </TabsContent>
          ) : null}
          {mineOk ? (
            <TabsContent value="mine" className="mt-4">
              <MyLeaveTab />
            </TabsContent>
          ) : null}
          {!hr && !mineOk ? <EmptyState title="No staff record" description="Your login is not linked to a staff record, so there is no leave to show." /> : null}
        </Tabs>
      )}
      {applyOpen ? <ApplyDialog open onOpenChange={setApplyOpen} hr={hr} myStaffId={me.data?.staffId ?? null} /> : null}
    </div>
  )
}

// ---- balances -------------------------------------------------------------------------------------

function Balances({ staffId }: { staffId: string | null }) {
  const b = useLeaveBalance(staffId)
  if (b.isLoading) return <Skeleton className="h-20" />
  if (b.isError) return <p className="text-sm text-destructive">Could not load the leave balance. {errorMessage(b.error)}</p>
  if (!b.data) return null
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {b.data.balances.map((x) => (
        <div key={x.type} className="rounded-lg border border-border/60 p-3">
          <div className="text-xs text-muted-foreground">{LEAVE_TYPE_NAME[x.type]}</div>
          <div className="text-xl font-semibold tabular-nums">
            {x.left} <span className="text-sm font-normal text-muted-foreground">of {x.allowed} left</span>
          </div>
          {x.pending ? <div className="text-xs text-amber-600 dark:text-amber-400">{x.pending} waiting for approval</div> : null}
        </div>
      ))}
      <div className="rounded-lg border border-border/60 p-3">
        <div className="text-xs text-muted-foreground">Leave without pay</div>
        <div className="text-xl font-semibold tabular-nums">
          {b.data.lwp} <span className="text-sm font-normal text-muted-foreground">days taken</span>
        </div>
      </div>
    </div>
  )
}

// ---- my leave ---------------------------------------------------------------------------------------

function MyLeaveTab() {
  const q = useLeaves({ mine: true })
  return (
    <div className="flex flex-col gap-3">
      <Balances staffId={null} />
      <LeaveTable rows={q.data?.items} loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} showName={false} empty="You have not applied for leave this session." />
    </div>
  )
}

// ---- all applications (HR) -----------------------------------------------------------------------

function ApplicationsTab() {
  const [status, setStatus] = useState<LeaveStatus | ''>('Pending')
  const q = useLeaves({ status: status || undefined })
  const c = q.data?.counts
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {(['Pending', 'Approved', 'Rejected', ''] as const).map((s) => (
          <Button key={s || 'all'} size="sm" variant={status === s ? 'default' : 'outline'} onClick={() => setStatus(s)}>
            {s || 'All'}
            {s && c ? ` (${c[s.toLowerCase() as 'pending' | 'approved' | 'rejected']})` : ''}
          </Button>
        ))}
      </div>
      <LeaveTable rows={q.data?.items} loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} showName empty={status === 'Pending' ? 'No leave waiting for approval.' : 'No applications.'} />
    </div>
  )
}

function LeaveTable({ rows, loading, showName, empty, error, onRetry }: { rows?: LeaveRow[]; loading: boolean; showName: boolean; empty: string; error?: unknown; onRetry?: () => void }) {
  const { decide } = useHrMutations()
  const [deciding, setDeciding] = useState<{ row: LeaveRow; action: 'approve' | 'reject' } | null>(null)
  const [note, setNote] = useState('')

  async function run(row: LeaveRow, action: 'approve' | 'reject' | 'cancel', n?: string) {
    try {
      await decide.mutateAsync({ id: row.id, action, note: n })
      toast.success(action === 'approve' ? `Leave approved for ${row.name}` : action === 'reject' ? 'Leave rejected' : 'Leave cancelled')
      setDeciding(null)
      setNote('')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="min-w-0 overflow-x-auto p-0">
      {loading ? (
        <div className="p-4">
          <Skeleton className="h-40" />
        </div>
      ) : error ? (
        <ErrorState description={errorMessage(error)} onRetry={onRetry} />
      ) : !rows?.length ? (
        <EmptyState title="Nothing here" description={empty} />
      ) : (
        <Table framed={false}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {showName ? <TableHead>Staff</TableHead> : null}
              <TableHead>Leave</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead className="text-right">Days</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="no-print">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className="align-top">
                {showName ? (
                  <TableCell>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted-foreground">{r.empCode}</div>
                  </TableCell>
                ) : null}
                <TableCell className="whitespace-nowrap">{r.typeName}</TableCell>
                <TableCell className="whitespace-nowrap">{period(r)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.days}</TableCell>
                <TableCell className="max-w-72 min-w-48 whitespace-normal">
                  <div>{r.reason}</div>
                  <div className="text-xs text-muted-foreground">
                    Applied by {r.appliedByName} on {formatDate(r.appliedAt.slice(0, 10))}
                  </div>
                </TableCell>
                <TableCell>
                  <StatusBadge tone={STATUS_TONE[r.status]}>{r.status}</StatusBadge>
                  {r.decidedByName ? (
                    <div className="mt-1 text-xs text-muted-foreground">
                      by {r.decidedByName}
                      {r.decisionNote ? ` · ${r.decisionNote}` : ''}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="no-print">
                  <RowActions
                    actions={[
                      { label: 'Approve', icon: Check, primary: true, hidden: !r.canDecide, onClick: () => setDeciding({ row: r, action: 'approve' }) },
                      { label: 'Reject', icon: X, danger: true, hidden: !r.canDecide, onClick: () => setDeciding({ row: r, action: 'reject' }) },
                      { label: 'Cancel leave', hidden: !r.canCancel || r.canDecide, disabled: decide.isPending, onClick: () => run(r, 'cancel') },
                    ]}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dialog open={!!deciding} onOpenChange={(o) => !o && setDeciding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{deciding?.action === 'approve' ? 'Approve leave' : 'Reject leave'}</DialogTitle>
            <DialogDescription>
              {deciding ? `${deciding.row.name} · ${deciding.row.typeName} · ${period(deciding.row)} · ${deciding.row.days} day${deciding.row.days === 1 ? '' : 's'}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1">
            <Label htmlFor="leave-note">Note {deciding?.action === 'reject' ? '(tell them why)' : '(optional)'}</Label>
            <Textarea id="leave-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeciding(null)}>
              Back
            </Button>
            <Button variant={deciding?.action === 'reject' ? 'destructive' : 'default'} disabled={decide.isPending} onClick={() => deciding && run(deciding.row, deciding.action, note.trim() || undefined)}>
              {deciding?.action === 'approve' ? 'Approve' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GlassPanel>
  )
}

// ---- apply -----------------------------------------------------------------------------------------

function ApplyDialog({ open, onOpenChange, hr, myStaffId }: { open: boolean; onOpenChange: (o: boolean) => void; hr: boolean; myStaffId: string | null }) {
  const staff = useStaffOptions()
  const { apply } = useHrMutations()
  const [staffId, setStaffId] = useState(myStaffId ?? '')
  const [type, setType] = useState<LeaveType>('CL')
  const [from, setFrom] = useState(todayIso())
  const [to, setTo] = useState(todayIso())
  const [half, setHalf] = useState<'' | 'First' | 'Second'>('')
  const [reason, setReason] = useState('')
  const oneDay = from === to
  const other = hr && staffId !== myStaffId

  const options = (staff.data ?? []).map((s) => ({ value: s.id, label: `${s.name} (${s.empCode})` }))
  async function submit() {
    try {
      const row = await apply.mutateAsync({ ...(other ? { staffId } : {}), type, fromDate: from, toDate: to < from ? from : to, halfDay: oneDay && half ? half : null, reason })
      toast.success(`${row.days} day${row.days === 1 ? '' : 's'} of ${row.typeName.toLowerCase()} sent for approval`)
      onOpenChange(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Apply for leave</DialogTitle>
          <DialogDescription>Only school days count (off days in the bell schedule are skipped). The leave waits for HR or the principal to approve it.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {hr ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor="lv-staff">Staff member</Label>
              <NativeSelect id="lv-staff" placeholder="Pick a staff member" options={options} value={staffId} onChange={(e) => setStaffId(e.target.value)} />
            </div>
          ) : null}
          {staffId ? <Balances staffId={other ? staffId : null} /> : null}
          <div className="flex flex-col gap-1">
            <Label htmlFor="lv-type">Leave type</Label>
            <NativeSelect
              id="lv-type"
              options={(Object.keys(LEAVE_TYPE_NAME) as LeaveType[]).map((t) => ({ value: t, label: LEAVE_TYPE_NAME[t] }))}
              value={type}
              onChange={(e) => setType(e.target.value as LeaveType)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="lv-from">From</Label>
              <Input id="lv-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="lv-to">To</Label>
              <Input id="lv-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          {oneDay ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor="lv-half">Half day</Label>
              <NativeSelect
                id="lv-half"
                options={[
                  { value: '', label: 'Full day' },
                  { value: 'First', label: 'First half' },
                  { value: 'Second', label: 'Second half' },
                ]}
                value={half}
                onChange={(e) => setHalf(e.target.value as '' | 'First' | 'Second')}
              />
            </div>
          ) : null}
          <div className="flex flex-col gap-1">
            <Label htmlFor="lv-reason">Reason</Label>
            <Textarea id="lv-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="Family function in Kanpur" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={apply.isPending || !staffId || reason.trim().length < 3}>
            Send for approval
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
