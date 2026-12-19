'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Lock, Pencil, Plus, School, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { ApiError, errorMessage } from '@/lib/api/client'
import {
  useAdmissionMutations,
  useCounselors,
  useCounselorStaffChoices,
  useFormFees,
  usePreviousSchools,
  useSchoolClasses,
  type CounselorRow,
  type FormFee,
  type PreviousSchool,
} from '@/lib/api/admissions'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'
import { INDIAN_STATES, UP_DISTRICTS } from '@/lib/mock/data'

const SELECT = 'h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm'

function NoAccess() {
  return <EmptyState icon={Lock} title="No access" description="This page needs the Admission Process manage permission." />
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative max-w-sm">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label={placeholder} className="pl-8" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function useDelete<T extends { id: string }>(remove: { mutateAsync: (id: string) => Promise<unknown>; isPending: boolean }, label: (t: T) => string) {
  const [target, setTarget] = useState<T | null>(null)
  const dialog = (description: string) => (
    <ConfirmDialog
      open={!!target}
      onOpenChange={(o) => !o && setTarget(null)}
      title={`Delete ${target ? label(target) : ''}?`}
      description={description}
      confirmLabel="Delete"
      destructive
      loading={remove.isPending}
      onConfirm={() => {
        if (!target) return
        remove
          .mutateAsync(target.id)
          .then(() => toast.success(`${label(target)} deleted.`))
          .catch((err) => toast.error(errorMessage(err)))
          .finally(() => setTarget(null))
      }}
    />
  )
  return { ask: setTarget, dialog }
}

// ---- Previous School ----------------------------------------------------------------------------

