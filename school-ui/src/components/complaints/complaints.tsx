'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Clock, Lock, MessageSquare, MessageSquarePlus, Pencil, Search, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Detail, DetailLayout, DetailDescription, DetailFooter, DetailHeader, DetailTitle } from '@/components/shared/detail-view'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { SendMessageDialog } from '@/components/communication/message-composer'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { useStaffOptions } from '@/lib/api/academics'
import { errorMessage } from '@/lib/api/client'
import type { Channel } from '@/lib/api/communication'
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SOURCES,
  COMPLAINT_STATUSES,
  SEVERITIES,
  useComplaint,
  useComplaintMutations,
  useComplaints,
  type ComplaintAction,
  type ComplaintRow,
  type ComplaintStatus,
  type Severity,
} from '@/lib/api/complaints'
import { StudentSearch } from '@/components/shared/student-search'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'

const today = () => new Date().toLocaleDateString('en-CA')
export const STATUS_TONE: Record<ComplaintStatus, Tone> = { Open: 'warning', 'In Progress': 'info', Resolved: 'success', Closed: 'neutral' }
export const SEVERITY_TONE: Record<Severity, Tone> = { High: 'danger', Medium: 'warning', Low: 'neutral' }

export function ComplaintsPage() {
  const [f, setF] = useState({ status: '', severity: '', category: '', search: '' })
  const q = useComplaints(f)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const c = q.data?.counts
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Complaints"
        description="Complaints and behaviour records about students. Anyone who teaches can raise one; the office, admin and principal assign, follow up and close them. Confidential ones stay with the people handling them."
      >
        {q.data?.canRaise !== false ? (
          <Button onClick={() => setAdding(true)}>
            <MessageSquarePlus /> Add complaint
          </Button>
        ) : null}
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Open" value={c?.open ?? 0} icon={AlertTriangle} tone="warning" loading={q.isLoading} />
        <StatCard label="In progress" value={c?.inProgress ?? 0} icon={Clock} tone="info" loading={q.isLoading} />
        <StatCard label="High, not resolved" value={c?.highOpen ?? 0} icon={ShieldAlert} tone="danger" loading={q.isLoading} />
        <StatCard label="Overdue" value={c?.overdue ?? 0} icon={Clock} tone="danger" loading={q.isLoading} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(['', ...COMPLAINT_STATUSES] as const).map((s) => (
          <Button key={s || 'all'} size="sm" variant={f.status === s ? 'default' : 'outline'} onClick={() => setF({ ...f, status: s })}>
            {s || 'All'}
          </Button>
        ))}
        <NativeSelect aria-label="Severity" className="w-32" placeholder="Any severity" options={[...SEVERITIES]} value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })} />
        <NativeSelect aria-label="Category" className="w-40" placeholder="Any category" options={[...COMPLAINT_CATEGORIES]} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input className="w-56 pl-8" placeholder="Student, number or title" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} />
        </div>
      </div>
      <DetailLayout
        list={
          <GlassPanel className="min-w-0 overflow-x-auto p-0">
            {q.isLoading ? (
              <div className="p-4">
                <Skeleton className="h-40" />
              </div>
            ) : q.error ? (
              <p className="p-4 text-sm text-destructive">{errorMessage(q.error)}</p>
            ) : !q.data?.items.length ? (
              <EmptyState title="No complaints" description={q.data?.canHandle ? 'Nothing matches.' : 'Complaints you raise, or that are given to you, show here.'} />
            ) : (
              <ComplaintTable rows={q.data.items} onOpen={setOpen} openId={open} showStudent />
            )}
          </GlassPanel>
        }
        detail={open ? <ComplaintDetailDialog key={open} id={open} onClose={() => setOpen(null)} /> : null}
      />
      {adding ? <ComplaintFormDialog onClose={() => setAdding(false)} onSaved={(id) => setOpen(id)} /> : null}
    </div>
  )
}

