'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Download, MapPin, Square, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { StudentSearch } from '@/components/shared/student-search'
import { downloadCsv } from '@/lib/api/accounts'
import { errorMessage } from '@/lib/api/client'
import { sessionMonths } from '@/lib/api/fee-structures'
import { useRiders, useRoutes, useTransportMutations } from '@/lib/api/transport'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'
import { ErrorState } from '@/components/shared/error-state'

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7)

function useMonths() {
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)
  const months = sessionMonths(session?.startDate, session?.endDate)
  const now = thisMonth()
  return { months, initial: months.includes(now) ? now : (months[0] ?? now) }
}

/** Transportation › Transport Student: who rides which route and stop, route-wise lists, moving and stopping. */
export function RidersPage() {
  const { hasPermission } = useAuth()
  const can = hasPermission('transport.fee')
  const params = useSearchParams()
  const router = useRouter()
  const routeId = params.get('route') ?? ''
  const routes = useRoutes()
  const q = useRiders(routeId || undefined)
  const [stopId, setStopId] = useState('')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [assign, setAssign] = useState<'add' | 'move' | null>(null)
  const [stop, setStop] = useState(false)
  const route = routes.data?.find((r) => r.id === routeId)
  const term = search.trim().toLowerCase()
  const rows = (q.data ?? []).filter((r) => (!stopId || r.stopId === stopId) && (!term || `${r.name} ${r.admissionNo} ${r.classLabel} ${r.stop ?? ''}`.toLowerCase().includes(term)))
  const chosen = rows.filter((r) => picked.has(r.studentId))
  const toggle = (id: string) => {
    const next = new Set(picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
  }
  const setRoute = (id: string) => {
    setStopId('')
    setPicked(new Set())
    router.replace(id ? `/transportation/transport-student?route=${id}` : '/transportation/transport-student')
  }
  const csv = () =>
    downloadCsv(
      `transport-${route?.name ?? 'all'}.csv`,
      ['Student', 'Admission No', 'Class', 'Father', 'Mobile', 'Route', 'Stop', 'Pickup', 'Drop', 'Monthly fee'],
      rows.map((r) => [r.name, r.admissionNo, r.classLabel, r.fatherName, r.mobile, r.route, r.stop, r.pickup, r.drop, r.fee]),
    )
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Transport Students" description="Students who use school transport, by route and stop. Putting a student on a stop sets their monthly transport fee.">
        <Button variant="outline" onClick={csv} disabled={!rows.length}>
          <Download data-icon="inline-start" /> Excel
        </Button>
        {can ? (
          <Button onClick={() => setAssign('add')} disabled={!routes.data?.length}>
            <UserPlus data-icon="inline-start" /> Add students
          </Button>
        ) : null}
      </PageHeader>
      <GlassPanel className="flex flex-wrap items-end gap-3 p-4">
        <div className="grid gap-1">
          <Label htmlFor="rd-route" className="text-xs text-muted-foreground">
            Route
          </Label>
          <NativeSelect id="rd-route" className="w-52" placeholder="All routes" options={(routes.data ?? []).map((r) => ({ value: r.id, label: r.name }))} value={routeId} onChange={(e) => setRoute(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rd-stop" className="text-xs text-muted-foreground">
            Stop
          </Label>
          <NativeSelect id="rd-stop" className="w-52" placeholder="All stops" disabled={!route} options={(route?.stops ?? []).map((s) => ({ value: s.id, label: s.name }))} value={stopId} onChange={(e) => setStopId(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="rd-q" className="text-xs text-muted-foreground">
            Search
          </Label>
          <Input id="rd-q" className="w-56" placeholder="Name, admission no, class" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {can && chosen.length ? (
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={() => setAssign('move')}>
              <MapPin data-icon="inline-start" /> Move {chosen.length} to a stop
            </Button>
            <Button variant="outline" onClick={() => setStop(true)}>
              <Square data-icon="inline-start" /> Stop transport
            </Button>
          </div>
        ) : null}
      </GlassPanel>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Riders" value={String(rows.length)} icon={Users} tone="primary" loading={q.isLoading} />
        <StatCard label="Monthly transport fee" value={formatINR(rows.reduce((a, r) => a + r.fee, 0))} icon={MapPin} tone="success" loading={q.isLoading} />
        <StatCard label="Not linked to a route" value={String(rows.filter((r) => !r.routeId).length)} icon={MapPin} tone="warning" loading={q.isLoading} />
      </div>
      <GlassPanel className="overflow-x-auto p-0">
        {q.isLoading ? (
          <Skeleton className="m-4 h-40" />
        ) : q.isError ? (
          <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : !rows.length ? (
          <EmptyState icon={Users} title="No riders here" description={can ? 'Use Add students to put students on a route and stop.' : undefined} />
        ) : (
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {can ? (
                  <TableHead className="w-10">
                    <Checkbox checked={chosen.length === rows.length} onCheckedChange={(v) => setPicked(v ? new Set(rows.map((r) => r.studentId)) : new Set())} aria-label="Select all" />
                  </TableHead>
                ) : null}
                <TableHead>Student</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Route / stop</TableHead>
                <TableHead>Pickup · drop</TableHead>
                <TableHead className="text-right">Fee / month</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.studentId}>
                  {can ? (
                    <TableCell>
                      <Checkbox checked={picked.has(r.studentId)} onCheckedChange={() => toggle(r.studentId)} aria-label={`Select ${r.name}`} />
                    </TableCell>
                  ) : null}
                  <TableCell>
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.admissionNo} · {r.fatherName ?? '—'} · {r.mobile ?? '—'}
                    </p>
                  </TableCell>
                  <TableCell>{r.classLabel}</TableCell>
                  <TableCell>
                    {r.route ?? '—'} <span className="text-muted-foreground">/ {r.stop ?? '—'}</span>
                    {!r.routeId ? (
                      <StatusBadge tone="warning" className="ml-1">
                        Not linked
                      </StatusBadge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-xs">{r.pickup || r.drop ? `${r.pickup ?? '—'} · ${r.drop ?? '—'}` : '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatINR(r.fee)}
                    {r.upcoming ? (
                      <p className="text-xs text-muted-foreground">
                        {formatINR(r.upcoming.fee)} from {new Date(`${r.upcoming.from}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })}
                      </p>
                    ) : null}
                    {r.feeDiffers ? <p className="text-xs text-warning">stop fee {formatINR(r.stopFee ?? 0)}</p> : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {assign ? (
        <AssignDialog
          preset={assign === 'move' ? chosen.map((r) => ({ id: r.studentId, label: `${r.name} · ${r.classLabel}` })) : []}
          routeId={routeId}
          onClose={(done) => {
            setAssign(null)
            if (done) setPicked(new Set())
          }}
        />
      ) : null}
      {stop ? (
        <StopDialog
          students={chosen.map((r) => r.studentId)}
          onClose={(done) => {
            setStop(false)
            if (done) setPicked(new Set())
          }}
        />
      ) : null}
    </div>
  )
}

function AssignDialog({ preset, routeId: initialRoute, onClose }: { preset: Array<{ id: string; label: string }>; routeId: string; onClose: (done: boolean) => void }) {
  const routes = useRoutes()
  const m = useTransportMutations()
  const { months, initial } = useMonths()
  const [students, setStudents] = useState(preset)
  const [routeId, setRouteId] = useState(initialRoute)
  const [stopId, setStopId] = useState('')
  const [from, setFrom] = useState(initial)
  const route = routes.data?.find((r) => r.id === routeId)
  const stop = route?.stops.find((s) => s.id === stopId)
  const save = () =>
    m.assign.mutate(
      { studentIds: students.map((s) => s.id), routeId, stopId, from },
      {
        onSuccess: (r) => {
          toast.success(`${r.assigned} students on ${stop?.name ?? 'the stop'}`)
          onClose(true)
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{preset.length ? 'Move to a stop' : 'Put students on a stop'}</DialogTitle>
          <DialogDescription>They pay the stop’s monthly fee from the month you pick. A move to a stop with the same fee keeps the months already charged.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {!preset.length ? (
            <StudentSearch onPick={(s) => !students.some((x) => x.id === s.id) && setStudents([...students, { id: s.id, label: `${s.name} · ${s.classLabel}` }])} />
          ) : null}
          {students.length ? (
            <div className="flex flex-wrap gap-1.5">
              {students.map((s) => (
                <button key={s.id} type="button" className="rounded-md border px-2 py-0.5 text-xs hover:bg-muted" onClick={() => setStudents(students.filter((x) => x.id !== s.id))} title="Remove">
                  {s.label} ×
                </button>
              ))}
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="as-route">Route</Label>
              <NativeSelect
                id="as-route"
                placeholder="Pick a route"
                options={(routes.data ?? []).filter((r) => r.active).map((r) => ({ value: r.id, label: r.name }))}
                value={routeId}
                onChange={(e) => {
                  setRouteId(e.target.value)
                  setStopId('')
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="as-stop">Stop</Label>
              <NativeSelect id="as-stop" placeholder="Pick a stop" disabled={!route} options={(route?.stops ?? []).map((s) => ({ value: s.id, label: `${s.name} · ${formatINR(s.fee)}` }))} value={stopId} onChange={(e) => setStopId(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="as-from">From month</Label>
              <NativeSelect id="as-from" options={months.map((x) => ({ value: x, label: monthLabel(x) }))} value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
          </div>
          {route?.vehicle && route.riders + students.length > route.vehicle.capacity ? (
            <p className="text-xs text-warning">
              {route.vehicle.regNo} has {route.vehicle.capacity} seats and {route.riders} riders already.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!students.length || !stopId || m.assign.isPending}>
            Save{stop ? ` · ${formatINR(stop.fee)}/month` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StopDialog({ students, onClose }: { students: string[]; onClose: (done: boolean) => void }) {
  const m = useTransportMutations()
  const { months, initial } = useMonths()
  const [until, setUntil] = useState(initial)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Stop transport for {students.length} students</DialogTitle>
          <DialogDescription>Transport fee is charged up to the last month you pick and not after it.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="st-until">Last month charged</Label>
          <NativeSelect id="st-until" options={months.map((x) => ({ value: x, label: monthLabel(x) }))} value={until} onChange={(e) => setUntil(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={m.unassign.isPending}
            onClick={() =>
              m.unassign.mutate(
                { studentIds: students, until },
                {
                  onSuccess: (r) => {
                    toast.success(`Transport stopped for ${r.stopped} after ${monthLabel(until)}`)
                    onClose(true)
                  },
                  onError: (e) => toast.error(errorMessage(e)),
                },
              )
            }
          >
            Stop transport
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