export function PreviousSchoolsPage() {
  const { hasPermission } = useAuth()
  const { data, isLoading, isError, error, refetch } = usePreviousSchools()
  const { removeSchool } = useAdmissionMutations()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<PreviousSchool | 'new' | null>(null)
  const del = useDelete<PreviousSchool>(removeSchool, (s) => s.name)
  if (!hasPermission('admission.manage')) return <NoAccess />
  const items = (data?.items ?? []).filter((s) => !q || `${s.name} ${s.address} ${s.district}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="flex flex-col gap-5">
      <title>Previous School · SchoolERP</title>
      <PageHeader title="Previous School" description="Master list of schools enquiries come from. Pick them on the enquiry form.">
        <Button onClick={() => setEditing('new')}>
          <Plus data-icon="inline-start" /> Add Previous School
        </Button>
      </PageHeader>
      <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search school / address" />
        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : !items.length ? (
          <EmptyState icon={School} title={q ? 'No match' : 'No previous schools yet'} description={q ? 'Try another name.' : 'Add the schools your new students usually come from.'} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Sr.No</TableHead>
                <TableHead>School Name</TableHead>
                <TableHead className="text-right">Enquiry Count</TableHead>
                <TableHead>School Address</TableHead>
                <TableHead>Class List</TableHead>
                <TableHead className="w-24 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((s, i) => (
                <TableRow key={s.id}>
                  <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.enquiryCount}</TableCell>
                  <TableCell className="text-sm">
                    {s.address}
                    <span className="block text-xs text-muted-foreground">
                      {s.district}, {s.state}
                      {s.pin ? ` ${s.pin}` : ''}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {s.classes.length ? s.classes.map((c) => <StatusBadge key={c} tone="neutral">{c}</StatusBadge>) : <span className="text-muted-foreground">—</span>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}>
                        <Pencil />
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => del.ask(s)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {editing ? <SchoolDialog key={editing === 'new' ? 'new' : editing.id} target={editing} onClose={() => setEditing(null)} /> : null}
      {del.dialog('A school named on any enquiry cannot be deleted; edit it instead.')}
    </div>
  )
}

function SchoolDialog({ target, onClose }: { target: PreviousSchool | 'new'; onClose: () => void }) {
  const { saveSchool } = useAdmissionMutations()
  const edit = target === 'new' ? null : target
  const [v, setV] = useState({ name: edit?.name ?? '', address: edit?.address ?? '', state: edit?.state ?? 'Uttar Pradesh', district: edit?.district ?? '', pin: edit?.pin ?? '' })
  const [invalid, setInvalid] = useState<string[]>([])
  const valid = v.name.trim().length >= 2 && v.address.trim().length >= 2 && !!v.state && v.district.trim().length >= 2 && (!v.pin || /^[1-9]\d{5}$/.test(v.pin))

  async function save() {
    try {
      await saveSchool.mutateAsync({ id: edit?.id, name: v.name.trim(), address: v.address.trim(), state: v.state, district: v.district.trim(), pin: v.pin.trim() })
      toast.success(`${v.name.trim()} saved.`)
      onClose()
    } catch (err) {
      if (err instanceof ApiError) setInvalid(err.details.map((d) => d.path ?? ''))
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{edit ? `Edit ${edit.name}` : 'Add Previous School'}</DialogTitle>
          <DialogDescription>School name and address as it should appear on the enquiry form.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field id="ps-name" label="School Name" required bad={invalid.includes('name')}>
            <Input id="ps-name" maxLength={160} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </Field>
          <Field id="ps-address" label="Address" required>
            <Input id="ps-address" maxLength={240} value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="ps-state" label="State" required>
              <select id="ps-state" className={SELECT} value={v.state} onChange={(e) => setV({ ...v, state: e.target.value, district: '' })}>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field id="ps-district" label="District" required>
              <Input id="ps-district" list="ps-districts" maxLength={60} value={v.district} onChange={(e) => setV({ ...v, district: e.target.value })} />
              {v.state === 'Uttar Pradesh' ? (
                <datalist id="ps-districts">
                  {UP_DISTRICTS.map((d) => <option key={d} value={d} />)}
                </datalist>
              ) : null}
            </Field>
          </div>
          <Field id="ps-pin" label="PIN Code" bad={invalid.includes('pin')}>
            <Input id="ps-pin" inputMode="numeric" maxLength={6} value={v.pin} onChange={(e) => setV({ ...v, pin: e.target.value.replace(/\D/g, '') })} aria-invalid={!!v.pin && !/^[1-9]\d{5}$/.test(v.pin)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!valid || saveSchool.isPending}>
            Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ id, label, required, bad, children }: { id: string; label: string; required?: boolean; bad?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className={bad ? 'text-destructive' : ''}>
        {label} {required ? <span className="text-destructive">*</span> : null}
      </Label>
      {children}
    </div>
  )
}

// ---- Form Fee Structure -------------------------------------------------------------------------

export function FormFeesPage() {
  const { hasPermission, session } = useAuth()
  const { data, isLoading, isError, error, refetch } = useFormFees()
  const { removeFormFee } = useAdmissionMutations()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<FormFee | 'new' | null>(null)
  const del = useDelete<FormFee>(removeFormFee, (f) => `form fee for ${f.className}`)
  if (!hasPermission('admission.manage')) return <NoAccess />
  const items = (data?.items ?? []).filter((f) => !q || f.className.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="flex flex-col gap-5">
      <title>Form Fee Structure · SchoolERP</title>
      <PageHeader title="Form Fee Structure" description={`What the school charges for the admission form itself, separate from tuition. Session ${session ?? ''}.`}>
        <Button onClick={() => setEditing('new')}>
          <Plus data-icon="inline-start" /> Add Form Fee Structure
        </Button>
      </PageHeader>
      <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search by class" />
        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : !items.length ? (
          <EmptyState title={q ? 'No match' : 'No form fees yet'} description={q ? 'Try another class.' : 'Set the admission form fee and commission for each class.'} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Sr.No</TableHead>
                <TableHead>Class</TableHead>
                <TableHead className="text-right">Form Fee Amount</TableHead>
                <TableHead className="text-right">Commission</TableHead>
                <TableHead className="w-24 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((f, i) => (
                <TableRow key={f.id}>
                  <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                  <TableCell className="font-medium">{f.className}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(f.amount)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(f.commission)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={`Edit form fee for ${f.className}`} onClick={() => setEditing(f)}>
                        <Pencil />
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete form fee for ${f.className}`} onClick={() => del.ask(f)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {editing ? <FormFeeDialog key={editing === 'new' ? 'new' : editing.id} target={editing} taken={new Set((data?.items ?? []).map((f) => f.classId))} onClose={() => setEditing(null)} /> : null}
      {del.dialog('The class will have no admission form fee this session.')}
    </div>
  )
}