function ComplaintTable({ rows, onOpen, openId, showStudent }: { rows: ComplaintRow[]; onOpen: (id: string) => void; openId?: string | null; showStudent?: boolean }) {
  return (
    <Table framed={false}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Complaint</TableHead>
          {showStudent ? <TableHead>Student</TableHead> : null}
          <TableHead>About</TableHead>
          <TableHead>Severity</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>With</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id} data-state={openId === r.id ? 'selected' : undefined} className="cursor-pointer align-top" onClick={() => onOpen(r.id)}>
            <TableCell className="whitespace-nowrap">
              <div className="flex items-center gap-1 font-mono text-xs">
                {r.complaintNo}
                {r.confidential ? <Lock className="size-3 text-muted-foreground" aria-label="Confidential" /> : null}
              </div>
              <div className="text-xs text-muted-foreground">{formatDate(r.incidentDate)}</div>
            </TableCell>
            {showStudent ? (
              <TableCell>
                <div className="font-medium">{r.studentName}</div>
                <div className="text-xs text-muted-foreground">{[r.classLabel, r.admissionNo].filter(Boolean).join(' · ')}</div>
              </TableCell>
            ) : null}
            <TableCell className="max-w-sm min-w-56 whitespace-normal">
              <div className="font-medium">{r.title}</div>
              <div className="text-xs text-muted-foreground">
                {r.category} · by {r.source.toLowerCase()} · {r.raisedByName}
              </div>
            </TableCell>
            <TableCell>
              <StatusBadge tone={SEVERITY_TONE[r.severity]}>{r.severity}</StatusBadge>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              <StatusBadge tone={STATUS_TONE[r.status]}>{r.status}</StatusBadge>
              {r.overdue ? <div className="mt-0.5 text-xs text-destructive">Overdue</div> : null}
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">
              {r.assignedTo ?? <span className="text-muted-foreground">Not assigned</span>}
              {r.dueOn ? <div className="text-muted-foreground">by {formatDate(r.dueOn)}</div> : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Complaints about one student, for the Complaints tab of the profile. */
export function StudentComplaints({ studentId, studentLabel }: { studentId: string; studentLabel: string }) {
  const q = useComplaints({ studentId })
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  return (
    <GlassPanel className="min-w-0 overflow-x-auto p-0">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <span className="text-sm text-muted-foreground">{q.data ? `${q.data.items.length} complaint${q.data.items.length === 1 ? '' : 's'}${q.data.canHandle ? '' : ' (confidential ones are hidden)'}` : ''}</span>
        {q.data?.canRaise ? (
          <Button size="sm" onClick={() => setAdding(true)}>
            <MessageSquarePlus /> Add complaint
          </Button>
        ) : null}
      </div>
      {q.isLoading ? (
        <div className="p-4">
          <Skeleton className="h-24" />
        </div>
      ) : !q.data?.items.length ? (
        <EmptyState title="No complaints" description={`Nothing recorded about ${studentLabel}.`} />
      ) : (
        <ComplaintTable rows={q.data.items} onOpen={setOpen} />
      )}
      {adding ? <ComplaintFormDialog studentId={studentId} studentLabel={studentLabel} onClose={() => setAdding(false)} /> : null}
      {open ? <ComplaintDetailDialog id={open} onClose={() => setOpen(null)} /> : null}
    </GlassPanel>
  )
}


function ComplaintFormDialog({ row, studentId, studentLabel, onClose, onSaved }: { row?: ComplaintRow; studentId?: string; studentLabel?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const { user } = useAuth()
  const staff = useStaffOptions()
  const [student, setStudent] = useState<{ id: string; label: string } | null>(
    row ? { id: row.studentId, label: `${row.studentName} · ${row.classLabel ?? ''}` } : studentId ? { id: studentId, label: studentLabel ?? '' } : null,
  )
  const [v, setV] = useState({
    category: row?.category ?? 'Discipline',
    source: row?.source ?? (user?.role === 'teacher' ? 'Teacher' : 'Parent'),
    severity: row?.severity ?? ('Medium' as Severity),
    incidentDate: row?.incidentDate ?? today(),
    title: row?.title ?? '',
    description: row?.description ?? '',
    confidential: row?.confidential ?? false,
    assignedToStaffId: row?.assignedToStaffId ?? '',
    dueOn: row?.dueOn ?? '',
  })
  const { save } = useComplaintMutations()
  const handler = row?.canHandle ?? (user?.role === 'admin' || user?.role === 'principal' || user?.permissions?.includes('reception.view'))

  async function submit() {
    try {
      const r = await save.mutateAsync({ ...(row ? { id: row.id } : {}), studentId: student!.id, ...v, assignedToStaffId: v.assignedToStaffId || null, dueOn: v.dueOn || null })
      toast.success(row ? 'Complaint updated' : `Complaint ${r.complaintNo} raised`)
      onClose()
      if (!row) onSaved?.(r.id)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.complaintNo}` : 'Add complaint'}</DialogTitle>
          <DialogDescription>What happened, who reported it, and how serious it is.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Student</Label>
            {student ? (
              <div className="flex items-center justify-between gap-2 rounded-md border p-2.5 text-sm">
                <span className="font-medium">{student.label}</span>
                {!row && !studentId ? (
                  <Button size="sm" variant="ghost" onClick={() => setStudent(null)}>
                    Change
                  </Button>
                ) : null}
              </div>
            ) : (
              <StudentSearch onPick={(s) => setStudent({ id: s.id, label: `${s.name} · ${s.classLabel}` })} />
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cp-cat">Category</Label>
            <NativeSelect id="cp-cat" options={[...COMPLAINT_CATEGORIES]} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cp-src">Reported by</Label>
            <NativeSelect id="cp-src" options={[...COMPLAINT_SOURCES]} value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cp-sev">Severity</Label>
            <NativeSelect id="cp-sev" options={[...SEVERITIES]} value={v.severity} onChange={(e) => setV({ ...v, severity: e.target.value as Severity })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cp-date">Incident date</Label>
            <Input id="cp-date" type="date" max={today()} value={v.incidentDate} onChange={(e) => setV({ ...v, incidentDate: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="cp-title">Title</Label>
            <Input id="cp-title" maxLength={160} placeholder="Pushed a classmate during lunch" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="cp-desc">What happened</Label>
            <Textarea id="cp-desc" rows={4} maxLength={5000} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
          </div>
          {handler ? (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="cp-to">Assign to (optional)</Label>
                <NativeSelect id="cp-to" placeholder="Nobody yet" options={(staff.data ?? []).map((s) => ({ value: s.id, label: `${s.name} · ${s.designation}` }))} value={v.assignedToStaffId} onChange={(e) => setV({ ...v, assignedToStaffId: e.target.value })} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cp-due">Follow up by (optional)</Label>
                <Input id="cp-due" type="date" value={v.dueOn} onChange={(e) => setV({ ...v, dueOn: e.target.value })} />
              </div>
            </>
          ) : null}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={v.confidential} onCheckedChange={(c) => setV({ ...v, confidential: c === true })} /> Confidential: only the office, admin, principal and the people on it can see it
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!student || !v.title.trim() || !v.description.trim() || save.isPending} onClick={() => void submit()}>
            {row ? 'Save' : 'Raise complaint'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const ACTIONS: Array<{ action: ComplaintAction; label: string; when: ComplaintStatus[]; handlerOnly?: boolean; needsNote?: boolean }> = [
  { action: 'start', label: 'Take up', when: ['Open'] },
  { action: 'resolve', label: 'Resolve', when: ['Open', 'In Progress'], needsNote: true },
  { action: 'close', label: 'Close', when: ['Open', 'In Progress', 'Resolved'], handlerOnly: true },
  { action: 'reopen', label: 'Reopen', when: ['Resolved', 'Closed'], handlerOnly: true },
]

function ComplaintDetailDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useComplaint(id)
  const staff = useStaffOptions()
  const { hasPermission } = useAuth()
  const { act } = useComplaintMutations()
  const [note, setNote] = useState('')
  const [assign, setAssign] = useState<{ staffId: string; dueOn: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [messaging, setMessaging] = useState<Channel | null>(null)
  const c = q.data
  const channels = (['SMS', 'WhatsApp'] as Channel[]).filter((ch) => hasPermission(ch === 'SMS' ? 'communication.sms' : 'communication.whatsapp'))

  async function run(action: ComplaintAction) {
    try {
      await act.mutateAsync({ id, action, note: note.trim() || null, ...(action === 'assign' && assign ? { assignedToStaffId: assign.staffId || null, dueOn: assign.dueOn || null } : {}) })
      setNote('')
      setAssign(null)
      toast.success(action === 'note' ? 'Note added' : 'Updated')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <>
      <Detail onClose={onClose} className="sm:max-w-2xl">
        {!c ? (
          <Skeleton className="h-60" />
        ) : (
          <>
            <DetailHeader>
              <DetailTitle className="flex flex-wrap items-center gap-2">
                {c.complaintNo}: {c.title}
                <StatusBadge tone={STATUS_TONE[c.status]}>{c.status}</StatusBadge>
                <StatusBadge tone={SEVERITY_TONE[c.severity]}>{c.severity}</StatusBadge>
                {c.confidential ? (
                  <StatusBadge tone="neutral" icon={Lock}>
                    Confidential
                  </StatusBadge>
                ) : null}
              </DetailTitle>
              <DetailDescription>
                <Link className="underline underline-offset-2" href={`/student-management/students/${c.studentId}`}>
                  {c.studentName}
                </Link>{' '}
                · {c.classLabel ?? ''} · {c.category} · reported by {c.source.toLowerCase()} on {formatDate(c.incidentDate)} · raised by {c.raisedByName}
              </DetailDescription>
            </DetailHeader>
            <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1">
              <p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-2 text-sm">{c.description}</p>
              <div className="text-sm">
                <span className="text-muted-foreground">With: </span>
                {c.assignedTo ?? 'Not assigned'}
                {c.dueOn ? ` · by ${formatDate(c.dueOn)}` : ''}
                {c.overdue ? <span className="text-destructive"> · overdue</span> : null}
                {c.canHandle && (c.status === 'Open' || c.status === 'In Progress') && !assign ? (
                  <Button size="sm" variant="link" onClick={() => setAssign({ staffId: c.assignedToStaffId ?? '', dueOn: c.dueOn ?? '' })}>
                    Change
                  </Button>
                ) : null}
              </div>
              {assign ? (
                <div className="flex flex-wrap items-end gap-2 rounded-md border p-2">
                  <NativeSelect aria-label="Assign to" className="w-56" placeholder="Nobody" options={(staff.data ?? []).map((s) => ({ value: s.id, label: s.name }))} value={assign.staffId} onChange={(e) => setAssign({ ...assign, staffId: e.target.value })} />
                  <Input aria-label="Follow up by" type="date" className="w-40" value={assign.dueOn} onChange={(e) => setAssign({ ...assign, dueOn: e.target.value })} />
                  <Button size="sm" disabled={act.isPending} onClick={() => void run('assign')}>
                    Assign
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAssign(null)}>
                    Cancel
                  </Button>
                </div>
              ) : null}
              {c.resolution ? (
                <p className="text-sm">
                  <span className="text-muted-foreground">Resolution: </span>
                  {c.resolution}
                </p>
              ) : null}
              <ol className="grid gap-1.5 border-l pl-3 text-sm">
                {c.notes.map((n) => (
                  <li key={n.id}>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(n.at.slice(0, 10))} · {n.byName}
                      {n.statusTo ? ` · ${n.statusFrom ? `${n.statusFrom} → ` : ''}${n.statusTo}` : ''}
                    </div>
                    <div className="whitespace-pre-wrap">{n.note}</div>
                  </li>
                ))}
              </ol>
              <div className="grid gap-1.5">
                <Label htmlFor="cd-note">Note</Label>
                <Textarea id="cd-note" rows={2} maxLength={2000} placeholder="Spoke to the parent; agreed …" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
            <DetailFooter className="flex-wrap gap-2 sm:justify-between">
              <div className="flex flex-wrap gap-1">
                {c.canEdit ? (
                  <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
                    <Pencil /> Edit
                  </Button>
                ) : null}
                {c.canHandle
                  ? channels.map((ch) => (
                      <Button key={ch} size="sm" variant="ghost" onClick={() => setMessaging(ch)}>
                        <MessageSquare /> {ch} parent
                      </Button>
                    ))
                  : null}
              </div>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" disabled={!note.trim() || act.isPending} onClick={() => void run('note')}>
                  Add note
                </Button>
                {ACTIONS.filter((a) => a.when.includes(c.status) && (a.handlerOnly ? c.canHandle : c.canAct)).map((a) => (
                  <Button key={a.action} size="sm" disabled={act.isPending || (a.needsNote && !note.trim())} title={a.needsNote && !note.trim() ? 'Write what was done in the note first' : undefined} onClick={() => void run(a.action)}>
                    {a.label}
                  </Button>
                ))}
              </div>
            </DetailFooter>
          </>
        )}
      </Detail>
      {editing && c ? <ComplaintFormDialog row={c} onClose={() => setEditing(false)} /> : null}
      {messaging && c ? (
        <SendMessageDialog
          title={`${messaging} to ${c.studentName}'s family`}
          channel={messaging}
          initialAudience={{ type: 'selected', studentIds: [c.studentId] }}
          selectedLabel={`${c.studentName}'s family`}
          initialBody={`Dear parent, this is about {name} ({class}). Please meet the class teacher at the earliest. - {school}`}
          onClose={() => setMessaging(null)}
        />
      ) : null}
    </>
  )
}
