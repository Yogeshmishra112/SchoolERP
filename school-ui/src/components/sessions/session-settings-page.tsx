'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowRight, CalendarPlus, CheckCircle2, Circle, Eye, GraduationCap, ListOrdered, Pencil, Power, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RowActions } from '@/components/shared/table-parts'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import {
  COPY_PARTS,
  useRolloverMutations,
  useSessionOverview,
  type CopyKey,
  type NextSessionReport,
  type PromoteAllInput,
  type PromoteAllReport,
  type RollsReport,
  type SessionRow,
} from '@/lib/api/rollover'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ErrorState } from '@/components/shared/error-state'

const plusYear = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4)}`

// ---- edit timings -------------------------------------------------------------------------------

function EditDialog({ session, onClose }: { session: SessionRow; onClose: () => void }) {
  const { update } = useRolloverMutations()
  const [f, setF] = useState({ ...session })
  const set = (k: keyof SessionRow, v: string | number) => setF((x) => ({ ...x, [k]: v }))
  const save = () =>
    update.mutate(
      { id: f.id, summerFrom: f.summerFrom, summerTo: f.summerTo, winterFrom: f.winterFrom, winterTo: f.winterTo, activeTiming: f.activeTiming, studentLimit: Number(f.studentLimit) },
      { onSuccess: () => (toast.success(`Session ${f.name} saved`), onClose()), onError: (e) => toast.error(errorMessage(e)) },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Session {session.name}</DialogTitle>
          <DialogDescription>
            {formatDate(session.startDate)} – {formatDate(session.endDate)}. Dates cannot change once a session holds students and fees.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['summerFrom', 'Summer time from'],
              ['summerTo', 'Summer time to'],
              ['winterFrom', 'Winter time from'],
              ['winterTo', 'Winter time to'],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="grid gap-1.5">
              <Label htmlFor={k}>{label}</Label>
              <Input id={k} type="time" value={f[k]} onChange={(e) => set(k, e.target.value)} />
            </div>
          ))}
          <div className="grid gap-1.5">
            <Label htmlFor="timing">School timing now</Label>
            <NativeSelect id="timing" options={['Summer', 'Winter']} value={f.activeTiming} onChange={(e) => set('activeTiming', e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="limit">Student limit</Label>
            <Input id="limit" type="number" min={0} value={f.studentLimit} onChange={(e) => set('studentLimit', e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={update.isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- step 1: prepare next session ---------------------------------------------------------------

function NextSessionDialog({ from, later, onClose }: { from: SessionRow; later: SessionRow[]; onClose: () => void }) {
  const { next } = useRolloverMutations()
  const { reload } = useAuth()
  const startY = Number(from.startDate.slice(0, 4)) + 1
  const [mode, setMode] = useState<'create' | 'existing'>(later.length ? 'existing' : 'create')
  const [name, setName] = useState(`${startY}-${startY + 1}`)
  const [startDate, setStart] = useState(plusYear(from.startDate))
  const [endDate, setEnd] = useState(plusYear(from.endDate))
  const [toId, setToId] = useState(later.at(-1)?.id ?? '')
  const [copy, setCopy] = useState<Record<CopyKey, boolean>>(() => Object.fromEntries(COPY_PARTS.map((p) => [p.key, true])) as Record<CopyKey, boolean>)
  const [report, setReport] = useState<NextSessionReport | null>(null)

  const run = (dryRun: boolean) =>
    next.mutate(
      { ...(mode === 'create' ? { create: { name, startDate, endDate } } : { toSessionId: toId }), copy, dryRun },
      {
        onSuccess: async (r) => {
          setReport(r)
          if (!r.preview) {
            toast.success(`${r.to.name} is ready`)
            await reload()
            onClose()
          }
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  const changed = () => setReport(null)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Prepare the next session</DialogTitle>
          <DialogDescription>
            Copies this year&apos;s set-up from {from.name}. Students are not moved here (that is step 2), and {from.name} stays active until step 4.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {later.length ? (
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === 'existing'} onChange={() => (setMode('existing'), changed())} /> Use a session already made
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === 'create'} onChange={() => (setMode('create'), changed())} /> Create a new one
              </label>
            </div>
          ) : null}
          {mode === 'create' ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="ns-name">Session</Label>
                <Input id="ns-name" value={name} onChange={(e) => (setName(e.target.value), changed())} placeholder="2027-2028" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ns-start">Starts</Label>
                <Input id="ns-start" type="date" value={startDate} onChange={(e) => (setStart(e.target.value), changed())} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ns-end">Ends</Label>
                <Input id="ns-end" type="date" value={endDate} onChange={(e) => (setEnd(e.target.value), changed())} />
              </div>
            </div>
          ) : (
            <NativeSelect
              aria-label="Next session"
              className="w-56"
              options={later.map((s) => s.name)}
              value={later.find((s) => s.id === toId)?.name ?? ''}
              onChange={(e) => (setToId(later.find((s) => s.name === e.target.value)?.id ?? ''), changed())}
            />
          )}
          <div>
            <p className="mb-2 text-sm font-medium">Copy into it</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {COPY_PARTS.map((p) => {
                const step = report?.steps[p.key]
                return (
                  <label key={p.key} className="flex items-start gap-2 rounded-lg border p-2.5 text-sm">
                    <Checkbox className="mt-0.5" checked={copy[p.key]} onCheckedChange={(v) => (setCopy((c) => ({ ...c, [p.key]: !!v })), changed())} />
                    <span className="min-w-0">
                      <span className="font-medium">{p.label}</span>
                      <span className="block text-xs text-muted-foreground">{step ? `${step.done ? `${step.copied} to copy. ` : ''}${step.note}` : p.hint}</span>
                    </span>
                    {step ? <StatusBadge tone={step.done ? 'success' : 'warning'} className="ml-auto shrink-0">{step.done ? step.copied : 'skip'}</StatusBadge> : null}
                  </label>
                )
              })}
            </div>
          </div>
          {report?.preview ? (
            <p className="rounded-lg bg-primary/10 p-2.5 text-sm">
              Preview only: nothing is saved yet. {report.created ? `${report.to.name} will be created (${formatDate(report.to.startDate)} – ${formatDate(report.to.endDate)}, same timings and limit). ` : ''}
              Parts that already have data in {report.to.name} are skipped, so running this again is safe.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {report?.preview ? (
            <Button onClick={() => run(false)} disabled={next.isPending}>
              {report.created ? `Create ${report.to.name} and copy` : 'Copy now'}
            </Button>
          ) : (
            <Button onClick={() => run(true)} disabled={next.isPending || (mode === 'existing' && !toId)}>
              <Eye /> Preview
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- step 2: promote everyone -------------------------------------------------------------------

function PromoteDialog({ from, to, onClose }: { from: SessionRow; to: SessionRow; onClose: () => void }) {
  const { promoteAll } = useRolloverMutations()
  const [opts, setOpts] = useState<Omit<PromoteAllInput, 'toSessionId' | 'dryRun'>>({ failed: 'repeat', compartment: 'wait', pending: 'wait' })
  const [report, setReport] = useState<PromoteAllReport | null>(null)
  const run = (dryRun: boolean) =>
    promoteAll.mutate(
      { toSessionId: to.id, ...opts, dryRun },
      {
        onSuccess: (r) => {
          setReport(r)
          if (!r.preview) toast.success(`${r.totals.promoted + r.totals.repeating} students placed in ${r.to}`)
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  const pick = <K extends keyof typeof opts>(k: K, label: string, choices: Array<[(typeof opts)[K], string]>) => (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      <NativeSelect
        aria-label={label}
        options={choices.map((c) => c[1])}
        value={choices.find((c) => c[0] === opts[k])![1]}
        onChange={(e) => (setOpts((o) => ({ ...o, [k]: choices.find((c) => c[1] === e.target.value)![0] })), setReport(null))}
      />
    </div>
  )
  const t = report?.totals
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Promote students: {from.name} → {to.name}
          </DialogTitle>
          <DialogDescription>
            Every active student goes to the next class by the final result of published exams (a class without weighted exams goes up as passed). Section stays the same where the next class has it. Students already placed in {to.name} are not touched; the last class passes out.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          {pick('failed', 'Failed students', [
            ['repeat', 'Keep in the same class'],
            ['wait', 'Leave for me to decide'],
          ])}
          {pick('compartment', 'Compartment', [
            ['wait', 'Leave for me to decide'],
            ['promote', 'Promote'],
          ])}
          {pick('pending', 'Result pending', [
            ['wait', 'Leave for me to decide'],
            ['promote', 'Promote'],
          ])}
        </div>
        {report ? (
          <div className="max-h-80 overflow-auto rounded-lg border">
            <Table framed={false}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Class</TableHead>
                  <TableHead>Goes to</TableHead>
                  <TableHead className="text-right">Students</TableHead>
                  <TableHead className="text-right">Promoted</TableHead>
                  <TableHead className="text-right">Same class</TableHead>
                  <TableHead className="text-right">Already placed</TableHead>
                  <TableHead className="text-right">Passed out</TableHead>
                  <TableHead>Waiting for you</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.classes.map((c) => {
                  const w = c.waiting
                  const waits = [w.failed && `${w.failed} failed`, w.compartment && `${w.compartment} compartment`, w.pending && `${w.pending} pending`, w.stream && `${w.stream} need a stream`].filter(Boolean)
                  return (
                    <TableRow key={c.classId}>
                      <TableCell className="font-medium">{c.classLabel}</TableCell>
                      <TableCell className="text-muted-foreground">{c.nextClass ?? 'Passes out'}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.students}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.promoted || '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.repeating || '—'}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">{c.alreadyPlaced || '—'}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.passedOut || '—'}</TableCell>
                      <TableCell>{waits.length ? <StatusBadge tone="warning">{waits.join(', ')}</StatusBadge> : '—'}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        ) : null}
        {t ? (
          <p className={cn('rounded-lg p-2.5 text-sm', report!.preview ? 'bg-primary/10' : 'bg-success/10')}>
            {report!.preview ? 'Preview: ' : 'Done: '}
            {t.promoted} promoted, {t.repeating} in the same class, {t.passedOut} passed out, {t.alreadyPlaced} already placed, {t.waiting} waiting.
            {t.waiting ? (
              <>
                {' '}
                Place the waiting students one by one in{' '}
                <Link className="text-primary underline" href="/student-management/promotion-and-migration">
                  Promotion &amp; Migration
                </Link>
                .
              </>
            ) : null}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {report && !report.preview ? 'Close' : 'Cancel'}
          </Button>
          {report?.preview ? (
            <Button onClick={() => run(false)} disabled={promoteAll.isPending || !(t!.promoted + t!.repeating)}>
              Place {t!.promoted + t!.repeating} students
            </Button>
          ) : !report ? (
            <Button onClick={() => run(true)} disabled={promoteAll.isPending}>
              <Eye /> Preview
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- step 3: roll numbers -----------------------------------------------------------------------

function RollsDialog({ to, onClose }: { to: SessionRow; onClose: () => void }) {
  const { rolls } = useRolloverMutations()
  const [order, setOrder] = useState<'name' | 'admissionNo'>('name')
  const [report, setReport] = useState<RollsReport | null>(null)
  const run = (dryRun: boolean) =>
    rolls.mutate(
      { toSessionId: to.id, order, dryRun },
      {
        onSuccess: (r) => {
          setReport(r)
          if (!r.preview) toast.success(`${r.assigned} roll numbers given in ${r.session}`)
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Roll numbers in {to.name}</DialogTitle>
          <DialogDescription>Gives a roll number to every student of {to.name} who has none, section by section, after the highest number already used. Numbers already given never change; edit one in Bulk Edit.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="roll-order">In order of</Label>
          <NativeSelect
            id="roll-order"
            options={['Student name', 'Admission number']}
            value={order === 'name' ? 'Student name' : 'Admission number'}
            onChange={(e) => (setOrder(e.target.value === 'Student name' ? 'name' : 'admissionNo'), setReport(null))}
          />
        </div>
        {report ? (
          <p className={cn('rounded-lg p-2.5 text-sm', report.preview ? 'bg-primary/10' : 'bg-success/10')}>
            {report.preview ? 'Preview: ' : 'Done: '}
            {report.assigned} students {report.preview ? 'will get' : 'got'} a roll number, across {report.sections} sections.
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {report && !report.preview ? 'Close' : 'Cancel'}
          </Button>
          {report?.preview ? (
            <Button onClick={() => run(false)} disabled={rolls.isPending || !report.assigned}>
              Give {report.assigned} roll numbers
            </Button>
          ) : !report ? (
            <Button onClick={() => run(true)} disabled={rolls.isPending}>
              <Eye /> Preview
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- page ---------------------------------------------------------------------------------------

function StepCard({ n, title, done, children, action }: { n: number; title: string; done: boolean; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border p-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        {done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-muted-foreground" />}
        <span className="text-muted-foreground">Step {n}</span> {title}
      </div>
      <div className="flex-1 text-xs text-muted-foreground">{children}</div>
      <div>{action}</div>
    </div>
  )
}

export function SessionSettingsPage() {
  const { data, isLoading, isError, error, refetch } = useSessionOverview()
  const { activate } = useRolloverMutations()
  const { setSession, reload, hasPermission } = useAuth()
  const [dialog, setDialog] = useState<null | 'next' | 'promote' | 'rolls'>(null)
  const [editing, setEditing] = useState<SessionRow | null>(null)
  const [activating, setActivating] = useState<SessionRow | null>(null)

  const sessions = useMemo(() => data ?? [], [data])
  const from = sessions.find((s) => s.viewing)
  const later = useMemo(() => (from ? sessions.filter((s) => s.startDate > from.startDate).sort((a, b) => a.startDate.localeCompare(b.startDate)) : []), [sessions, from])
  const to = later[0]
  const fromStudents = from?.counts?.students ?? 0

  const doActivate = (s: SessionRow) =>
    activate.mutate(s.id, {
      onSuccess: async () => {
        toast.success(`${s.name} is now the active session for everyone`)
        setActivating(null)
        await reload()
        setSession(s.name)
      },
      onError: (e) => toast.error(errorMessage(e)),
    })

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Session Setting" description="Academic years of the school. Exactly one is active: it opens for everyone after sign-in. The header lets anyone look at another one.">
        {from ? (
          <Button onClick={() => setDialog('next')}>
            <CalendarPlus /> Prepare next session
          </Button>
        ) : null}
      </PageHeader>

      <GlassPanel className="overflow-x-auto p-0">
        {isLoading ? (
          <Skeleton className="m-4 h-24" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : (
          <Table framed={false} className="min-w-[52rem]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Session</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Timings</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">Fee structures</TableHead>
                <TableHead className="text-right">Exams</TableHead>
                <TableHead className="text-right">Syllabus chapters</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="no-print">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => (
                <TableRow key={s.id} className={cn('', s.viewing && 'bg-primary/5')}>
                  <TableCell className="font-medium whitespace-nowrap">
                    {s.name}
                    {s.viewing ? <span className="block text-xs font-normal text-muted-foreground">you are viewing</span> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(s.startDate)} – {formatDate(s.endDate)}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                    Summer {s.summerFrom}–{s.summerTo}
                    <br />
                    Winter {s.winterFrom}–{s.winterTo} · now {s.activeTiming}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.counts?.students ?? 0}
                    {s.studentLimit ? <span className="text-muted-foreground"> / {s.studentLimit}</span> : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.counts?.structures ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.counts?.exams ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.counts?.chapters ?? 0}</TableCell>
                  <TableCell>{s.active ? <StatusBadge tone="success">Active</StatusBadge> : <StatusBadge tone="neutral">Inactive</StatusBadge>}</TableCell>
                  <TableCell className="no-print">
                    <RowActions
                      actions={[
                        { label: 'Activate', icon: Power, primary: true, hidden: s.active, onClick: () => setActivating(s) },
                        { label: 'View', hidden: s.viewing, onClick: () => (setSession(s.name), toast.success(`Viewing ${s.name}`)) },
                        { label: 'Edit', icon: Pencil, onClick: () => setEditing(s) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>

      {from ? (
        <GlassPanel className="p-4">
          <h2 className="font-semibold">
            Year end: from {from.name} to {to?.name ?? 'the next session'}
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Do these from {from.name} (the session you are viewing) once the annual results are published. Each step shows a preview first and can be run again safely.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StepCard n={1} title="Prepare next session" done={!!to && (to.counts?.structures ?? 0) > 0} action={<Button size="sm" variant="outline" onClick={() => setDialog('next')}>{to ? 'Copy set-up' : 'Create'} <ArrowRight /></Button>}>
              {to ? `${to.name} exists with ${to.counts?.structures ?? 0} fee structures and ${to.counts?.chapters ?? 0} syllabus chapters.` : 'Create the new year and copy fee structures, syllabus, teachers and exam rules into it.'}
            </StepCard>
            <StepCard
              n={2}
              title="Promote students"
              done={!!to && (to.counts?.students ?? 0) >= fromStudents && fromStudents > 0}
              action={
                <Button size="sm" variant="outline" disabled={!to || !hasPermission('students.promote')} onClick={() => setDialog('promote')}>
                  <GraduationCap /> Promote
                </Button>
              }
            >
              {to ? `${to.counts?.students ?? 0} of ${fromStudents} students are placed in ${to.name}.` : 'Needs step 1.'} Pass goes up, fail stays, by the published final result.
            </StepCard>
            <StepCard
              n={3}
              title="Roll numbers"
              done={false}
              action={
                <Button size="sm" variant="outline" disabled={!to || !hasPermission('students.promote')} onClick={() => setDialog('rolls')}>
                  <ListOrdered /> Give roll numbers
                </Button>
              }
            >
              New-year roll numbers for every section, by name or admission number.
            </StepCard>
            <StepCard
              n={4}
              title="Make it active"
              done={!!to?.active}
              action={
                <Button size="sm" variant="outline" disabled={!to || to.active} onClick={() => to && setActivating(to)}>
                  <Power /> Activate {to?.name ?? ''}
                </Button>
              }
            >
              Everyone opens {to?.name ?? 'the new session'} after sign-in. {from.name} stays open in the header for late fees and certificates.
            </StepCard>
            <StepCard
              n={5}
              title="Old dues"
              done={false}
              action={
                <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/fee-management/old-dues" />}>
                  <Wallet /> Old dues list
                </Button>
              }
            >
              Who still owes fees of the last session. Collect them by switching the header to that session.
            </StepCard>
          </div>
        </GlassPanel>
      ) : null}

      {editing ? <EditDialog session={editing} onClose={() => setEditing(null)} /> : null}
      {dialog === 'next' && from ? <NextSessionDialog from={from} later={later} onClose={() => setDialog(null)} /> : null}
      {dialog === 'promote' && from && to ? <PromoteDialog from={from} to={to} onClose={() => setDialog(null)} /> : null}
      {dialog === 'rolls' && to ? <RollsDialog to={to} onClose={() => setDialog(null)} /> : null}
      <ConfirmDialog
        open={!!activating}
        onOpenChange={(o) => !o && setActivating(null)}
        title={`Make ${activating?.name} the active session?`}
        description={`Everyone will open ${activating?.name} after signing in, and new admissions, fees and attendance go there. The other sessions stay available from the header.`}
        confirmLabel="Activate"
        loading={activate.isPending}
        onConfirm={() => activating && doActivate(activating)}
      />
    </div>
  )
}
