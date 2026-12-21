'use client'

import { useState } from 'react'
import { AlertTriangle, Bus, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RowActions } from '@/components/shared/table-parts'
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
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { VEHICLE_TYPES, useTransportMutations, useVehicles, type PaperState, type Vehicle, type VehicleInput } from '@/lib/api/transport'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { ErrorState } from '@/components/shared/error-state'

const PAPER_TONE: Record<PaperState, Tone> = { Missing: 'neutral', Expired: 'danger', 'Due soon': 'warning', Valid: 'success' }
const EMPTY: VehicleInput = {
  regNo: '',
  type: 'Bus',
  capacity: 40,
  driverName: null,
  driverMobile: null,
  driverLicence: null,
  attendantName: null,
  attendantMobile: null,
  insuranceUntil: null,
  fitnessUntil: null,
  permitUntil: null,
  pollutionUntil: null,
  note: null,
  active: true,
}

/** Transportation › Transport Detail: the fleet, its crew, and papers that must stay valid. */
export function VehiclesPage() {
  const { hasPermission } = useAuth()
  const can = hasPermission('transport.fee')
  const q = useVehicles()
  const m = useTransportMutations()
  const [edit, setEdit] = useState<Vehicle | 'new' | null>(null)
  const [remove, setRemove] = useState<Vehicle | null>(null)
  const rows = q.data ?? []
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Vehicles" description="School buses and vans with driver, attendant and paper validity. Papers expiring within 30 days are flagged.">
        {can ? (
          <Button onClick={() => setEdit('new')}>
            <Plus data-icon="inline-start" /> Add vehicle
          </Button>
        ) : null}
      </PageHeader>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Vehicles" value={String(rows.filter((v) => v.active).length)} icon={Bus} tone="primary" loading={q.isLoading} />
        <StatCard label="Seats" value={String(rows.filter((v) => v.active).reduce((a, v) => a + v.capacity, 0))} icon={Bus} tone="info" loading={q.isLoading} />
        <StatCard label="Papers to renew" value={String(rows.filter((v) => v.alert).length)} icon={AlertTriangle} tone={rows.some((v) => v.alert === 'Expired') ? 'danger' : 'warning'} loading={q.isLoading} />
      </div>
      <GlassPanel className="overflow-x-auto p-0">
        {q.isLoading ? (
          <Skeleton className="m-4 h-32" />
        ) : q.isError ? (
          <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : !rows.length ? (
          <EmptyState icon={Bus} title="No vehicles yet" description="Add each bus or van with its seats, driver and paper dates." />
        ) : (
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Vehicle</TableHead>
                <TableHead>Driver / attendant</TableHead>
                <TableHead>Routes</TableHead>
                <TableHead className="text-right">Riders / seats</TableHead>
                <TableHead>Papers</TableHead>
                <TableHead className="no-print">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((v) => (
                <TableRow key={v.id} className={` ${v.active ? '' : 'opacity-60'}`}>
                  <TableCell>
                    <p className="font-medium">{v.regNo}</p>
                    <p className="text-xs text-muted-foreground">
                      {v.type}
                      {v.active ? '' : ' · not in use'}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs">
                    <p>
                      {v.driverName ?? '—'} {v.driverMobile ? `· ${v.driverMobile}` : ''}
                    </p>
                    <p className="text-muted-foreground">
                      {v.attendantName ?? 'No attendant'} {v.attendantMobile ? `· ${v.attendantMobile}` : ''}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs">{v.routes.join(', ') || '—'}</TableCell>
                  <TableCell className={`text-right tabular-nums ${v.riders > v.capacity ? 'font-medium text-destructive' : ''}`}>
                    {v.riders} / {v.capacity}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {v.papers.map((p) => (
                        <StatusBadge key={p.label} tone={PAPER_TONE[p.state]}>
                          {p.label}
                          {p.until ? ` ${formatDate(p.until)}` : ': not set'}
                        </StatusBadge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="no-print">
                    <RowActions
                      actions={[
                        { label: 'Edit', icon: Pencil, hidden: !can, onClick: () => setEdit(v) },
                        { label: 'Remove', icon: Trash2, danger: true, hidden: !can, onClick: () => setRemove(v) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {edit ? <VehicleDialog row={edit === 'new' ? null : edit} onClose={() => setEdit(null)} /> : null}
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(o) => !o && setRemove(null)}
        title={`Remove ${remove?.regNo ?? ''}?`}
        description="Only a vehicle that no route uses can be removed."
        confirmLabel="Remove"
        destructive
        loading={m.removeVehicle.isPending}
        onConfirm={() =>
          remove &&
          m.removeVehicle.mutate(remove.id, {
            onSuccess: () => {
              toast.success('Vehicle removed')
              setRemove(null)
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
    </div>
  )
}

function pickVehicleInput(row: Vehicle): VehicleInput {
  const out = { ...EMPTY }
  for (const k of Object.keys(EMPTY) as Array<keyof VehicleInput>) (out as Record<string, unknown>)[k] = row[k] ?? EMPTY[k]
  return out
}

function VehicleDialog({ row, onClose }: { row: Vehicle | null; onClose: () => void }) {
  const m = useTransportMutations()
  // Only the editable fields: the row also carries display-only ones (routes, riders, papers, alert) the server refuses.
  const [f, setF] = useState<VehicleInput>(() => (row ? pickVehicleInput(row) : EMPTY))
  const text = (k: keyof VehicleInput) => ({ value: (f[k] as string | null) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value || null }) })
  const save = () =>
    m.saveVehicle.mutate(
      { ...f, id: row?.id, capacity: Number(f.capacity) },
      {
        onSuccess: () => {
          toast.success('Vehicle saved')
          onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.regNo}` : 'Add vehicle'}</DialogTitle>
          <DialogDescription>Paper dates are the last day each one is valid.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="vh-reg">Registration no.</Label>
            <Input id="vh-reg" placeholder="UP32 AB 1234" value={f.regNo} onChange={(e) => setF({ ...f, regNo: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-type">Type</Label>
            <NativeSelect id="vh-type" options={VEHICLE_TYPES} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-cap">Seats</Label>
            <Input id="vh-cap" type="number" min={1} max={200} value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-dn">Driver</Label>
            <Input id="vh-dn" {...text('driverName')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-dm">Driver mobile</Label>
            <Input id="vh-dm" inputMode="numeric" maxLength={10} {...text('driverMobile')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-dl">Driving licence no.</Label>
            <Input id="vh-dl" {...text('driverLicence')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-an">Attendant</Label>
            <Input id="vh-an" {...text('attendantName')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-am">Attendant mobile</Label>
            <Input id="vh-am" inputMode="numeric" maxLength={10} {...text('attendantMobile')} />
          </div>
          <div />
          <div className="grid gap-1.5">
            <Label htmlFor="vh-ins">Insurance valid till</Label>
            <Input id="vh-ins" type="date" {...text('insuranceUntil')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-fit">Fitness valid till</Label>
            <Input id="vh-fit" type="date" {...text('fitnessUntil')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-per">Permit valid till</Label>
            <Input id="vh-per" type="date" {...text('permitUntil')} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vh-pol">Pollution valid till</Label>
            <Input id="vh-pol" type="date" {...text('pollutionUntil')} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="vh-note">Note</Label>
            <Input id="vh-note" {...text('note')} />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <Switch checked={f.active} onCheckedChange={(v) => setF({ ...f, active: v })} /> In use
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={f.regNo.trim().length < 4 || !(f.capacity > 0) || m.saveVehicle.isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
