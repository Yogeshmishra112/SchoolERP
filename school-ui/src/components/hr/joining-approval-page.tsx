'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Check, Pencil, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RowActions } from '@/components/shared/table-parts'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { api, errorMessage } from '@/lib/api/client'
import { useHrMutations, useJoining, type JoiningInput, type JoiningRow, type JoiningStatus } from '@/lib/api/hr'
import { useApiScope } from '@/lib/api/scope'
import { formatDate, formatINR } from '@/lib/format'
import { DESIGNATIONS, PRIMARY_ROLES } from '@/lib/mock/data'
import { ErrorState } from '@/components/shared/error-state'

const TONE: Record<JoiningStatus, Tone> = { Pending: 'warning', Approved: 'success', Rejected: 'danger' }

function useDepartments() {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'departments-options'],
    queryFn: async () => (await api.get<{ items: Array<{ id: string; name: string }> }>('/departments', { pageSize: 100 })).items,
    enabled,
    staleTime: 60_000,
  })
}

export function JoiningApprovalPage() {
  const router = useRouter()
  const [status, setStatus] = useState<JoiningStatus | ''>('Pending')
  const q = useJoining(status || undefined)
  const [editing, setEditing] = useState<JoiningRow | 'new' | null>(null)
  const [rejecting, setRejecting] = useState<JoiningRow | null>(null)
  const c = q.data?.counts

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Joining Approval" description="People who want to join the staff. Approve opens Add Staff with their details filled in; saving it makes them staff and closes the request.">
        <Button onClick={() => setEditing('new')}>
          <UserPlus /> New request
        </Button>
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        {(['Pending', 'Approved', 'Rejected', ''] as const).map((s) => (
          <Button key={s || 'all'} size="sm" variant={status === s ? 'default' : 'outline'} onClick={() => setStatus(s)}>
            {s || 'All'}
            {s && c ? ` (${c[s.toLowerCase() as 'pending' | 'approved' | 'rejected']})` : ''}
          </Button>
        ))}
      </div>
      <GlassPanel className="min-w-0 overflow-x-auto p-0">
        {q.isLoading ? (
          <div className="p-4">
            <Skeleton className="h-40" />
          </div>
        ) : q.isError ? (
          <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        ) : !q.data?.items.length ? (
          <EmptyState title="No requests" description={status === 'Pending' ? 'Nobody is waiting to join. Add a request when someone applies.' : 'Nothing to show.'} />
        ) : (
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Request</TableHead>
                <TableHead>Person</TableHead>
                <TableHead>For</TableHead>
                <TableHead>Background</TableHead>
                <TableHead>Joining / salary</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="no-print">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.data.items.map((r) => (
                <TableRow key={r.id} className="align-top">
                  <TableCell className="whitespace-nowrap">
                    <div className="font-mono text-xs">{r.requestNo}</div>
                    <div className="text-xs text-muted-foreground">{formatDate(r.createdAt.slice(0, 10))}</div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted-foreground">{[r.mobile, r.email].filter(Boolean).join(' · ')}</div>
                  </TableCell>
                  <TableCell>
                    <div>{r.primaryRole}</div>
                    <div className="text-xs text-muted-foreground">{[r.designation, r.department].filter(Boolean).join(' · ')}</div>
                  </TableCell>
                  <TableCell className="max-w-64 min-w-48 text-xs whitespace-normal">
                    {r.qualification ? <div>{r.qualification}</div> : null}
                    {r.experience ? <div className="text-muted-foreground">{r.experience}</div> : null}
                    {r.note ? <div className="text-muted-foreground">{r.note}</div> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    <div>{r.expectedJoining ? formatDate(r.expectedJoining) : '—'}</div>
                    <div className="text-muted-foreground">{r.salaryOffered !== null ? `${formatINR(r.salaryOffered)} / month` : ''}</div>
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={TONE[r.status]}>{r.status}</StatusBadge>
                    {r.staff ? (
                      <div className="mt-1 text-xs">
                        <Link className="underline underline-offset-2" href={`/hr/staff/${r.staff.id}`}>
                          {r.staff.empCode}
                        </Link>
                      </div>
                    ) : null}
                    {r.decisionNote ? <div className="mt-1 text-xs text-muted-foreground">{r.decisionNote}</div> : null}
                  </TableCell>
                  <TableCell className="no-print">
                    <RowActions
                      actions={[
                        { label: 'Approve', icon: Check, primary: true, hidden: r.status !== 'Pending', onClick: () => router.push(`/hr/staff/new?joining=${r.id}`) },
                        { label: 'Reject', icon: X, danger: true, hidden: r.status !== 'Pending', onClick: () => setRejecting(r) },
                        { label: 'Edit', icon: Pencil, hidden: r.status !== 'Pending', onClick: () => setEditing(r) },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      {editing ? <RequestDialog row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
      {rejecting ? <RejectDialog row={rejecting} onClose={() => setRejecting(null)} /> : null}
    </div>
  )
}

function RequestDialog({ row, onClose }: { row: JoiningRow | null; onClose: () => void }) {
  const depts = useDepartments()
  const { saveJoining } = useHrMutations()
  const [v, setV] = useState<JoiningInput>({
    firstName: row?.firstName ?? '',
    lastName: row?.lastName ?? '',
    gender: row?.gender ?? null,
    email: row?.email ?? '',
    mobile: row?.mobile ?? '',
    primaryRole: row?.primaryRole ?? 'Teacher',
    designation: row?.designation ?? '',
    departmentId: row?.departmentId ?? null,
    qualification: row?.qualification ?? '',
    experience: row?.experience ?? '',
    expectedJoining: row?.expectedJoining ?? null,
    salaryOffered: row?.salaryOffered ?? null,
    note: row?.note ?? '',
  })
  const set = (patch: Partial<JoiningInput>) => setV({ ...v, ...patch })

  async function save() {
    try {
      const saved = await saveJoining.mutateAsync({ ...v, ...(row ? { id: row.id } : {}) })
      toast.success(row ? 'Request updated' : `Request ${saved.requestNo} added`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.requestNo}` : 'New joining request'}</DialogTitle>
          <DialogDescription>Details of the person who wants to join. The full staff form (address, bank, salary) comes when you approve.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field id="jr-first" label="First name">
            <Input id="jr-first" value={v.firstName} onChange={(e) => set({ firstName: e.target.value })} />
          </Field>
          <Field id="jr-last" label="Last name">
            <Input id="jr-last" value={v.lastName} onChange={(e) => set({ lastName: e.target.value })} />
          </Field>
          <Field id="jr-mobile" label="Mobile">
            <Input id="jr-mobile" inputMode="numeric" maxLength={10} value={v.mobile} onChange={(e) => set({ mobile: e.target.value.replace(/\D/g, '') })} />
          </Field>
          <Field id="jr-email" label="Email">
            <Input id="jr-email" type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field id="jr-gender" label="Gender">
            <NativeSelect id="jr-gender" placeholder="—" options={['Male', 'Female', 'Other']} value={v.gender ?? ''} onChange={(e) => set({ gender: e.target.value || null })} />
          </Field>
          <Field id="jr-role" label="Applying as">
            <NativeSelect id="jr-role" options={PRIMARY_ROLES} value={v.primaryRole} onChange={(e) => set({ primaryRole: e.target.value })} />
          </Field>
          <Field id="jr-desig" label="Designation">
            <NativeSelect id="jr-desig" placeholder="—" options={DESIGNATIONS} value={v.designation} onChange={(e) => set({ designation: e.target.value })} />
          </Field>
          <Field id="jr-dept" label="Department">
            <NativeSelect
              id="jr-dept"
              placeholder="—"
              options={(depts.data ?? []).map((d) => ({ value: d.id, label: d.name }))}
              value={v.departmentId ?? ''}
              onChange={(e) => set({ departmentId: e.target.value || null })}
            />
          </Field>
          <Field id="jr-qual" label="Qualification">
            <Input id="jr-qual" value={v.qualification} placeholder="M.Sc., B.Ed." onChange={(e) => set({ qualification: e.target.value })} />
          </Field>
          <Field id="jr-exp" label="Experience">
            <Input id="jr-exp" value={v.experience} placeholder="4 years, St. Mary's" onChange={(e) => set({ experience: e.target.value })} />
          </Field>
          <Field id="jr-join" label="Expected joining">
            <Input id="jr-join" type="date" value={v.expectedJoining ?? ''} onChange={(e) => set({ expectedJoining: e.target.value || null })} />
          </Field>
          <Field id="jr-salary" label="Salary offered (₹ / month)">
            <Input id="jr-salary" inputMode="decimal" value={v.salaryOffered ?? ''} onChange={(e) => set({ salaryOffered: e.target.value === '' ? null : Number(e.target.value.replace(/[^\d.]/g, '')) })} />
          </Field>
          <div className="col-span-2 flex flex-col gap-1">
            <Label htmlFor="jr-note">Note</Label>
            <Textarea id="jr-note" value={v.note} maxLength={1000} onChange={(e) => set({ note: e.target.value })} placeholder="Demo class on Monday went well" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saveJoining.isPending || !v.firstName.trim() || v.mobile.length !== 10}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  )
}

function RejectDialog({ row, onClose }: { row: JoiningRow; onClose: () => void }) {
  const { rejectJoining } = useHrMutations()
  const [note, setNote] = useState('')
  async function reject() {
    try {
      await rejectJoining.mutateAsync({ id: row.id, note })
      toast.success(`${row.requestNo} rejected`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject {row.name}?</DialogTitle>
          <DialogDescription>
            {row.requestNo} · {row.primaryRole}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          <Label htmlFor="jr-reject">Reason</Label>
          <Textarea id="jr-reject" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button variant="destructive" onClick={reject} disabled={rejectJoining.isPending}>
            Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
