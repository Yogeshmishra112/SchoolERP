'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, Download, MapPin, Pencil, Plus, RefreshCw, Route as RouteIcon, Trash2, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { sessionMonths } from '@/lib/api/fee-structures'
import { useRiders, useRoutes, useTransportMutations, useVehicles, type Route, type RouteInput } from '@/lib/api/transport'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'
import { ErrorState } from '@/components/shared/error-state'

const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7)
const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number) as [number, number]
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`
}

/**
 * Months a fee change can start from: this session's, then the next 12 (route fees are usually revised for the
 * next session, before it is set up).
 */
function useFeeMonths() {
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((x) => x.id === sessionId)
  const months = sessionMonths(session?.startDate, session?.endDate)
  const next: string[] = []
  let m = months.at(-1) ?? thisMonth()
  for (let i = 0; i < 12; i++) next.push((m = nextMonth(m)))
  const now = thisMonth()
  return {
    options: [
      ...months.map((x) => ({ value: x, label: monthLabel(x) })),
      ...next.map((x) => ({
        value: x,
        label: `${monthLabel(x)} · next session`,
      })),
    ],
    initial: months.includes(now) ? now : (months[0] ?? now),
  }
}

/** Transportation › Route Detail (and Fee Structure, which shows the stop fees only). */
export function RoutesPage({ feesOnly = false }: { feesOnly?: boolean }) {
  const { hasPermission } = useAuth()
  const can = hasPermission('transport.fee')
  const q = useRoutes()
  const riders = useRiders()
  const m = useTransportMutations()
  const [edit, setEdit] = useState<Route | 'new' | null>(null)
  const [remove, setRemove] = useState<Route | null>(null)
  const [apply, setApply] = useState<Route | null>(null)
  const [importing, setImporting] = useState(false)
  const routes = q.data ?? []
  const unlinked = (riders.data ?? []).filter((r) => !r.routeId && r.route).length
  const differs = (id: string) => (riders.data ?? []).filter((r) => r.routeId === id && r.feeDiffers).length

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={feesOnly ? 'Transport Fee Structure' : 'Routes & Stops'}
        description={
          feesOnly
            ? 'The monthly transport fee is set per stop. Students pay their stop’s fee from the month they start.'
            : 'Each route has a vehicle and its stops in order, with pickup and drop times and the monthly fee.'
        }
      >
        {can && !feesOnly ? (
          <Button onClick={() => setEdit('new')}>
            <Plus data-icon="inline-start" /> Add route
          </Button>
        ) : null}
      </PageHeader>

      {can && unlinked > 0 ? (
        <GlassPanel className="flex flex-wrap items-center justify-between gap-3 border-warning/40 p-4">
          <p className="text-sm">
            <b>{unlinked} students</b> use transport with a route and stop typed on their record but not linked to a route here. Build the routes from those names in one go; nobody’s fee changes.
          </p>
          <Button variant="outline" onClick={() => setImporting(true)}>
            <Download data-icon="inline-start" /> Build routes from student records
          </Button>
        </GlassPanel>
      ) : null}

      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : q.isError ? (
        <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : !routes.length ? (
        <GlassPanel>
          <EmptyState icon={RouteIcon} title="No routes yet" description="Add a route with its stops and monthly fees, then put students on their stop from Transport Student." />
        </GlassPanel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {routes.map((r) => (
            <GlassPanel key={r.id} className={`flex flex-col gap-3 p-4 ${r.active ? '' : 'opacity-60'}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {r.name} {r.active ? null : <StatusBadge tone="neutral">Off</StatusBadge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.vehicle
                      ? `${r.vehicle.regNo} · ${r.vehicle.type} · ${r.vehicle.capacity} seats${r.vehicle.driverName ? ` · ${r.vehicle.driverName}` : ''}${r.vehicle.driverMobile ? ` (${r.vehicle.driverMobile})` : ''}`
                      : 'No vehicle set'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <StatusBadge tone={r.overCapacity ? 'danger' : 'info'} icon={Users}>
                    {r.riders}
                    {r.vehicle ? ` / ${r.vehicle.capacity}` : ''} riders
                  </StatusBadge>
                  {can && feesOnly ? (
                    <Button size="sm" variant="outline" onClick={() => setEdit(r)}>
                      <Pencil data-icon="inline-start" /> Edit fees
                    </Button>
                  ) : null}
                  {can && !feesOnly ? (
                    <>
                      <Button size="icon" variant="ghost" onClick={() => setEdit(r)} aria-label={`Edit ${r.name}`}>
                        <Pencil />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => setRemove(r)} aria-label={`Remove ${r.name}`}>
                        <Trash2 />
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
              {!r.stops.length ? (
                <p className="text-sm text-muted-foreground">No stops yet.</p>
              ) : (
                <ol className="grid gap-1">
                  {r.stops.map((s, i) => (
                    <li key={s.id} className="grid grid-cols-[1.5rem_1fr_auto_auto] items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-muted/50">
                      <span className="flex size-5 items-center justify-center rounded-full bg-primary/15 text-[10px] font-medium text-primary">{i + 1}</span>
                      <span>
                        {s.name}
                        {!feesOnly && (s.pickup || s.drop) ? (
                          <span className="ml-1 text-xs text-muted-foreground">
                            {s.pickup ? `pick ${s.pickup}` : ''}
                            {s.pickup && s.drop ? ' · ' : ''}
                            {s.drop ? `drop ${s.drop}` : ''}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-xs text-muted-foreground">{s.riders} riders</span>
                      <span className="w-20 text-right font-medium tabular-nums">{formatINR(s.fee)}</span>
                    </li>
                  ))}
                </ol>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="ghost" nativeButton={false} render={<Link href={`/transportation/transport-student?route=${r.id}`} />}>
                  <Users data-icon="inline-start" /> Students on this route
                </Button>
                {can && differs(r.id) > 0 ? (
                  <Button size="sm" variant="outline" onClick={() => setApply(r)}>
                    <RefreshCw data-icon="inline-start" /> {differs(r.id)} pay an old fee: apply stop fees
                  </Button>
                ) : null}
              </div>
            </GlassPanel>
          ))}
        </div>
      )}

      {edit ? <RouteDialog row={edit === 'new' ? null : edit} feesOnly={feesOnly} onClose={() => setEdit(null)} /> : null}
      {apply ? <ApplyFeesDialog row={apply} count={differs(apply.id)} onClose={() => setApply(null)} /> : null}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title={`Remove ${remove?.name ?? ''}?`}
        description="Only a route nobody rides can be removed. Move or stop its students first."
        confirmLabel="Remove"
        destructive
        loading={m.removeRoute.isPending}
        onConfirm={() =>
          remove &&
          m.removeRoute.mutate(remove.id, {
            onSuccess: () => {
              toast.success('Route removed')
              setRemove(null)
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
      <ConfirmDialog
        open={importing}
        onOpenChange={setImporting}
        title="Build routes from student records?"
        description={`Creates a route for each route name typed on the ${unlinked} students' records, with their stops, and links the students. Each stop gets the fee most of its riders pay now. No student's fee changes. Check the routes afterwards and add vehicles and times.`}
        confirmLabel="Build routes"
        loading={m.importRoutes.isPending}
        onConfirm={() =>
          m.importRoutes.mutate(undefined, {
            onSuccess: (r) => {
              toast.success(`${r.routes} routes and ${r.stops} stops made; ${r.students} students linked`)
              setImporting(false)
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </div>
  )
}

type StopDraft = RouteInput['stops'][number] & { key: string }

/** Edits a route (or, on Fee Structure, only its stop fees). After a fee change it asks about current riders. */
function RouteDialog({ row, feesOnly = false, onClose }: { row: Route | null; feesOnly?: boolean; onClose: () => void }) {
  const vehicles = useVehicles()
  const m = useTransportMutations()
  // Set once the route is saved with changed fees on stops that have riders: the dialog then asks about them.
  const [changes, setChanges] = useState<FeeChange[] | null>(null)
  const [name, setName] = useState(row?.name ?? '')
  const [vehicleId, setVehicleId] = useState(row?.vehicleId ?? '')
  const [active, setActive] = useState(row?.active ?? true)
  const [stops, setStops] = useState<StopDraft[]>(
    row?.stops.map((s) => ({
      key: s.id,
      id: s.id,
      name: s.name,
      pickup: s.pickup,
      drop: s.drop,
      fee: s.fee,
    })) ?? [{ key: 'n0', name: '', pickup: null, drop: null, fee: 0 }],
  )
  const setStop = (i: number, patch: Partial<StopDraft>) => setStops(stops.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const move = (i: number, d: number) => {
    const next = [...stops]
    const [s] = next.splice(i, 1)
    next.splice(i + d, 0, s!)
    setStops(next)
  }
  const valid = name.trim().length >= 2 && stops.every((s) => s.name.trim().length >= 2)
  const save = () =>
    m.saveRoute.mutate(
      {
        id: row?.id,
        name,
        vehicleId: vehicleId || null,
        active,
        stops: stops.map((s) => ({
          id: s.id,
          name: s.name,
          pickup: s.pickup,
          drop: s.drop,
          fee: Number(s.fee) || 0,
        })),
      },
      {
        onSuccess: () => {
          const changed: FeeChange[] = row
            ? row.stops.flatMap((old) => {
                const now = stops.find((x) => x.id === old.id)
                const fee = Number(now?.fee) || 0
                return now && old.riders > 0 && fee !== old.fee
                  ? [
                      {
                        stop: now.name,
                        from: old.fee,
                        to: fee,
                        riders: old.riders,
                      },
                    ]
                  : []
              })
            : []
          toast.success(changed.length ? 'Fees saved' : 'Route saved')
          if (changed.length) setChanges(changed)
          else onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  if (row && changes) return <ApplyFeesDialog row={row} changes={changes} onClose={onClose} />
  const cols = feesOnly ? 'grid-cols-[1fr_8rem]' : 'grid-cols-[1fr_6rem_6rem_6rem_auto]'
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={feesOnly ? 'sm:max-w-md' : 'sm:max-w-2xl'}>
        <DialogHeader>
          <DialogTitle>{feesOnly ? `Fees on ${row?.name}` : row ? `Edit ${row.name}` : 'Add route'}</DialogTitle>
          <DialogDescription>
            {feesOnly
              ? 'The monthly fee at each stop. New students pay it straight away; for students already on the route you choose next.'
              : 'Stops in the order the vehicle reaches them. If you change a fee, you choose next whether students already on the route pay it.'}
          </DialogDescription>
        </DialogHeader>
        {feesOnly ? null : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="rt-name">Route name</Label>
              <Input id="rt-name" placeholder="North Loop" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rt-veh">Vehicle</Label>
              <NativeSelect
                id="rt-veh"
                placeholder="None yet"
                options={(vehicles.data ?? [])
                  .filter((v) => v.active || v.id === vehicleId)
                  .map((v) => ({
                    value: v.id,
                    label: `${v.regNo} (${v.capacity})`,
                  }))}
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
              />
            </div>
          </div>
        )}
        <div className="grid max-h-[45vh] gap-2 overflow-y-auto pr-1">
          <div className={`grid ${cols} gap-2 text-xs text-muted-foreground`}>
            <span>Stop</span>
            {feesOnly ? null : (
              <>
                <span>Pickup</span>
                <span>Drop</span>
              </>
            )}
            <span>Fee / month</span>
            {feesOnly ? null : <span />}
          </div>
          {stops.map((s, i) => (
            <div key={s.key} className={`grid ${cols} items-center gap-2`}>
              {feesOnly ? (
                <span className="truncate text-sm">
                  {s.name}
                  <span className="ml-1.5 text-xs text-muted-foreground">{row?.stops.find((x) => x.id === s.id)?.riders ?? 0} riders</span>
                </span>
              ) : (
                <>
                  <Input aria-label={`Stop ${i + 1} name`} value={s.name} maxLength={80} onChange={(e) => setStop(i, { name: e.target.value })} />
                  <Input aria-label={`Stop ${i + 1} pickup`} type="time" value={s.pickup ?? ''} onChange={(e) => setStop(i, { pickup: e.target.value || null })} />
                  <Input aria-label={`Stop ${i + 1} drop`} type="time" value={s.drop ?? ''} onChange={(e) => setStop(i, { drop: e.target.value || null })} />
                </>
              )}
              <Input aria-label={`${s.name || `Stop ${i + 1}`} fee`} type="number" min={0} value={s.fee} onChange={(e) => setStop(i, { fee: Number(e.target.value) })} />
              {feesOnly ? null : (
                <div className="flex">
                  <Button size="icon" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                    <ArrowUp />
                  </Button>
                  <Button size="icon" variant="ghost" disabled={i === stops.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                    <ArrowDown />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => setStops(stops.filter((_, j) => j !== i))} aria-label="Remove stop">
                    <X />
                  </Button>
                </div>
              )}
            </div>
          ))}
          {feesOnly ? null : (
            <Button
              size="sm"
              variant="outline"
              className="w-fit"
              onClick={() =>
                setStops([
                  ...stops,
                  {
                    key: `n${Date.now()}`,
                    name: '',
                    pickup: null,
                    drop: null,
                    fee: stops.at(-1)?.fee ?? 0,
                  },
                ])
              }
            >
              <MapPin data-icon="inline-start" /> Add stop
            </Button>
          )}
        </div>
        {feesOnly ? null : (
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={active} onCheckedChange={setActive} /> Route in use
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!valid || m.saveRoute.isPending}>
            {feesOnly ? 'Save fees' : 'Save route'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type FeeChange = { stop: string; from: number; to: number; riders: number }

/**
 * Asks whether students already on the route pay the new stop fees, and from which month (a later month keeps the
 * old fee until then, e.g. next session's fees set in March). Shown after a fee change, and from the route's
 * "pay an old fee" button for anyone left on an old fee.
 */
function ApplyFeesDialog({ row, changes, count, onClose }: { row: Route; changes?: FeeChange[]; count?: number; onClose: () => void }) {
  const months = useFeeMonths()
  const [from, setFrom] = useState(months.initial)
  const m = useTransportMutations()
  const affected = changes ? changes.reduce((n, c) => n + c.riders, 0) : (count ?? 0)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{changes ? `Update fees for students already on ${row.name}?` : `Apply stop fees on ${row.name}`}</DialogTitle>
          <DialogDescription>
            {changes
              ? `New students pay the new fees. ${affected} students already on these stops still pay the old fee unless you update them.`
              : `${affected} students pay a fee different from their stop’s fee.`}{' '}
            Months before the one you pick keep the fee they had.
          </DialogDescription>
        </DialogHeader>
        {changes ? (
          <ul className="grid gap-1 rounded-lg border p-2 text-sm">
            {changes.map((c) => (
              <li key={c.stop} className="flex items-center justify-between gap-2">
                <span className="truncate">
                  {c.stop} <span className="text-xs text-muted-foreground">· {c.riders} students</span>
                </span>
                <span className="tabular-nums">
                  <span className="text-muted-foreground line-through">{formatINR(c.from)}</span> → <span className="font-medium">{formatINR(c.to)}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="af-from">New fee from</Label>
          <NativeSelect id="af-from" options={months.options} value={from} onChange={(e) => setFrom(e.target.value)} />
          <p className="text-xs text-muted-foreground">For next year’s fees, pick the first month of the next session: until then they pay the current fee.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {changes ? 'No, only new students' : 'Cancel'}
          </Button>
          <Button
            disabled={m.applyFees.isPending}
            onClick={() =>
              m.applyFees.mutate(
                { id: row.id, from },
                {
                  onSuccess: (r) => {
                    toast.success(`${r.updated} students pay the new fee from ${monthLabel(from)}`)
                    onClose()
                  },
                  onError: (e) => toast.error(errorMessage(e)),
                },
              )
            }
          >
            Update {affected} students
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