function FormFeeDialog({ target, taken, onClose }: { target: FormFee | 'new'; taken: Set<string>; onClose: () => void }) {
  const { saveFormFee } = useAdmissionMutations()
  const classes = useSchoolClasses()
  const edit = target === 'new' ? null : target
  const [classId, setClassId] = useState(edit?.classId ?? '')
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '')
  const [commission, setCommission] = useState(edit ? String(edit.commission) : '')
  const a = Number(amount)
  const c = Number(commission)
  const valid = !!classId && a > 0 && commission !== '' && c >= 0 && c <= a

  async function save() {
    try {
      await saveFormFee.mutateAsync({ id: edit?.id, classId, amount: a, commission: c })
      toast.success('Form fee saved.')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{edit ? `Edit form fee · ${edit.className}` : 'Add Form Fee Structure'}</DialogTitle>
          <DialogDescription>Set the application form fee and commission for a class.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Field id="ff-class" label="Class-Stream" required>
            <select id="ff-class" className={SELECT} value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Pick a class</option>
              {(classes.data ?? []).map((x) => (
                <option key={x.id} value={x.id} disabled={taken.has(x.id) && x.id !== edit?.classId}>
                  {x.label}
                  {taken.has(x.id) && x.id !== edit?.classId ? ' (already set)' : ''}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="ff-amount" label="Form Amount" required>
              <Input id="ff-amount" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field id="ff-commission" label="Commission" required>
              <Input id="ff-commission" type="number" min={0} value={commission} onChange={(e) => setCommission(e.target.value)} aria-invalid={c > a && a > 0} />
            </Field>
          </div>
          {c > a && a > 0 ? <p className="text-xs text-destructive">Commission cannot be more than the form amount.</p> : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!valid || saveFormFee.isPending}>
            Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- Counselor ----------------------------------------------------------------------------------

export function CounselorsPage() {
  const { hasPermission } = useAuth()
  const { data, isLoading, isError, error, refetch } = useCounselors()
  const { removeCounselor } = useAdmissionMutations()
  const [q, setQ] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [editing, setEditing] = useState<CounselorRow | 'new' | null>(null)
  const del = useDelete<CounselorRow>(removeCounselor, (c) => c.name)
  if (!hasPermission('admission.manage')) return <NoAccess />
  const items = (data?.items ?? []).filter((c) => !q || `${c.name} ${c.empCode ?? ''}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="flex flex-col gap-5">
      <title>Counselor · SchoolERP</title>
      <PageHeader title="Counselor" description="Staff who handle admission enquiries. A new enquiry goes to the counselor who covers its class and has the fewest open enquiries.">
        <Button onClick={() => setChoosing(true)}>
          <UserPlus data-icon="inline-start" /> Add New Counselor
        </Button>
      </PageHeader>
      <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search counselor" />
        {isLoading ? (
          <Skeleton className="h-72 w-full" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : !items.length ? (
          <EmptyState icon={Users} title={q ? 'No match' : 'No counselors yet'} description={q ? 'Try another name.' : 'Add a counselor so new enquiries are assigned to someone.'} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Sr.No</TableHead>
                <TableHead>Counselor Name</TableHead>
                <TableHead className="text-right">Expense</TableHead>
                <TableHead>Class</TableHead>
                <TableHead className="text-right">Assigned</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c, i) => (
                <TableRow key={c.id}>
                  <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                  <TableCell>
                    <Link href={`/hr/staff/${c.staffId}`} className="font-medium hover:underline">{c.name}</Link>
                    <span className="block text-xs text-muted-foreground">{[c.designation, c.empCode].filter(Boolean).join(' · ')}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(c.expense)}</TableCell>
                  <TableCell>
                    <div className="flex max-w-md flex-wrap gap-1">
                      {c.classes.length ? c.classes.map((x) => <StatusBadge key={x} tone="neutral">{x}</StatusBadge>) : <StatusBadge tone="info">All classes</StatusBadge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <Link href="/admission-enquiry/enquiry" className="hover:underline" title={`${c.open} still open`}>
                      {c.assigned}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{c.open} open</span>
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={c.active ? 'success' : 'neutral'}>{c.active ? 'Active' : 'Inactive'}</StatusBadge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button size="icon-sm" variant="ghost" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
                        <Pencil />
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Delete ${c.name}`} onClick={() => del.ask(c)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>

      <Dialog open={choosing} onOpenChange={setChoosing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Counselor</DialogTitle>
            <DialogDescription>Choose how to add a counselor.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <button
              type="button"
              className="flex items-start gap-3 rounded-xl border border-border/70 p-3 text-left transition-colors hover:bg-muted/60"
              onClick={() => { setChoosing(false); setEditing('new') }}
            >
              <Users className="mt-0.5 size-5 text-primary" />
              <span>
                <span className="block font-medium">Link Existing Staff</span>
                <span className="text-sm text-muted-foreground">Search a staff member and assign them an area.</span>
              </span>
            </button>
            <Link href="/hr/staff/new" className="flex items-start gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:bg-muted/60">
              <UserPlus className="mt-0.5 size-5 text-primary" />
              <span>
                <span className="block font-medium">Add New Counselor</span>
                <span className="text-sm text-muted-foreground">Create a fresh staff record first, then come back and link them here.</span>
              </span>
            </Link>
          </div>
        </DialogContent>
      </Dialog>

      {editing ? <CounselorDialog key={editing === 'new' ? 'new' : editing.id} target={editing} onClose={() => setEditing(null)} /> : null}
      {del.dialog('Refused while they have enquiries; mark them inactive instead, so new enquiries go to others.')}
    </div>
  )
}

function CounselorDialog({ target, onClose }: { target: CounselorRow | 'new'; onClose: () => void }) {
  const { saveCounselor } = useAdmissionMutations()
  const classes = useSchoolClasses()
  const edit = target === 'new' ? null : target
  const staff = useCounselorStaffChoices(!edit)
  const [staffId, setStaffId] = useState('')
  const [filter, setFilter] = useState('')
  const [classIds, setClassIds] = useState<Set<string>>(new Set(edit?.classIds ?? []))
  const [expense, setExpense] = useState(edit ? String(edit.expense) : '0')
  const [active, setActive] = useState(edit?.active ?? true)
  const choices = (staff.data?.items ?? []).filter((s) => !filter || `${s.name} ${s.empCode} ${s.designation ?? ''}`.toLowerCase().includes(filter.toLowerCase()))
  const valid = (!!edit || !!staffId) && Number(expense) >= 0

  async function save() {
    try {
      await saveCounselor.mutateAsync({ id: edit?.id, ...(edit ? {} : { staffId }), classIds: [...classIds], expense: Number(expense || 0), active })
      toast.success(edit ? `${edit.name} saved.` : 'Counselor added.')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const toggle = (id: string, on: boolean) => {
    const next = new Set(classIds)
    if (on) next.add(id)
    else next.delete(id)
    setClassIds(next)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{edit ? `Edit ${edit.name}` : 'Link Existing Staff'}</DialogTitle>
          <DialogDescription>Pick the classes this counselor handles. Leave all unticked to cover every class.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {!edit ? (
            <Field id="co-staff" label="Staff member" required>
              <Input aria-label="Search staff" placeholder="Search name / employee ID" value={filter} onChange={(e) => setFilter(e.target.value)} />
              <select id="co-staff" size={6} className="w-full rounded-lg border border-input bg-transparent p-1 text-sm" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                {choices.map((s) => (
                  <option key={s.id} value={s.id} className="rounded px-2 py-1">
                    {s.name} · {s.empCode}
                    {s.designation ? ` · ${s.designation}` : ''}
                  </option>
                ))}
              </select>
              {staff.data && !staff.data.items.length ? <p className="text-xs text-muted-foreground">Every active staff member is already a counselor.</p> : null}
            </Field>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label>Class (area)</Label>
              <span className="text-xs text-muted-foreground">{classIds.size ? `${classIds.size} picked` : 'All classes'}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border/70 p-2 sm:grid-cols-3">
              {(classes.data ?? []).map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={classIds.has(c.id)} onCheckedChange={(v) => toggle(c.id, !!v)} /> {c.label}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <Field id="co-expense" label="Expense (₹)">
              <Input id="co-expense" type="number" min={0} value={expense} onChange={(e) => setExpense(e.target.value)} />
            </Field>
            <label className="flex h-8 items-center justify-between gap-3 text-sm">
              Active
              <Switch checked={active} onCheckedChange={setActive} />
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!valid || saveCounselor.isPending}>
            Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
