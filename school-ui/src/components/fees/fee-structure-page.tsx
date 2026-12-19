'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Copy, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { MoneyCell, RowActions } from '@/components/shared/table-parts'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { useClassOverview, type ClassOverview } from '@/lib/api/classes'
import {
  defaultMonths,
  sessionMonths,
  toInput,
  useFeeStructureMutations,
  useFeeStructures,
  useFeeTypes,
  type FeeFrequency,
  type FeeStructure,
  type FeeStructureInput,
  type FeeType,
  type FineRule,
} from '@/lib/api/fee-structures'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR, formatNumber } from '@/lib/format'
import { RELAXATION_CATEGORIES } from '@/lib/mock/data'
import { cn } from '@/lib/utils'

const round2 = (n: number) => Math.round(n * 100) / 100
const shortMonth = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
const longMonth = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const FREQUENCIES: FeeFrequency[] = ['Monthly', 'Quarterly', 'Yearly', 'One Time']
const NO_FINE: FineRule = { dueDay: 10, type: 'None', amount: 0, maxAmount: 0 }

/** Fee Management › Fee Structure: pick a class, see its fees month by month, add or change them. */
export function FeeStructurePage() {
  const { hasPermission, sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)
  const months = useMemo(() => sessionMonths(session?.startDate, session?.endDate), [session?.startDate, session?.endDate])
  const canEdit = hasPermission('fees.structure')
  return (
    <div className="flex flex-col gap-4">
      <title>Fee Structure · School AI</title>
      <PageHeader title="Fee Structure" description={`Session ${session?.name ?? ''}: pick a class, then add each fee and the months it is charged in. Students' dues follow at once.`} />
      <Tabs defaultValue="plan">
        <TabsList variant="line">
          <TabsTrigger value="plan">Class-wise plan</TabsTrigger>
          <TabsTrigger value="types">Fee types</TabsTrigger>
        </TabsList>
        <TabsContent value="plan" className="mt-4">
          <ClassPlans months={months} canEdit={canEdit} />
        </TabsContent>
        <TabsContent value="types" className="mt-4">
          <FeeTypes canEdit={canEdit} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---------------------------------------------------------------- class-wise plan

function ClassPlans({ months, canEdit }: { months: string[]; canEdit: boolean }) {
  const router = useRouter()
  const params = useSearchParams()
  const classes = useClassOverview()
  const structures = useFeeStructures()
  const types = useFeeTypes()
  if (classes.isLoading || structures.isLoading || types.isLoading) return <Skeleton className="h-[60vh] w-full rounded-2xl" />
  const err = classes.error ?? structures.error ?? types.error
  if (err || !classes.data || !structures.data || !types.data) {
    return <ErrorState description={errorMessage(err)} onRetry={() => void Promise.all([classes.refetch(), structures.refetch(), types.refetch()])} />
  }
  const list = classes.data.items
  if (!list.length) return <EmptyState title="No classes yet" description="Add classes in School Management › Classes first." />
  const selected = list.find((c) => c.id === params.get('class')) ?? list[0]!
  const all = structures.data
  const yearly = (c: ClassOverview) => round2(all.filter((s) => s.active && !s.optional && s.classIds.includes(c.id)).reduce((a, s) => a + s.finalAmount * s.months.length, 0))

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <GlassPanel className="h-fit p-2">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Classes</p>
        <ul className="flex flex-col gap-0.5">
          {list.map((c) => {
            const count = all.filter((s) => s.classIds.includes(c.id)).length
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => router.replace(`/fee-management/fee-structure?class=${c.id}`, { scroll: false })}
                  className={cn('flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm', c.id === selected.id ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60')}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {count ? `${count} fee${count > 1 ? 's' : ''} · ${formatINR(yearly(c))}/yr` : 'No fees yet'}
                    </span>
                  </span>
                  {!count ? <span className="size-2 shrink-0 rounded-full bg-warning" aria-label="No fees" /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      </GlassPanel>
      <ClassPlan key={selected.id} cls={selected} classes={list} structures={all} types={types.data.items} months={months} canEdit={canEdit} yearly={yearly(selected)} />
    </div>
  )
}

function ClassPlan({
  cls,
  classes,
  structures,
  types,
  months,
  canEdit,
  yearly,
}: {
  cls: ClassOverview
  classes: ClassOverview[]
  structures: FeeStructure[]
  types: FeeType[]
  months: string[]
  canEdit: boolean
  yearly: number
}) {
  const mut = useFeeStructureMutations()
  const mine = structures.filter((s) => s.classIds.includes(cls.id)).sort((a, b) => Number(b.months.length > 1) - Number(a.months.length > 1) || a.name.localeCompare(b.name))
  const [editing, setEditing] = useState<FeeStructure | 'new' | null>(null)
  const [removing, setRemoving] = useState<FeeStructure | null>(null)
  const [copying, setCopying] = useState(false)
  const typeName = (id: string) => types.find((t) => t.id === id)?.name ?? ''
  const charged = mine.filter((s) => s.active && !s.optional)
  const blocked = (s: FeeStructure) => s.collectedClassIds.includes(cls.id) || (s.classIds.length === 1 && s.collectedMonths.length > 0)
  const monthTotal = (m: string) => round2(charged.filter((s) => s.months.includes(m)).reduce((a, s) => a + s.finalAmount, 0))

  async function remove(s: FeeStructure) {
    try {
      if (s.classIds.length > 1) {
        await mut.update.mutateAsync({ id: s.id, body: { ...toInput(s), classIds: s.classIds.filter((c) => c !== cls.id) } })
        toast.success(`${s.name} removed from ${cls.label}. Other classes keep it.`)
      } else {
        await mut.remove.mutateAsync(s.id)
        toast.success(`${s.name} deleted.`)
      }
      setRemoving(null)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <GlassPanel strong className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-lg font-semibold">{cls.label}</h2>
          <p className="text-sm text-muted-foreground">
            {cls.students} student{cls.students === 1 ? '' : 's'} · Yearly fee (General): <span className="font-semibold text-foreground">{formatINR(yearly)}</span>
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setCopying(true)}>
              <Copy data-icon="inline-start" /> Same fees as…
            </Button>
            <Button onClick={() => setEditing('new')} disabled={!types.some((t) => t.active)}>
              <Plus data-icon="inline-start" /> Add fee
            </Button>
          </div>
        ) : null}
      </GlassPanel>

      {!mine.length ? (
        <GlassPanel>
          <EmptyState
            title="No fees for this class yet"
            description={canEdit ? 'Add each fee (tuition, exam, annual…) with its amount and months, or copy the plan of a class that pays the same.' : 'Ask someone with the Fee Structure permission to set it up.'}
          />
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-2">
          <Table className="min-w-[44rem]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Fee (₹)</TableHead>
                {months.map((m) => (
                  <TableHead key={m} className="text-right">
                    {shortMonth(m)}
                  </TableHead>
                ))}
                <TableHead className="text-right">Year</TableHead>
                {canEdit ? <TableHead className="no-print">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {mine.map((s) => (
                <TableRow key={s.id} className={cn((!s.active || s.optional) && 'text-muted-foreground')}>
                  <TableCell className="max-w-48">
                    <p className="font-medium text-foreground">{s.name}</p>
                    <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      {typeName(s.feeTypeId)}
                      {s.fine.type !== 'None' ? ` · fine after ${s.fine.dueDay}th` : ''}
                      {s.classIds.length > 1 ? ` · shared by ${s.classIds.length} classes` : ''}
                      {s.optional ? <StatusBadge tone="info">Optional</StatusBadge> : null}
                      {!s.active ? <StatusBadge tone="neutral">Inactive</StatusBadge> : null}
                    </p>
                  </TableCell>
                  {months.map((m) => (
                    <TableCell key={m} className="text-right tabular-nums">
                      {s.months.includes(m) ? (
                        <span title={s.collectedMonths.includes(m) ? 'Fees already collected for this month' : undefined}>{formatNumber(s.finalAmount)}</span>
                      ) : (
                        <span className="text-muted-foreground/40">·</span>
                      )}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-medium">
                    <MoneyCell value={round2(s.finalAmount * s.months.length)} />
                  </TableCell>
                  {canEdit ? (
                    <TableCell className="no-print">
                      <RowActions actions={[{ label: 'Edit', icon: Pencil, onClick: () => setEditing(s) }, { label: 'Remove', icon: Trash2, danger: true, onClick: () => setRemoving(s) }]} />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="font-semibold">
                <TableCell>Due each month</TableCell>
                {months.map((m) => (
                  <TableCell key={m} className="text-right tabular-nums">
                    {monthTotal(m) ? formatNumber(monthTotal(m)) : '—'}
                  </TableCell>
                ))}
                <TableCell className="text-right tabular-nums">{formatINR(yearly)}</TableCell>
                {canEdit ? <TableCell /> : null}
              </TableRow>
            </TableFooter>
          </Table>
          <p className="text-xs text-muted-foreground">
            Amounts are for the General category. Optional and inactive fees are not in the totals. Students in other categories pay the category amount set on each fee.
          </p>
        </div>
      )}

      {editing ? (
        <FeeDialog
          key={editing === 'new' ? 'new' : editing.id}
          existing={editing === 'new' ? null : editing}
          cls={cls}
          classes={classes}
          types={types}
          months={months}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {copying ? <CopyDialog cls={cls} classes={classes} structures={structures} onClose={() => setCopying(false)} /> : null}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing && removing.classIds.length > 1 ? `Remove ${removing.name} from ${cls.label}?` : `Delete ${removing?.name ?? ''}?`}
        description={
          !removing
            ? ''
            : blocked(removing)
              ? 'Fees were already collected for it, so it cannot be removed. Edit it and switch it to inactive instead: it stops being charged and the receipts stay.'
              : removing.classIds.length > 1
                ? `${cls.label} stops paying it. The other ${removing.classIds.length - 1} class(es) keep it, unchanged.`
                : 'It stops being charged to every student of this class. This cannot be undone.'
        }
        confirmLabel={removing && blocked(removing) ? 'OK' : removing && removing.classIds.length > 1 ? 'Remove' : 'Delete'}
        destructive={!removing || !blocked(removing)}
        loading={mut.update.isPending || mut.remove.isPending}
        onConfirm={() => removing && (blocked(removing) ? setRemoving(null) : void remove(removing))}
      />
    </div>
  )
}

// ---------------------------------------------------------------- add / edit a fee

function FeeDialog({
  existing,
  cls,
  classes,
  types,
  months,
  onClose,
}: {
  existing: FeeStructure | null
  cls: ClassOverview
  classes: ClassOverview[]
  types: FeeType[]
  months: string[]
  onClose: () => void
}) {
  const mut = useFeeStructureMutations()
  const active = types.filter((t) => t.active || t.id === existing?.feeTypeId)
  const first = active[0]
  const [v, setV] = useState<FeeStructureInput>(() =>
    existing
      ? toInput(existing)
      : {
          name: first?.name ?? '',
          feeTypeId: first?.id ?? '',
          classIds: [cls.id],
          optional: false,
          generalAmount: 0,
          taxPercent: 0,
          relaxations: [],
          months: first ? defaultMonths(first.frequency, months) : [],
          fine: NO_FINE,
          active: true,
        },
  )
  const [amountText, setAmountText] = useState(existing ? String(existing.generalAmount) : '')
  const set = (patch: Partial<FeeStructureInput>) => setV((x) => ({ ...x, ...patch }))
  const locked = new Set(existing?.collectedMonths ?? [])
  const lockedClasses = new Set(existing?.collectedClassIds ?? [])
  const finalAmount = round2(v.generalAmount + (v.generalAmount * v.taxPercent) / 100)
  const discountOf = (cat: string) => v.relaxations.find((r) => r.category === cat)?.discount ?? 0
  const setDiscount = (cat: string, pct: number) =>
    set({ relaxations: [...v.relaxations.filter((r) => r.category !== cat), ...(pct > 0 ? [{ category: cat, general: finalAmount, discount: pct, final: 0 }] : [])] })

  const problem = !v.feeTypeId
    ? 'Pick a fee type'
    : !v.name.trim()
      ? 'Give the fee a name'
      : !(v.generalAmount > 0)
        ? 'Enter the amount'
        : !v.months.length
          ? 'Pick at least one month'
          : !v.classIds.length
            ? 'Pick at least one class'
            : v.fine.type !== 'None' && !(v.fine.amount > 0)
              ? 'Enter the fine amount'
              : null

  function pickType(id: string) {
    const t = types.find((x) => x.id === id)
    if (!t) return
    const keepName = existing || (v.name && v.name !== types.find((x) => x.id === v.feeTypeId)?.name)
    set({ feeTypeId: id, name: keepName ? v.name : t.name, months: existing ? v.months : defaultMonths(t.frequency, months) })
  }

  function toggleMonth(m: string) {
    if (locked.has(m)) return
    set({ months: v.months.includes(m) ? v.months.filter((x) => x !== m) : [...v.months, m].sort() })
  }

  async function save() {
    // Category rows carry the final amount each category pays, worked out from the % off.
    const relaxations = v.relaxations
      .filter((r) => r.discount > 0)
      .map((r) => ({ category: r.category, general: finalAmount, discount: r.discount, final: round2(finalAmount * (1 - r.discount / 100)) }))
    const body = { ...v, name: v.name.trim(), relaxations }
    try {
      if (existing) await mut.update.mutateAsync({ id: existing.id, body })
      else await mut.create.mutateAsync(body)
      toast.success(`${body.name} saved for ${body.classIds.length > 1 ? `${body.classIds.length} classes` : cls.label}. Dues are updated.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const presets: Array<{ label: string; months: string[] }> = [
    { label: 'Every month', months },
    { label: 'Quarterly', months: months.filter((_, i) => i % 3 === 0) },
    { label: 'Twice a year', months: months.filter((_, i) => i % 6 === 0) },
    { label: `Once (${months[0] ? shortMonth(months[0]) : ''})`, months: months.slice(0, 1) },
  ]

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : `Add a fee to ${cls.label}`}</DialogTitle>
          <DialogDescription>Set how much, and which months it is charged in. Every student of the class gets it on their dues at once.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fee-type">Fee type</Label>
            <select
              id="fee-type"
              value={v.feeTypeId}
              onChange={(e) => pickType(e.target.value)}
              disabled={!!existing?.collectedMonths.length}
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30 [&>option]:bg-popover"
            >
              {active.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.frequency})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fee-name">Name on receipts</Label>
            <Input id="fee-name" maxLength={120} value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Tuition Fee — Class 1" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fee-amount">Amount each time (₹)</Label>
            <Input
              id="fee-amount"
              type="number"
              min={0}
              step="1"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => {
                setAmountText(e.target.value)
                set({ generalAmount: round2(Number(e.target.value) || 0) })
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fee-tax">Tax % (if any)</Label>
            <Input id="fee-tax" type="number" min={0} max={100} step="0.01" value={v.taxPercent || ''} placeholder="0" onChange={(e) => set({ taxPercent: Number(e.target.value) || 0 })} />
          </div>
        </div>

        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>Charged in</Label>
            <div className="flex flex-wrap gap-1">
              {presets.map((p) => (
                <Button
                  key={p.label}
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => set({ months: [...new Set([...p.months, ...v.months.filter((m) => locked.has(m))])].sort() })}
                >
                  {p.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {months.map((m) => {
              const on = v.months.includes(m)
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleMonth(m)}
                  title={locked.has(m) ? 'Fees already collected for this month' : longMonth(m)}
                  className={cn(
                    'flex items-center justify-center gap-0.5 rounded-md border py-1.5 text-xs',
                    on ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-border/70 text-muted-foreground hover:bg-muted/40',
                    locked.has(m) && 'cursor-not-allowed',
                  )}
                >
                  {locked.has(m) ? <Lock className="size-3" /> : null}
                  {shortMonth(m)}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {v.months.length} month{v.months.length === 1 ? '' : 's'} × {formatINR(finalAmount)} = <span className="font-semibold text-foreground">{formatINR(round2(finalAmount * v.months.length))}</span> a year
            {locked.size ? ' · locked months already have fees collected' : ''}
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <Label>Late fine</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <NativeSelect options={['None', 'Fixed', 'Per Day']} value={v.fine.type} onChange={(e) => set({ fine: { ...v.fine, type: e.target.value as FineRule['type'] } })} aria-label="Fine type" />
            {v.fine.type !== 'None' ? (
              <>
                <Input type="number" min={1} max={28} value={v.fine.dueDay} onChange={(e) => set({ fine: { ...v.fine, dueDay: Math.min(28, Math.max(1, Number(e.target.value) || 1)) } })} aria-label="Pay by day of month" title="Pay by this day of the month" />
                <Input type="number" min={0} value={v.fine.amount || ''} placeholder={v.fine.type === 'Per Day' ? '₹ a day' : '₹'} onChange={(e) => set({ fine: { ...v.fine, amount: Number(e.target.value) || 0 } })} aria-label="Fine amount" />
                {v.fine.type === 'Per Day' ? (
                  <Input type="number" min={0} value={v.fine.maxAmount || ''} placeholder="Max ₹" onChange={(e) => set({ fine: { ...v.fine, maxAmount: Number(e.target.value) || 0 } })} aria-label="Maximum fine" />
                ) : null}
              </>
            ) : null}
          </div>
          {v.fine.type !== 'None' ? (
            <p className="text-xs text-muted-foreground">
              Unpaid after the {v.fine.dueDay}th of the month: {v.fine.type === 'Fixed' ? `${formatINR(v.fine.amount)} once` : `${formatINR(v.fine.amount)} a day${v.fine.maxAmount ? `, at most ${formatINR(v.fine.maxAmount)}` : ''}`}.
            </p>
          ) : null}
        </section>

        <section className="flex flex-col gap-2">
          <Label>Fee concession by category (optional)</Label>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {RELAXATION_CATEGORIES.filter((c) => c !== 'General').map((cat) => {
              const pct = discountOf(cat)
              return (
                <div key={cat} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2.5 py-1.5 text-sm">
                  <span>{cat}</span>
                  <span className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={pct || ''}
                      placeholder="0"
                      onChange={(e) => setDiscount(cat, Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                      className="h-7 w-16 text-right"
                      aria-label={`${cat} % off`}
                    />
                    <span className="w-24 text-right text-xs text-muted-foreground tabular-nums">% off → {formatINR(round2(finalAmount * (1 - pct / 100)))}</span>
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <Label>Classes that pay it</Label>
          <div className="flex flex-wrap gap-1.5">
            {classes.map((c) => {
              const on = v.classIds.includes(c.id)
              const lock = lockedClasses.has(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  title={lock ? 'Fees already collected from this class' : undefined}
                  onClick={() => !lock && set({ classIds: on ? v.classIds.filter((x) => x !== c.id) : [...v.classIds, c.id] })}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs',
                    on ? 'border-primary bg-primary/10 text-primary' : 'border-border/70 text-muted-foreground hover:bg-muted/40',
                    lock && 'cursor-not-allowed',
                  )}
                >
                  {lock ? <Lock className="size-3" /> : null}
                  {c.label}
                </button>
              )
            })}
          </div>
          {v.classIds.length > 1 ? <p className="text-xs text-muted-foreground">One fee shared by {v.classIds.length} classes: a later change applies to all of them.</p> : null}
        </section>

        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <Switch checked={v.optional} onCheckedChange={(on) => set({ optional: on })} /> Optional (only students given it pay)
          </label>
          <label className="flex items-center gap-2">
            <Switch checked={v.active} onCheckedChange={(on) => set({ active: on })} /> Active
          </label>
        </div>

        <DialogFooter className="items-center">
          {problem ? <span className="mr-auto text-xs text-destructive">{problem}</span> : null}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!!problem || mut.create.isPending || mut.update.isPending}>
            {existing ? 'Save changes' : 'Add fee'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- copy a class's plan

function CopyDialog({ cls, classes, structures, onClose }: { cls: ClassOverview; classes: ClassOverview[]; structures: FeeStructure[]; onClose: () => void }) {
  const mut = useFeeStructureMutations()
  const sources = classes.filter((c) => c.id !== cls.id && structures.some((s) => s.classIds.includes(c.id)))
  const [from, setFrom] = useState(sources[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const theirs = structures.filter((s) => s.classIds.includes(from) && !s.classIds.includes(cls.id))
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const chosen = picked ?? new Set(theirs.map((s) => s.id))

  async function run() {
    setBusy(true)
    let done = 0
    try {
      for (const s of theirs.filter((x) => chosen.has(x.id))) {
        await mut.update.mutateAsync({ id: s.id, body: { ...toInput(s), classIds: [...s.classIds, cls.id] } })
        done++
      }
      toast.success(`${done} fee${done === 1 ? '' : 's'} added to ${cls.label}.`)
      onClose()
    } catch (err) {
      toast.error(`${done ? `${done} added, then: ` : ''}${errorMessage(err)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Same fees as another class</DialogTitle>
          <DialogDescription>
            {cls.label} starts paying the fees you tick. They are shared with the other class, so a later change to one of them applies to both. To give {cls.label} a different amount, add its own fee instead.
          </DialogDescription>
        </DialogHeader>
        {!sources.length ? (
          <p className="text-sm text-muted-foreground">No other class has fees yet.</p>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="copy-from">Copy from</Label>
              <NativeSelect
                id="copy-from"
                options={sources.map((c) => c.label)}
                value={sources.find((c) => c.id === from)?.label}
                onChange={(e) => {
                  setFrom(sources.find((c) => c.label === e.target.value)?.id ?? '')
                  setPicked(null)
                }}
              />
            </div>
            {theirs.length ? (
              <ul className="flex flex-col gap-1.5 text-sm">
                {theirs.map((s) => (
                  <li key={s.id}>
                    <label className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <Checkbox
                          checked={chosen.has(s.id)}
                          onCheckedChange={(on) => {
                            const next = new Set(chosen)
                            if (on) next.add(s.id)
                            else next.delete(s.id)
                            setPicked(next)
                          }}
                        />
                        {s.name}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {formatINR(s.finalAmount)} × {s.months.length}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{cls.label} already pays every fee of that class.</p>
            )}
          </>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void run()} disabled={busy || !theirs.some((s) => chosen.has(s.id))}>
            Add {[...chosen].filter((id) => theirs.some((s) => s.id === id)).length} fee(s)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- fee types

function FeeTypes({ canEdit }: { canEdit: boolean }) {
  const types = useFeeTypes()
  const structures = useFeeStructures()
  const mut = useFeeStructureMutations()
  const [editing, setEditing] = useState<FeeType | 'new' | null>(null)
  const [removing, setRemoving] = useState<FeeType | null>(null)
  if (types.isLoading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (types.isError || !types.data) return <ErrorState description={errorMessage(types.error)} onRetry={() => void types.refetch()} />
  const used = (id: string) => (structures.data ?? []).filter((s) => s.feeTypeId === id).length

  async function remove(t: FeeType) {
    try {
      await mut.removeType.mutateAsync(t.id)
      toast.success(`${t.name} deleted.`)
      setRemoving(null)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">The kinds of fee the school charges. How often sets the months a new fee starts with; you can still change them per class.</p>
        {canEdit ? (
          <Button onClick={() => setEditing('new')}>
            <Plus data-icon="inline-start" /> Add fee type
          </Button>
        ) : null}
      </div>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Fee type</TableHead>
            <TableHead>How often</TableHead>
            <TableHead className="text-right">Used in</TableHead>
            <TableHead>Status</TableHead>
            {canEdit ? <TableHead className="no-print">Actions</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {types.data.items.map((t) => (
            <TableRow key={t.id}>
              <TableCell className="font-medium">{t.name}</TableCell>
              <TableCell>{t.frequency}</TableCell>
              <TableCell className="text-right tabular-nums">{used(t.id)}</TableCell>
              <TableCell>
                <StatusBadge tone={t.active ? 'success' : 'neutral'}>{t.active ? 'Active' : 'Inactive'}</StatusBadge>
              </TableCell>
              {canEdit ? (
                <TableCell className="no-print">
                  <RowActions actions={[{ label: 'Edit', icon: Pencil, onClick: () => setEditing(t) }, { label: 'Delete', icon: Trash2, danger: true, onClick: () => setRemoving(t), disabled: used(t.id) > 0 }]} />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {editing ? <TypeDialog key={editing === 'new' ? 'new' : editing.id} existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Delete ${removing?.name ?? ''}?`}
        description="It is not used by any fee. This cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={mut.removeType.isPending}
        onConfirm={() => removing && void remove(removing)}
      />
    </GlassPanel>
  )
}

function TypeDialog({ existing, onClose }: { existing: FeeType | null; onClose: () => void }) {
  const mut = useFeeStructureMutations()
  const [name, setName] = useState(existing?.name ?? '')
  const [frequency, setFrequency] = useState<FeeFrequency>(existing?.frequency ?? 'Monthly')
  const [active, setActive] = useState(existing?.active ?? true)

  async function save() {
    try {
      if (existing) await mut.updateType.mutateAsync({ id: existing.id, name: name.trim(), frequency, active })
      else await mut.createType.mutateAsync({ name: name.trim(), frequency, active })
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
          <DialogTitle>{existing ? `Edit ${existing.name}` : 'Add fee type'}</DialogTitle>
          <DialogDescription>For example Tuition Fee (monthly), Exam Fee (quarterly), Annual Charges (yearly).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="type-name">Name</Label>
            <Input id="type-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="type-freq">How often</Label>
            <NativeSelect id="type-freq" options={FREQUENCIES} value={frequency} onChange={(e) => setFrequency(e.target.value as FeeFrequency)} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={active} onCheckedChange={setActive} /> Active
        </label>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={name.trim().length < 2 || mut.createType.isPending || mut.updateType.isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
