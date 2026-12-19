'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Ban, CalendarPlus, CircleCheck, KeyRound, Layers, Mail, MapPin, Phone, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { GlassPanel } from '@/components/shared/glass-panel'
import { EmptyState } from '@/components/shared/empty-state'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { NativeSelect } from '@/components/shared/native-select'
import { Field, SubscriptionFields, draftFor, validateDraft, type SubscriptionDraft } from '@/components/platform/subscription-fields'
import { SchoolStatusBadge, SubscriptionBadge, TicketStatusBadge, UsageMeter, dueText } from '@/components/platform/shared'
import { formatDate, formatINR } from '@/lib/format'
import { TODAY } from '@/lib/mock/data'
import { addDays } from '@/lib/mock/random'
import { changePlan, planOf, renewSubscription, setSchoolStatus, subscriptionState, usePlatform, type PlatformSchool } from '@/lib/platform/store'
import { errorMessage } from '@/lib/api/client'

export function SchoolDetail({ id }: { id: string }) {
  const platform = usePlatform()
  const school = platform.schools.find((s) => s.id === id)
  const [dialog, setDialog] = useState<'renew' | 'plan' | 'suspend' | 'activate' | null>(null)

  if (!school) {
    return (
      <div className="flex flex-col gap-4">
        <title>School not found · Super Admin</title>
        <BackLink />
        <EmptyState title="School not found" description="It may have been registered in another browser — demo data lives in this browser only." />
      </div>
    )
  }

  const plan = planOf(platform, school.planId)
  const tickets = platform.tickets.filter((t) => t.schoolId === school.id)
  const paid = school.payments.reduce((n, p) => n + p.amount, 0)
  const sub = subscriptionState(school)

  return (
    <div className="flex flex-col gap-4">
      <title>{`${school.name} · Super Admin`}</title>
      <BackLink />

      <GlassPanel strong className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{school.name}</h1>
            <SchoolStatusBadge status={school.status} />
            <SubscriptionBadge school={school} />
          </div>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5" />
            {school.address}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {school.code} · {school.board} · registered {formatDate(school.createdAt)}
          </p>
          {school.status !== 'active' && school.statusReason ? (
            <p className="mt-2 rounded-lg bg-destructive/8 px-2.5 py-1.5 text-xs text-destructive">Reason: {school.statusReason}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDialog('renew')}>
            <CalendarPlus />
            Renew / extend
          </Button>
          <Button variant="outline" onClick={() => setDialog('plan')}>
            <Layers />
            Change plan
          </Button>
          {school.status === 'active' ? (
            <Button variant="outline" className="text-destructive" onClick={() => setDialog('suspend')}>
              <Ban />
              Suspend
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setDialog('activate')}>
              <CircleCheck />
              Activate
            </Button>
          )}
        </div>
      </GlassPanel>

      <div className="grid gap-4 lg:grid-cols-3">
        <GlassPanel className="flex flex-col gap-3 p-4">
          <h2 className="font-semibold">Subscription</h2>
          <Info label="Plan" value={plan ? `${plan.name} · ${formatINR(plan.pricePerStudent)}/student/year` : '—'} />
          <Info label="Period" value={`${formatDate(school.subscriptionStart)} → ${formatDate(school.subscriptionEnd)}`} />
          <Info label="Status" value={dueText(school.subscriptionEnd)} tone={sub === 'expired' ? 'text-destructive' : sub === 'expiring' ? 'text-warning-foreground dark:text-warning' : undefined} />
          <div>
            <p className="text-xs text-muted-foreground">Students used</p>
            <div className="mt-1">
              <UsageMeter used={school.studentsUsed} limit={school.studentLimit} />
            </div>
          </div>
          <p className="rounded-lg bg-muted/60 px-2.5 py-2 text-[11px] text-muted-foreground">
            An expired subscription only shows a reminder banner in the school. It never blocks admissions, staff or edits. Only Suspend blocks access.
          </p>
        </GlassPanel>

        <GlassPanel className="flex flex-col gap-3 p-4">
          <h2 className="font-semibold">School admin</h2>
          <Info label="Name" value={school.adminName} />
          <Info label="Login" value={school.adminLogin} icon={Mail} />
          <Info label="Mobile" value={school.adminMobile} icon={Phone} />
          <Button variant="outline" size="sm" className="w-fit" onClick={() => toast.success(`Password reset link sent to ${school.adminLogin} (demo).`)}>
            <KeyRound />
            Send password reset
          </Button>
        </GlassPanel>

        <GlassPanel className="flex flex-col gap-3 p-4">
          <h2 className="font-semibold">Modules in plan</h2>
          <div className="flex flex-wrap gap-1.5">
            {plan?.modules.map((m) => (
              <span key={m} className="rounded-md bg-primary/8 px-2 py-0.5 text-xs text-primary">
                {m}
              </span>
            ))}
          </div>
          <Info label="Total paid" value={formatINR(paid)} />
        </GlassPanel>
      </div>

      <GlassPanel className="p-4">
        <h2 className="mb-3 font-semibold">Billing history</h2>
        {school.payments.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Limit</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {school.payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.invoiceNo}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(p.date)}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{p.period.split(' → ').map((d) => formatDate(d)).join(' → ')}</TableCell>
                  <TableCell>{planOf(platform, p.planId)?.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.studentLimit}</TableCell>
                  <TableCell>
                    {p.mode}
                    {p.reference ? <span className="block font-mono text-[11px] text-muted-foreground">{p.reference}</span> : null}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatINR(p.amount)}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon-sm" aria-label={`Print invoice ${p.invoiceNo}`} onClick={() => toast.info('Invoice print is not specified yet.')}>
                      <Printer />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">No payments recorded.</p>
        )}
      </GlassPanel>

      <GlassPanel className="p-4">
        <h2 className="mb-3 font-semibold">Tickets from this school</h2>
        {tickets.length ? (
          <ul className="divide-y divide-border/60">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link href={`/super-admin/tickets?open=${t.id}`} className="flex items-center gap-3 py-2.5 hover:text-primary">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{t.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t.number} · {t.module} · {formatDate(t.createdAt)}
                    </span>
                  </span>
                  <TicketStatusBadge status={t.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">No tickets.</p>
        )}
      </GlassPanel>

      <RenewDialog school={school} open={dialog === 'renew'} onOpenChange={(o) => setDialog(o ? 'renew' : null)} />
      <PlanDialog school={school} open={dialog === 'plan'} onOpenChange={(o) => setDialog(o ? 'plan' : null)} />
      <SuspendDialog school={school} open={dialog === 'suspend'} onOpenChange={(o) => setDialog(o ? 'suspend' : null)} />
      <ConfirmDialog
        open={dialog === 'activate'}
        onOpenChange={(o) => setDialog(o ? 'activate' : null)}
        title={`Activate ${school.name}?`}
        description="Staff can sign in and work again straight away."
        confirmLabel="Activate"
        onConfirm={async () => {
          try {
            await setSchoolStatus(school.id, 'active')
            toast.success(`${school.name} is active again.`)
            setDialog(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </div>
  )
}

function BackLink() {
  return (
    <Button variant="ghost" size="sm" className="w-fit" render={<Link href="/super-admin/schools" />} nativeButton={false}>
      <ArrowLeft />
      All Schools
    </Button>
  )
}

function Info({ label, value, icon: Icon, tone }: { label: string; value: string; icon?: typeof Mail; tone?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`flex items-center gap-1.5 text-sm font-medium ${tone ?? ''}`}>
        {Icon ? <Icon className="size-3.5 text-muted-foreground" /> : null}
        {value}
      </p>
    </div>
  )
}

/** A renewal starts the day after the current period ends, or today if it already lapsed. */
function RenewDialog({ school, open, onOpenChange }: { school: PlatformSchool; open: boolean; onOpenChange: (o: boolean) => void }) {
  const platform = usePlatform()
  const start = school.subscriptionEnd >= TODAY ? addDays(school.subscriptionEnd, 1) : TODAY
  const [draft, setDraft] = useState<SubscriptionDraft>(() => draftFor(planOf(platform, school.planId), start, school.studentLimit))
  const [invalid, setInvalid] = useState<string[]>([])

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setDraft(draftFor(planOf(platform, school.planId), start, school.studentLimit))
        onOpenChange(o)
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Renew subscription</DialogTitle>
          <DialogDescription>
            {school.name} · current period ends {formatDate(school.subscriptionEnd)}. Recording the payment issues an invoice.
          </DialogDescription>
        </DialogHeader>
        <SubscriptionFields plans={platform.plans} value={draft} onChange={(d) => { setDraft(d); setInvalid([]) }} invalid={invalid} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              const bad = validateDraft(draft)
              if (bad.length) {
                setInvalid(bad)
                return
              }
              try {
              const p = await renewSubscription(school.id, {
                planId: draft.planId,
                studentLimit: Number(draft.studentLimit),
                start: draft.start,
                months: Number(draft.months),
                amount: Number(draft.amount),
                mode: draft.mode,
                reference: draft.reference,
              })
              toast.success(`Renewed. Invoice ${p.invoiceNo} for ${formatINR(p.amount)}.`)
              onOpenChange(false)
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            Record payment & renew
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PlanDialog({ school, open, onOpenChange }: { school: PlatformSchool; open: boolean; onOpenChange: (o: boolean) => void }) {
  const platform = usePlatform()
  const [planId, setPlanId] = useState(school.planId)
  const [limit, setLimit] = useState(String(school.studentLimit))
  const plans = platform.plans.filter((p) => p.active)
  const tooLow = Number(limit) < school.studentsUsed

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setPlanId(school.planId)
          setLimit(String(school.studentLimit))
        }
        onOpenChange(o)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change plan or student limit</DialogTitle>
          <DialogDescription>Applies now, for the rest of the current period. Bill any difference with the next renewal.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Plan" required>
            <NativeSelect options={plans.map((p) => p.name)} value={plans.find((p) => p.id === planId)?.name} onChange={(e) => setPlanId(plans.find((p) => p.name === e.target.value)?.id ?? planId)} />
          </Field>
          <Field label="Student limit" required hint={`${school.studentsUsed} students enrolled now.`}>
            <Input type="number" min={1} value={limit} aria-invalid={tooLow} onChange={(e) => setLimit(e.target.value)} />
          </Field>
        </div>
        {tooLow ? <p className="text-xs text-destructive">The limit can’t be lower than the students already enrolled.</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={tooLow || !(Number(limit) > 0)}
            onClick={async () => {
              try {
                await changePlan(school.id, planId, Number(limit))
                toast.success('Plan updated.')
                onOpenChange(false)
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SuspendDialog({ school, open, onOpenChange }: { school: PlatformSchool; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [status, setStatus] = useState<'suspended' | 'inactive'>('suspended')
  const [reason, setReason] = useState('')
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setReason('')
        onOpenChange(o)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Suspend {school.name}?</DialogTitle>
          <DialogDescription>Every user of this school is blocked at sign-in until you activate it again. Data is kept.</DialogDescription>
        </DialogHeader>
        <Field label="Action" required>
          <NativeSelect options={['Suspend', 'Mark inactive']} value={status === 'suspended' ? 'Suspend' : 'Mark inactive'} onChange={(e) => setStatus(e.target.value === 'Suspend' ? 'suspended' : 'inactive')} />
        </Field>
        <Field label="Reason" required>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Shown to you here, not to the school." />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim()}
            onClick={async () => {
              try {
                await setSchoolStatus(school.id, status, reason.trim())
                toast.success(`${school.name} is now ${status}.`)
                onOpenChange(false)
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            {status === 'suspended' ? 'Suspend school' : 'Mark inactive'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
