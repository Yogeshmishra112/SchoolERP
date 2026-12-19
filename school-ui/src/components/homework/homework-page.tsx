'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BookPlus, ClipboardCheck, MessageSquare, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RowActions } from '@/components/shared/table-parts'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { AttachmentLinks, AttachmentPicker } from '@/components/communication/attachments'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { useSubjects } from '@/lib/api/academics'
import { errorMessage } from '@/lib/api/client'
import type { AttachmentMeta, Channel } from '@/lib/api/communication'
import { CHECK_STATUSES, useCheckSheet, useHomework, useHomeworkMutations, useHomeworkSummary, type CheckStatus, type HomeworkRow } from '@/lib/api/homework'
import { useApiScope } from '@/lib/api/scope'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { classLabel, fetchClasses, type ApiClass } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'

const today = () => new Date().toLocaleDateString('en-CA')
const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}
const CHECK_TONE: Record<CheckStatus, string> = { Done: 'bg-success/15 text-success border-success/40', Partly: 'bg-info/15 text-info border-info/40', 'Not done': 'bg-destructive/15 text-destructive border-destructive/40', Absent: 'bg-muted text-muted-foreground' }

function useClasses() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
}

export function HomeworkPage() {
  const { hasPermission } = useAuth()
  const classes = useClasses()
  const [tab, setTab] = useState('list')
  const [f, setF] = useState({ from: shift(today(), -7), to: shift(today(), 7), classId: '', section: '', subjectId: '', mine: false })
  const q = useHomework({ ...f, classId: f.classId || undefined, section: f.section || undefined, subjectId: f.subjectId || undefined })
  const subjects = useSubjects()
  const [editing, setEditing] = useState<HomeworkRow | 'new' | null>(null)
  const [checking, setChecking] = useState<HomeworkRow | null>(null)
  const [deleting, setDeleting] = useState<HomeworkRow | null>(null)
  const [notifying, setNotifying] = useState<{ row: HomeworkRow; channel: Channel } | null>(null)
  const { remove, notify } = useHomeworkMutations()
  const cls = (classes.data ?? []).find((c) => c.id === f.classId)
  const channels = (['SMS', 'WhatsApp'] as Channel[]).filter((c) => hasPermission(c === 'SMS' ? 'communication.sms' : 'communication.whatsapp'))
  const items = q.data?.items ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Homework" description="Set homework for a section and subject, check it student by student, and send it to families. Subject teachers and class teachers set it for their own sections.">
        <Button onClick={() => setEditing('new')}>
          <BookPlus /> Set homework
        </Button>
      </PageHeader>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="list">Homework</TabsTrigger>
          <TabsTrigger value="summary">Day summary</TabsTrigger>
        </TabsList>
        <TabsContent value="list" className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Set" value={items.length} icon={BookPlus} tone="primary" loading={q.isLoading} />
            <StatCard label="To check" value={items.filter((i) => i.toCheck).length} icon={ClipboardCheck} tone="warning" loading={q.isLoading} />
            <StatCard label="Checked" value={items.filter((i) => i.checked > 0).length} icon={ClipboardCheck} tone="success" loading={q.isLoading} />
            <StatCard label="Not done" value={items.reduce((a, i) => a + i.notDone, 0)} icon={ClipboardCheck} tone="danger" loading={q.isLoading} />
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1">
              <Label htmlFor="hw-from" className="text-xs">
                Set from
              </Label>
              <Input id="hw-from" type="date" className="w-40" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="hw-to" className="text-xs">
                to
              </Label>
              <Input id="hw-to" type="date" className="w-40" min={f.from} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
            </div>
            <NativeSelect
              aria-label="Class"
              className="w-40"
              placeholder="All classes"
              options={(classes.data ?? []).map((c) => ({ value: c.id, label: classLabel(c) }))}
              value={f.classId}
              onChange={(e) => setF({ ...f, classId: e.target.value, section: '' })}
            />
            {cls && cls.sections.length > 1 ? (
              <NativeSelect aria-label="Section" className="w-28" placeholder="All sections" options={cls.sections} value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} />
            ) : null}
            <NativeSelect
              aria-label="Subject"
              className="w-40"
              placeholder="All subjects"
              options={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
              value={f.subjectId}
              onChange={(e) => setF({ ...f, subjectId: e.target.value })}
            />
            <Button size="sm" variant={f.mine ? 'default' : 'outline'} onClick={() => setF({ ...f, mine: !f.mine })}>
              Mine only
            </Button>
          </div>
          <GlassPanel className="min-w-0 overflow-x-auto p-0">
            {q.isLoading ? (
              <div className="p-4">
                <Skeleton className="h-40" />
              </div>
            ) : q.error ? (
              <p className="p-4 text-sm text-destructive">{errorMessage(q.error)}</p>
            ) : !items.length ? (
              <EmptyState title="No homework" description="Nothing set in these dates. Use Set homework to add some." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Class</TableHead>
                    <TableHead>Homework</TableHead>
                    <TableHead>Set / due</TableHead>
                    <TableHead>Checked</TableHead>
                    <TableHead className="no-print">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((h) => (
                    <TableRow key={h.id} className="align-top">
                      <TableCell className="whitespace-nowrap">
                        <div className="font-medium">{h.classLabel}</div>
                        <div className="text-xs text-muted-foreground">{h.subjectName}</div>
                      </TableCell>
                      <TableCell className="max-w-md">
                        <div className="font-medium">{h.title}</div>
                        {h.details ? <div className="line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground">{h.details}</div> : null}
                        <div className="mt-1">
                          <AttachmentLinks files={h.attachments} />
                        </div>
                        <div className="text-xs text-muted-foreground">{h.teacher}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        <div>{formatDate(h.assignedOn)}</div>
                        <div className={cn(h.toCheck ? 'text-warning' : 'text-muted-foreground')}>due {formatDate(h.dueOn)}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {h.checked ? (
                          <div className="flex flex-wrap gap-1">
                            <StatusBadge tone="success">{h.done} done</StatusBadge>
                            {h.partly ? <StatusBadge tone="info">{h.partly} partly</StatusBadge> : null}
                            {h.notDone ? <StatusBadge tone="danger">{h.notDone} not done</StatusBadge> : null}
                          </div>
                        ) : h.toCheck ? (
                          <StatusBadge tone="warning">To check</StatusBadge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                        <div className="mt-0.5 text-muted-foreground">
                          {h.checked} of {h.students} students
                        </div>
                      </TableCell>
                      <TableCell className="no-print">
                        <RowActions
                          max={3}
                          actions={[
                            { label: 'Check', icon: ClipboardCheck, primary: true, hidden: !h.canEdit, onClick: () => setChecking(h) },
                            ...channels.map((c) => ({ label: `Send by ${c}`, icon: MessageSquare, onClick: () => setNotifying({ row: h, channel: c }) })),
                            { label: 'Edit', icon: Pencil, hidden: !h.canEdit, onClick: () => setEditing(h) },
                            { label: 'Delete', icon: Trash2, danger: true, hidden: !h.canEdit, onClick: () => setDeleting(h) },
                          ]}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </GlassPanel>
        </TabsContent>
        <TabsContent value="summary" className="mt-4">
          <SummaryTab />
        </TabsContent>
      </Tabs>
      {editing ? <HomeworkDialog row={editing === 'new' ? null : editing} classes={classes.data ?? []} onClose={() => setEditing(null)} /> : null}
      {checking ? <CheckDialog row={checking} onClose={() => setChecking(null)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this homework?"
        description={deleting ? `${deleting.subjectName} for ${deleting.classLabel}: “${deleting.title}”, with its checking.` : ''}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          try {
            await remove.mutateAsync(deleting!.id)
            toast.success('Homework deleted')
          } catch (e) {
            toast.error(errorMessage(e))
          }
          setDeleting(null)
        }}
      />
      <ConfirmDialog
        open={!!notifying}
        onOpenChange={(o) => !o && setNotifying(null)}
        title={notifying ? `Send by ${notifying.channel}?` : ''}
        description={notifying ? `Every family in ${notifying.row.classLabel} gets: “Homework for <name> (${notifying.row.classLabel}), ${notifying.row.subjectName}: ${notifying.row.title}. Due ${formatDate(notifying.row.dueOn)}.”` : ''}
        confirmLabel="Send"
        loading={notify.isPending}
        onConfirm={async () => {
          try {
            const b = await notify.mutateAsync({ id: notifying!.row.id, channel: notifying!.channel })
            if (b.notSent) toast.warning(`Saved ${b.total} messages, but no gateway is set up`)
            else toast.success(`Sent to ${b.sent}${b.failed ? `, ${b.failed} failed` : ''}`)
          } catch (e) {
            toast.error(errorMessage(e))
          }
          setNotifying(null)
        }}
      />
    </div>
  )
}

function SummaryTab() {
  const [date, setDate] = useState(today())
  const q = useHomeworkSummary(date)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="date" aria-label="Date" className="w-40" value={date} onChange={(e) => setDate(e.target.value)} />
        {q.data ? (
          <span className="text-sm text-muted-foreground">
            {q.data.created} subject{q.data.created === 1 ? '' : 's'} given homework · {q.data.notCreated} without
          </span>
        ) : null}
      </div>
      <GlassPanel className="min-w-0 overflow-x-auto p-0">
        {q.isLoading ? (
          <div className="p-4">
            <Skeleton className="h-40" />
          </div>
        ) : q.error ? (
          <p className="p-4 text-sm text-destructive">Could not load the day summary. {errorMessage(q.error)}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Section</TableHead>
                <TableHead className="text-right">Subjects</TableHead>
                <TableHead className="text-right">With homework</TableHead>
                <TableHead>Without</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(q.data?.rows ?? []).map((r) => (
                <TableRow key={r.classId + r.section}>
                  <TableCell className="whitespace-nowrap font-medium">{r.classLabel}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.subjects}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.created}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{r.missing.join(', ') || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
    </div>
  )
}

function HomeworkDialog({ row, classes, onClose }: { row: HomeworkRow | null; classes: ApiClass[]; onClose: () => void }) {
  const subjects = useSubjects()
  const [v, setV] = useState({
    classId: row?.classId ?? '',
    section: row?.section ?? '',
    subjectId: row?.subjectId ?? '',
    title: row?.title ?? '',
    details: row?.details ?? '',
    assignedOn: row?.assignedOn ?? today(),
    dueOn: row?.dueOn ?? shift(today(), 1),
  })
  const [files, setFiles] = useState<AttachmentMeta[]>(row?.attachments ?? [])
  const { save } = useHomeworkMutations()
  const cls = classes.find((c) => c.id === v.classId)
  const subs = (subjects.data ?? []).filter((s) => !v.classId || !s.classIds.length || s.classIds.includes(v.classId))
  const section = cls?.sections.length === 1 ? cls.sections[0]! : v.section

  async function submit() {
    try {
      await save.mutateAsync({ ...(row ? { id: row.id } : {}), ...v, section, details: v.details.trim() || null, attachmentIds: files.map((f) => f.id) })
      toast.success(row ? 'Homework updated' : 'Homework set')
      onClose()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{row ? 'Edit homework' : 'Set homework'}</DialogTitle>
          <DialogDescription>For one section and subject. Families can be told by SMS or WhatsApp from the list.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="hw-c">Class</Label>
            <NativeSelect id="hw-c" placeholder="—" options={classes.map((c) => ({ value: c.id, label: classLabel(c) }))} value={v.classId} onChange={(e) => setV({ ...v, classId: e.target.value, section: '' })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="hw-s">Section</Label>
            <NativeSelect id="hw-s" placeholder="—" options={cls?.sections ?? []} value={section} onChange={(e) => setV({ ...v, section: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="hw-sub">Subject</Label>
            <NativeSelect id="hw-sub" placeholder="—" options={subs.map((s) => ({ value: s.id, label: s.name }))} value={v.subjectId} onChange={(e) => setV({ ...v, subjectId: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-3">
            <Label htmlFor="hw-t">Homework</Label>
            <Input id="hw-t" maxLength={160} placeholder="Exercise 4.2, questions 1–10" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-3">
            <Label htmlFor="hw-d">Details (optional)</Label>
            <Textarea id="hw-d" rows={3} maxLength={3000} value={v.details} onChange={(e) => setV({ ...v, details: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="hw-on">Set on</Label>
            <Input id="hw-on" type="date" value={v.assignedOn} onChange={(e) => setV({ ...v, assignedOn: e.target.value, dueOn: e.target.value > v.dueOn ? e.target.value : v.dueOn })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="hw-due">Due on</Label>
            <Input id="hw-due" type="date" min={v.assignedOn} value={v.dueOn} onChange={(e) => setV({ ...v, dueOn: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-3">
            <Label>Worksheet or photo (optional)</Label>
            <AttachmentPicker value={files} onChange={setFiles} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!v.classId || !section || !v.subjectId || !v.title.trim() || save.isPending} onClick={() => void submit()}>
            {row ? 'Save' : 'Set homework'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CheckDialog({ row, onClose }: { row: HomeworkRow; onClose: () => void }) {
  const q = useCheckSheet(row.id)
  const [edits, setEdits] = useState<Record<string, CheckStatus | null>>({})
  const { saveChecks } = useHomeworkMutations()
  const students = q.data?.students ?? []
  const status = (id: string, saved: CheckStatus | null) => (id in edits ? edits[id]! : saved)

  async function save() {
    const rows = students.filter((s) => s.studentId in edits).map((s) => ({ studentId: s.studentId, status: edits[s.studentId]!, remark: s.remark }))
    if (!rows.length) return onClose()
    try {
      await saveChecks.mutateAsync({ id: row.id, rows })
      toast.success('Checking saved')
      onClose()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Check: {row.title}</DialogTitle>
          <DialogDescription>
            {row.classLabel} · {row.subjectName} · due {formatDate(row.dueOn)}. Click a status again to clear it.
          </DialogDescription>
        </DialogHeader>
        {q.isLoading ? (
          <Skeleton className="h-60" />
        ) : !students.length ? (
          <EmptyState title="No students" description="Nobody is enrolled in this section." />
        ) : (
          <>
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setEdits({ ...edits, ...Object.fromEntries(students.filter((s) => !status(s.studentId, s.status)).map((s) => [s.studentId, 'Done' as const])) })}>
                Unmarked → done
              </Button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto rounded-md border">
              <Table framed={false}>
                <TableBody>
                  {students.map((s) => {
                    const cur = status(s.studentId, s.status)
                    return (
                      <TableRow key={s.studentId}>
                        <TableCell className="w-10 text-xs text-muted-foreground tabular-nums">{s.rollNo ?? ''}</TableCell>
                        <TableCell>
                          {s.name}
                          <div className="text-xs text-muted-foreground">{s.admissionNo}</div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                            {CHECK_STATUSES.map((c) => (
                              <button
                                key={c}
                                type="button"
                                aria-pressed={cur === c}
                                className={cn('rounded-md border px-2 py-0.5 text-xs', cur === c ? CHECK_TONE[c] : 'hover:bg-muted')}
                                onClick={() => setEdits({ ...edits, [s.studentId]: cur === c ? null : c })}
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saveChecks.isPending} onClick={() => void save()}>
            Save checking
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
