'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Eye, Lock, Pencil, Plus, Trash2, UserCog, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { ApiError, errorMessage } from '@/lib/api/client'
import { useClassMutations, useClassOverview, type ClassOverview, type FeeHead } from '@/lib/api/classes'
import { monthLabel } from '@/lib/api/students'
import { StatusBadge } from '@/components/shared/status-badge'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

const STANDARD = ['Nursery', 'LKG', 'UKG', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']
const SECTION_RE = /^[A-Z0-9]{1,5}$/

/** School Management › Classes: the school's class and section master. */
export function ClassesPage() {
  const { hasPermission, session } = useAuth()
  const { data, isLoading, isError, error, refetch } = useClassOverview()
  const { remove } = useClassMutations()
  const [editing, setEditing] = useState<ClassOverview | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ClassOverview | null>(null)
  const [viewing, setViewing] = useState<ClassOverview | null>(null)

  if (!hasPermission('school.manage')) {
    return <EmptyState icon={Lock} title="No access" description="Classes are managed with the School Management permission." />
  }

  const items = data?.items ?? []
  const sections = items.flatMap((c) => c.sections)
  const noTeacher = sections.filter((s) => !s.classTeacher).length

  async function confirmDelete() {
    if (!deleting) return
    try {
      await remove.mutateAsync(deleting.id)
      toast.success(`${deleting.label} deleted.`)
      setDeleting(null)
    } catch (err) {
      toast.error(errorMessage(err))
      setDeleting(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <title>Classes · School AI</title>
      <PageHeader
        title="Classes"
        description={`Classes and sections are the same in every session. Student counts and class teachers are for session ${session ?? ''}.`}
      >
        {hasPermission('attendance.manage') ? (
          <Button variant="outline" render={<Link href="/attendance/class-teachers" />} nativeButton={false}>
            <UserCog data-icon="inline-start" /> Class teachers
          </Button>
        ) : null}
        <Button onClick={() => setEditing('new')}>
          <Plus data-icon="inline-start" /> Add Class
        </Button>
      </PageHeader>

      {data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Figure label="Classes" value={items.length} />
          <Figure label="Sections" value={sections.length} />
          <Figure label="Students this session" value={sections.reduce((n, s) => n + s.students, 0)} />
          <Figure label="Sections without class teacher" value={noTeacher} warn={noTeacher > 0} />
        </div>
      ) : null}

      <GlassPanel className="p-3 sm:p-4">
        {isLoading ? (
          <Skeleton className="h-96 w-full" />
        ) : isError || !data ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title="No classes yet" description="Add the classes your school runs, for example Nursery to 12th, with their sections." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Sections · students · class teacher</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">Fee structures</TableHead>
                <TableHead className="w-24 text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium whitespace-nowrap">{c.label}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {c.sections.map((s) => (
                        <span
                          key={s.name}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs',
                            s.classTeacher ? 'border-border/70' : 'border-warning/40 bg-warning/5',
                          )}
                        >
                          <span className="font-semibold">{s.name}</span>
                          <span className="tabular-nums text-muted-foreground">{s.students}</span>
                          <span className="text-muted-foreground">· {s.classTeacher?.name ?? 'no class teacher'}</span>
                        </span>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(c.students)}</TableCell>
                  <TableCell className="text-right">
                    {c.feeStructures === 0 ? (
                      <StatusBadge tone="warning">No fees set</StatusBadge>
                    ) : (
                      <span className="inline-flex items-center justify-end gap-1">
                        <span className="tabular-nums">{c.feeStructures}</span>
                        <Button variant="ghost" size="icon" className="size-7" aria-label={`View fee heads of ${c.label}`} title="View fee heads" onClick={() => setViewing(c)}>
                          <Eye />
                        </Button>
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${c.label}`} onClick={() => setEditing(c)}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${c.label}`} onClick={() => setDeleting(c)}>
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

      <FeeHeadsDialog target={viewing} onClose={() => setViewing(null)} />

      {editing ? <ClassDialog key={editing === 'new' ? 'new' : editing.id} target={editing} onClose={() => setEditing(null)} /> : null}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.label ?? ''}?`}
        description={
          deleting && (deleting.students > 0 || deleting.feeStructures > 0)
            ? `${deleting.label} has ${deleting.students} students and ${deleting.feeStructures} fee structures this session, so it cannot be deleted. Rename it instead if the name is wrong.`
            : 'Only a class with no students, registers or fee structures in any session can be deleted.'
        }
        confirmLabel="Delete class"
        destructive
        loading={remove.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

/** "Monthly", "Quarterly · Apr, Jul, Oct, Jan", "Once · Apr 2026". */
function chargedWhen(months: string[]) {
  const short = (m: string) => monthLabel(m).split(' ')[0]
  if (months.length >= 12) return 'Monthly'
  if (months.length === 1) return `Once · ${monthLabel(months[0]!)}`
  if (months.length === 0) return 'Once'
  const label = months.length === 4 ? 'Quarterly' : months.length === 2 ? 'Half-yearly' : `${months.length} times`
  return `${label} · ${months.map(short).join(', ')}`
}

/** The fee heads that bill one class this session, with what a General-category student pays. */
function FeeHeadsDialog({ target, onClose }: { target: ClassOverview | null; onClose: () => void }) {
  const heads: FeeHead[] = target?.feeHeads ?? []
  const total = heads.reduce((n, h) => n + h.sessionTotal, 0)
  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Fee heads · {target?.label}</DialogTitle>
          <DialogDescription>What this class is billed this session, at the General-category amount. Relaxation categories (OBC, SC, ST, EWS, Staff Ward) may pay less.</DialogDescription>
        </DialogHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fee head</TableHead>
              <TableHead>Charged</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Per session</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {heads.map((h) => (
              <TableRow key={h.id} className={cn(!h.active && 'opacity-60')}>
                <TableCell className="font-medium">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {h.name}
                    {h.optional ? <StatusBadge tone="info">Optional</StatusBadge> : null}
                    {!h.active ? <StatusBadge tone="neutral">Inactive</StatusBadge> : null}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{chargedWhen(h.months)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatINR(h.amount)}</TableCell>
                <TableCell className="text-right tabular-nums">{h.sessionTotal ? formatINR(h.sessionTotal) : '—'}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell colSpan={3} className="font-semibold">
                Total for a full session
              </TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{formatINR(total)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">Optional and inactive heads are left out of the total. A student who joins mid-session may be billed from their admission month.</p>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Figure({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <GlassPanel className="p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-xl font-semibold tabular-nums', warn && 'text-warning')}>{formatNumber(value)}</p>
    </GlassPanel>
  )
}

/** Add or edit a class. A section with students this session cannot be removed (the API checks too). */
function ClassDialog({ target, onClose }: { target: ClassOverview | 'new'; onClose: () => void }) {
  const isNew = target === 'new'
  const { create, update } = useClassMutations()
  const [name, setName] = useState(isNew ? '' : target.name)
  const [stream, setStream] = useState(isNew ? 'ALL' : target.stream)
  const [sections, setSections] = useState<string[]>(isNew ? ['A'] : target.sections.map((s) => s.name))
  const [draft, setDraft] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const busy = create.isPending || update.isPending
  const studentsIn = (s: string) => (isNew ? 0 : (target.sections.find((x) => x.name === s)?.students ?? 0))

  function addSection() {
    const s = draft.trim().toUpperCase()
    if (!s) return
    if (!SECTION_RE.test(s)) return setErrors({ sections: 'A section is 1 to 5 letters or digits, for example A or ROSE' })
    if (sections.includes(s)) return setErrors({ sections: `Section ${s} is already there` })
    setSections([...sections, s])
    setDraft('')
    setErrors({})
  }

  async function save() {
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Enter the class name'
    if (!stream.trim()) next.stream = 'Enter the stream, or ALL'
    if (sections.length === 0) next.sections = 'Add at least one section'
    setErrors(next)
    if (Object.keys(next).length) return
    const body = { name: name.trim(), stream: stream.trim(), sections }
    try {
      if (isNew) await create.mutateAsync(body)
      else await update.mutateAsync({ id: target.id, ...body })
      toast.success(isNew ? `${body.name}-${body.stream} added with section ${sections.join(', ')}.` : `${body.name}-${body.stream} saved.`)
      onClose()
    } catch (err) {
      const details = err instanceof ApiError ? (err.details ?? []) : []
      const mapped = Object.fromEntries(details.filter((d) => ['name', 'stream', 'sections'].includes(String(d.path))).map((d) => [String(d.path), d.message ?? 'Check this field']))
      setErrors(mapped)
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? 'Add class' : `Edit ${target.label}`}</DialogTitle>
          <DialogDescription>
            {isNew ? 'Standard classes (Nursery to 12th) sort in school order automatically.' : 'Changes apply to every session. Class teachers stay with their sections.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="class-name">Class name *</Label>
            <Input id="class-name" list="standard-classes" value={name} aria-invalid={!!errors.name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 4th" />
            <datalist id="standard-classes">
              {STANDARD.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            {errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="class-stream">Stream *</Label>
            <Input id="class-stream" value={stream} aria-invalid={!!errors.stream} onChange={(e) => setStream(e.target.value)} placeholder="ALL, Science, Commerce" />
            {errors.stream ? <p className="text-xs text-destructive">{errors.stream}</p> : null}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="class-section">Sections *</Label>
          <div className="flex flex-wrap gap-1.5">
            {sections.map((s) => {
              const n = studentsIn(s)
              return (
                <span key={s} className="inline-flex items-center gap-1 rounded-lg border border-border/70 px-2 py-0.5 text-sm">
                  <span className="font-semibold">{s}</span>
                  {n ? <span className="text-xs text-muted-foreground">{n} students</span> : null}
                  <button
                    type="button"
                    className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Remove section ${s}`}
                    title={n ? 'Move its students to another section first' : 'Remove section'}
                    disabled={n > 0}
                    onClick={() => setSections(sections.filter((x) => x !== s))}
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              )
            })}
          </div>
          <div className="flex gap-2">
            <Input
              id="class-section"
              value={draft}
              placeholder="New section, e.g. C"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addSection()
                }
              }}
            />
            <Button type="button" variant="outline" onClick={addSection}>
              Add
            </Button>
          </div>
          {errors.sections ? <p className="text-xs text-destructive">{errors.sections}</p> : null}
          <p className="text-xs text-muted-foreground">A section with students this session cannot be removed until they move to another section.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : isNew ? 'Add class' : 'Save changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
