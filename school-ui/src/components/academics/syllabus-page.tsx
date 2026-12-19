'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, ArrowDown, ArrowUp, BookOpenCheck, CheckCircle2, ClipboardList, Copy, Library, Pencil, Plus, Save, Trash2, UserRoundCog, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GridInput, RowActions } from '@/components/shared/table-parts'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import {
  monthLabel,
  useAcademicsMutations,
  useSubjects,
  useSyllabus,
  useTracker,
  type Chapter,
  type Subject,
  type TrackerRow,
} from '@/lib/api/academics'
import { sessionMonths } from '@/lib/api/fee-structures'
import { useApiScope } from '@/lib/api/scope'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { classLabel, fetchClasses, type ApiClass } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'
import { ErrorState } from '@/components/shared/error-state'

function useClasses() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
}

const progressHref = (r: { classId: string; section: string; subjectId: string }) => `/academics/syllabus/progress?classId=${r.classId}&section=${r.section}&subjectId=${r.subjectId}`

function ClassSelect({ classes, value, onChange, allLabel }: { classes: ApiClass[]; value: string; onChange: (id: string) => void; allLabel?: string }) {
  const cls = classes.find((c) => c.id === value)
  return (
    <NativeSelect
      className="w-44"
      aria-label="Class"
      options={classes.map(classLabel)}
      placeholder={allLabel ?? 'Pick a class'}
      value={cls ? classLabel(cls) : ''}
      onChange={(e) => onChange(classes.find((c) => classLabel(c) === e.target.value)?.id ?? '')}
    />
  )
}

function Bar({ percent, behind }: { percent: number; behind?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
        <span className={cn('block h-full rounded-full', behind ? 'bg-warning' : 'bg-primary')} style={{ width: `${percent}%` }} />
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">{percent}%</span>
    </span>
  )
}

function statusOf(r: TrackerRow) {
  if (!r.total) return <StatusBadge tone="neutral">No plan yet</StatusBadge>
  if (r.completed === r.total) return <StatusBadge tone="success">Completed</StatusBadge>
  if (r.behind > 0) return <StatusBadge tone="warning">{r.behind} behind</StatusBadge>
  if (!r.completed && !r.inProgress) return <StatusBadge tone="neutral">Not started</StatusBadge>
  return <StatusBadge tone="info">On track</StatusBadge>
}

// ---- tracker (principal) and my subjects (teacher) ----------------------------------------------

function TrackerTable({ rows, showTeacher = true }: { rows: TrackerRow[]; showTeacher?: boolean }) {
  const router = useRouter()
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Class</TableHead>
          <TableHead>Subject</TableHead>
          {showTeacher ? <TableHead>Teacher</TableHead> : null}
          <TableHead>Chapters done</TableHead>
          <TableHead>Should be done by now</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Last update</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={`${r.classId}-${r.section}-${r.subjectId}`} className="cursor-pointer hover:bg-muted/40" onClick={() => router.push(progressHref(r))}>
            <TableCell className="font-medium">
              {r.classLabel} {r.section}
            </TableCell>
            <TableCell>{r.subject}</TableCell>
            {showTeacher ? <TableCell>{r.teacher ?? <span className="text-warning">Not assigned</span>}</TableCell> : null}
            <TableCell>
              <span className="flex flex-col gap-0.5">
                <span className="tabular-nums">
                  {r.completed} / {r.total}
                  {r.inProgress ? <span className="text-xs text-muted-foreground"> · {r.inProgress} going on</span> : null}
                </span>
                <Bar percent={r.percent} behind={r.behind > 0} />
              </span>
            </TableCell>
            <TableCell className="tabular-nums">{r.expected}</TableCell>
            <TableCell>{statusOf(r)}</TableCell>
            <TableCell className="text-xs text-muted-foreground">{r.lastUpdate ? formatDate(r.lastUpdate.slice(0, 10)) : '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Tracker({ classes }: { classes: ApiClass[] }) {
  const [classId, setClassId] = useState('')
  const [onlyBehind, setOnlyBehind] = useState(false)
  const t = useTracker({ classId })
  const rows = (t.data?.rows ?? []).filter((r) => !onlyBehind || r.behind > 0)
  const all = t.data?.rows ?? []
  const done = all.reduce((a, r) => a + r.completed, 0)
  const total = all.reduce((a, r) => a + r.total, 0)
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Syllabus completed" value={`${total ? Math.round((done / total) * 100) : 0}%`} hint={`${done} of ${total} chapters, all sections`} icon={BookOpenCheck} tone="primary" loading={t.isLoading} />
        <StatCard label="Behind plan" value={all.filter((r) => r.behind > 0).length} hint="Class-subjects with chapters overdue" icon={AlertTriangle} tone="warning" loading={t.isLoading} />
        <StatCard label="On track or done" value={all.filter((r) => r.behind === 0).length} icon={CheckCircle2} tone="success" loading={t.isLoading} />
        <StatCard label="No teacher assigned" value={all.filter((r) => !r.teacher).length} hint="Set them in Subject teachers" icon={UserRoundCog} tone="neutral" loading={t.isLoading} />
      </div>
      <GlassPanel className="grid gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <ClassSelect classes={classes} value={classId} onChange={setClassId} allLabel="All classes" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={onlyBehind} onChange={(e) => setOnlyBehind(e.target.checked)} /> Only behind plan
          </label>
          <span className="ml-auto text-xs text-muted-foreground">&quot;Should be done by now&quot; counts chapters whose target month is {monthLabel(t.data?.thisMonth ?? null)} or earlier.</span>
        </div>
        {t.isLoading ? (
          <Skeleton className="h-48" />
        ) : t.isError ? (
          <ErrorState description={errorMessage(t.error)} onRetry={() => void t.refetch()} />
        ) : !all.length ? (
          <EmptyState icon={Library} title="No syllabus yet" description="Add chapters class by class in the Syllabus plan tab. Every section of that class then shows up here." />
        ) : !rows.length ? (
          <EmptyState title="Nothing behind plan" description="Every class-subject has finished the chapters due by this month." />
        ) : (
          <TrackerTable rows={rows} />
        )}
      </GlassPanel>
    </div>
  )
}

function MySubjects() {
  const t = useTracker({ mine: true })
  const rows = t.data?.rows ?? []
  if (t.isLoading) return <Skeleton className="h-48" />
  if (t.isError) return <ErrorState description={errorMessage(t.error)} onRetry={() => void t.refetch()} />
  if (!rows.length) {
    return <EmptyState icon={ClipboardList} title="No subjects assigned to you" description="The admin or principal assigns your subjects in Academics › Time Table › Subject allocation. Your classes appear here after that." />
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => (
        <Link key={`${r.classId}-${r.section}-${r.subjectId}`} href={progressHref(r)}>
          <GlassPanel className="grid gap-2 p-4 transition-colors hover:ring-1 hover:ring-primary/30">
            <div className="flex items-start justify-between gap-2">
              <span>
                <span className="block font-semibold">{r.subject}</span>
                <span className="text-sm text-muted-foreground">
                  {r.classLabel} {r.section}
                </span>
              </span>
              {statusOf(r)}
            </div>
            <Bar percent={r.percent} behind={r.behind > 0} />
            <span className="text-xs text-muted-foreground">
              {r.total
                ? `${r.completed} of ${r.total} chapters done${r.inProgress ? `, ${r.inProgress} going on` : ''} · ${r.expected} due by now`
                : 'No chapters yet: the admin or principal adds them in Syllabus plan.'}
            </span>
            <span className="text-sm font-medium text-primary">{r.total ? 'Update chapters →' : 'Open →'}</span>
          </GlassPanel>
        </Link>
      ))}
    </div>
  )
}

// ---- syllabus plan (editor) ---------------------------------------------------------------------

type Draft = Chapter & { key: string }
let keySeq = 0
const nextKey = () => `k${++keySeq}`

function PlanEditor({ classes }: { classes: ApiClass[] }) {
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)
  const months = sessionMonths(session?.startDate, session?.endDate)
  const subjects = useSubjects()
  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const classSubjects = (subjects.data ?? []).filter((s) => !s.classIds.length || s.classIds.includes(classId))
  const subject = classSubjects.find((s) => s.id === subjectId)
  const saved = useSyllabus(classId, subject ? subjectId : '')
  const [draft, setDraft] = useState<Draft[] | null>(null)
  const [paste, setPaste] = useState(false)
  const [copying, setCopying] = useState(false)
  const { saveSyllabus } = useAcademicsMutations()

  const rows: Draft[] = draft ?? (saved.data ?? []).map((c) => ({ ...c, key: c.id ?? nextKey() }))
  const dirty = draft !== null
  const edit = (fn: (r: Draft[]) => Draft[]) => setDraft(fn(rows.map((r) => ({ ...r }))))
  const set = (i: number, patch: Partial<Draft>) => edit((r) => (Object.assign(r[i]!, patch), r))
  const lastUnit = rows.at(-1)

  function addChapter(newUnit: boolean) {
    const unitNo = newUnit ? (lastUnit?.unitNo ?? 0) + 1 : (lastUnit?.unitNo ?? 1)
    const unitName = newUnit || !lastUnit ? '' : lastUnit.unitName
    edit((r) => [...r, { key: nextKey(), unitNo, unitName, name: '', topics: [], periods: null, targetMonth: null }])
  }

  function move(i: number, by: number) {
    edit((r) => {
      const j = i + by
      if (j < 0 || j >= r.length) return r
      ;[r[i], r[j]] = [r[j]!, r[i]!]
      return r
    })
  }

  async function save() {
    const bad = rows.findIndex((r) => !r.name.trim() || !r.unitName.trim())
    if (bad >= 0) return toast.error(`Row ${bad + 1}: fill the unit name and the chapter name`)
    try {
      await saveSyllabus.mutateAsync({
        classId,
        subjectId,
        chapters: rows.map((c) => ({ id: c.id, unitNo: c.unitNo, unitName: c.unitName.trim(), name: c.name.trim(), topics: c.topics, periods: c.periods, targetMonth: c.targetMonth })),
      })
      setDraft(null)
      toast.success(`${subject?.name} syllabus saved: ${rows.length} chapter${rows.length === 1 ? '' : 's'}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="grid gap-4 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label>Class</Label>
          <ClassSelect classes={classes} value={classId} onChange={(id) => (setClassId(id), setSubjectId(''), setDraft(null))} />
        </div>
        <div className="grid gap-1.5">
          <Label>Subject</Label>
          <NativeSelect
            className="w-44"
            aria-label="Subject"
            options={classSubjects.map((s) => s.name)}
            placeholder="Pick a subject"
            disabled={!classId}
            value={subject?.name ?? ''}
            onChange={(e) => (setSubjectId(classSubjects.find((s) => s.name === e.target.value)?.id ?? ''), setDraft(null))}
          />
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCopying(true)}>
            <Copy /> Copy from last session
          </Button>
          {subject ? (
            <>
              <Button variant="outline" onClick={() => setPaste(true)}>
                <ClipboardList /> Paste chapter list
              </Button>
              {dirty ? (
                <Button variant="ghost" onClick={() => setDraft(null)}>
                  Undo changes
                </Button>
              ) : null}
              <Button disabled={!dirty || saveSyllabus.isPending} onClick={() => void save()}>
                <Save /> Save syllabus
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {!subject ? (
        <EmptyState
          icon={Library}
          title="Pick a class and a subject"
          description="Write the chapters in teaching order, grouped into units. A target month tells the tracker when each chapter should be finished. All sections of the class share this plan."
        />
      ) : saved.isLoading ? (
        <Skeleton className="h-48" />
      ) : saved.isError ? (
        <ErrorState description={errorMessage(saved.error)} onRetry={() => void saved.refetch()} />
      ) : (
        <>
          {rows.length ? (
            <Table className="min-w-[56rem]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10">#</TableHead>
                  <TableHead className="w-16">Unit</TableHead>
                  <TableHead className="min-w-40">Unit name</TableHead>
                  <TableHead className="min-w-56">Chapter</TableHead>
                  <TableHead className="min-w-48">Topics (comma separated)</TableHead>
                  <TableHead className="w-20 min-w-20">Periods</TableHead>
                  <TableHead className="min-w-32">Finish by</TableHead>
                  <TableHead className="w-28">Order</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => {
                  const started = r.sectionsStarted?.length ?? 0
                  return (
                    <TableRow key={r.key} className="align-top">
                      <TableCell className="text-xs text-muted-foreground tabular-nums">{i + 1}</TableCell>
                      <TableCell>
                        <GridInput inputMode="numeric" aria-label="Unit number" value={r.unitNo} onChange={(e) => set(i, { unitNo: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })} />
                      </TableCell>
                      <TableCell>
                        <GridInput aria-label="Unit name" placeholder="e.g. Number System" value={r.unitName} onChange={(e) => set(i, { unitName: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <GridInput aria-label="Chapter name" placeholder="e.g. Rational Numbers" value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
                        {started ? <span className="text-xs text-muted-foreground">Started in {r.sectionsStarted!.join(', ')}</span> : null}
                      </TableCell>
                      <TableCell>
                        <GridInput
                          
                          aria-label="Topics"
                          value={r.topics.join(', ')}
                          onChange={(e) =>
                            set(i, {
                              topics: e.target.value
                                .split(',')
                                .map((t) => t.trimStart())
                                .filter((t, k, a) => t || k === a.length - 1),
                            })
                          }
                          onBlur={() => set(i, { topics: r.topics.map((t) => t.trim()).filter(Boolean) })}
                        />
                      </TableCell>
                      <TableCell>
                        <GridInput
                          
                          inputMode="numeric"
                          aria-label="Periods"
                          value={r.periods ?? ''}
                          onChange={(e) => set(i, { periods: e.target.value ? Number(e.target.value.replace(/\D/g, '').slice(0, 3)) : null })}
                        />
                      </TableCell>
                      <TableCell>
                        <NativeSelect bare
                          aria-label="Finish by"
                          options={months.map(monthLabel)}
                          placeholder="—"
                          value={r.targetMonth ? monthLabel(r.targetMonth) : ''}
                          onChange={(e) => set(i, { targetMonth: months.find((m) => monthLabel(m) === e.target.value) ?? null })}
                        />
                      </TableCell>
                      <TableCell>
                        <span className="flex">
                          <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                            <ArrowUp />
                          </Button>
                          <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                            <ArrowDown />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Remove chapter"
                            disabled={started > 0}
                            title={started ? 'Already being taught: rename it instead' : undefined}
                            onClick={() => edit((x) => x.filter((_, k) => k !== i))}
                          >
                            <Trash2 />
                          </Button>
                        </span>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          ) : (
            <EmptyState icon={Library} title={`No chapters for ${subject.name} yet`} description="Add them one by one, paste a list from the textbook's contents page, or copy last session's plan." />
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => addChapter(false)}>
              <Plus /> Add chapter{lastUnit ? ` to unit ${lastUnit.unitNo}` : ''}
            </Button>
            <Button variant="outline" size="sm" onClick={() => addChapter(true)}>
              <Plus /> Add new unit
            </Button>
            {rows.length ? (
              <span className="self-center text-xs text-muted-foreground">
                {new Set(rows.map((r) => r.unitNo)).size} units · {rows.length} chapters · {rows.reduce((a, r) => a + (r.periods ?? 0), 0)} periods planned
              </span>
            ) : null}
          </div>
        </>
      )}
      {paste ? (
        <PasteDialog
          onClose={() => setPaste(false)}
          onAdd={(list) => {
            edit((r) => [...r, ...list.map((c) => ({ ...c, key: nextKey() }))])
            setPaste(false)
          }}
          startUnit={(lastUnit?.unitNo ?? 0) + 1}
        />
      ) : null}
      {copying ? <CopyDialog classId={classId} classes={classes} onClose={() => setCopying(false)} /> : null}
    </GlassPanel>
  )
}

/** One line per chapter; a line starting with "Unit" (or "#") starts a new unit. */
function PasteDialog({ onClose, onAdd, startUnit }: { onClose: () => void; onAdd: (c: Chapter[]) => void; startUnit: number }) {
  const [text, setText] = useState('')
  const parsed = useMemo(() => {
    const out: Chapter[] = []
    let unitNo = startUnit - 1
    let unitName = ''
    for (const raw of text.split('\n')) {
      const line = raw.trim()
      if (!line) continue
      const unit = line.match(/^(?:unit\s*\d*\s*[:.-]?|#)\s*(.*)$/i)
      if (unit) {
        unitNo++
        unitName = unit[1]!.trim() || `Unit ${unitNo}`
        continue
      }
      if (!unitName) {
        unitNo++
        unitName = `Unit ${unitNo}`
      }
      out.push({ unitNo, unitName, name: line.replace(/^\d+[.)]\s*/, '').slice(0, 160), topics: [], periods: null, targetMonth: null })
    }
    return out
  }, [text, startUnit])
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Paste chapter list</DialogTitle>
          <DialogDescription>One chapter per line, as in the textbook&apos;s contents. A line starting with &quot;Unit&quot; starts a new unit. Numbers like &quot;1.&quot; are removed.</DialogDescription>
        </DialogHeader>
        <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Unit 1: Number System\n1. Rational Numbers\n2. Powers and Exponents\nUnit 2: Algebra\n3. Algebraic Expressions'} />
        <p className="text-xs text-muted-foreground">
          {parsed.length} chapter{parsed.length === 1 ? '' : 's'} in {new Set(parsed.map((p) => p.unitNo)).size} unit(s). Add periods and finish-by months after.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={!parsed.length} onClick={() => onAdd(parsed)}>
            <Plus /> Add {parsed.length} chapters
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CopyDialog({ classId, classes, onClose }: { classId: string; classes: ApiClass[]; onClose: () => void }) {
  const { sessions, sessionId } = useAuth()
  const others = sessions.filter((s) => s.id !== sessionId)
  const [from, setFrom] = useState(others[0]?.id ?? '')
  const [onlyClass, setOnlyClass] = useState(!!classId)
  const { copySyllabus } = useAcademicsMutations()
  const cls = classes.find((c) => c.id === classId)
  async function run() {
    try {
      const r = await copySyllabus.mutateAsync({ fromSessionId: from, classId: onlyClass ? classId : undefined })
      toast.success(r.chapters ? `Copied ${r.chapters} chapters (${r.subjects} class-subjects) from ${r.from}. Target months moved to this session.` : `Nothing to copy: ${r.from} has no syllabus for subjects that are still empty here.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Copy syllabus from another session</DialogTitle>
          <DialogDescription>Only class-subjects with no chapters in this session are filled, so nothing you already wrote is replaced. Progress is not copied.</DialogDescription>
        </DialogHeader>
        {others.length ? (
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label>Copy from</Label>
              <NativeSelect options={others.map((s) => s.name)} value={others.find((s) => s.id === from)?.name ?? ''} onChange={(e) => setFrom(others.find((s) => s.name === e.target.value)?.id ?? '')} />
            </div>
            {cls ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={onlyClass} onChange={(e) => setOnlyClass(e.target.checked)} /> Only {classLabel(cls)}
              </label>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">This school has only one session.</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={!from || copySyllabus.isPending} onClick={() => void run()}>
            <Copy /> Copy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- subject teachers ---------------------------------------------------------------------------

/** Subject teachers are set in Time Table › Subject allocation (teacher-wise or class-wise, with periods a week). */
function SubjectTeachersMoved() {
  return (
    <GlassPanel className="p-4">
      <EmptyState
        icon={Users}
        title="Subject teachers are now in Subject allocation"
        description="Set who teaches each subject in each section, and how many periods a week, from one place: teacher by teacher or class by class. The timetable, syllabus progress and marks entry all use it."
        action={
          <Button nativeButton={false} render={<Link href="/academics/timetable?tab=allocation" />}>
            Open Subject allocation
          </Button>
        }
      />
    </GlassPanel>
  )
}

// ---- subjects master ----------------------------------------------------------------------------

function SubjectDialog({ subject, classes, onClose }: { subject: Subject | null; classes: ApiClass[]; onClose: () => void }) {
  const [v, setV] = useState({ name: subject?.name ?? '', code: subject?.code ?? '', type: subject?.type ?? 'Theory', classIds: subject?.classIds ?? [] })
  const { createSubject, updateSubject } = useAcademicsMutations()
  async function save() {
    try {
      const body = { name: v.name.trim(), code: v.code.trim() || null, type: v.type as Subject['type'], classIds: v.classIds }
      if (subject) await updateSubject.mutateAsync({ id: subject.id, ...body })
      else await createSubject.mutateAsync(body)
      toast.success(`Subject ${body.name} saved.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const toggle = (id: string) => setV((x) => ({ ...x, classIds: x.classIds.includes(id) ? x.classIds.filter((c) => c !== id) : [...x.classIds, id] }))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{subject ? `Edit ${subject.name}` : 'Add subject'}</DialogTitle>
          <DialogDescription>Tick the classes that study it. No class ticked means every class.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Name *</Label>
            <Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label>Code</Label>
            <Input value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label>Type</Label>
            <NativeSelect options={['Theory', 'Practical', 'Both']} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as Subject['type'] })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-3">
            <Label>Classes</Label>
            <div className="flex flex-wrap gap-1.5">
              {classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggle(c.id)}
                  className={cn('rounded-full border px-2.5 py-0.5 text-xs', v.classIds.includes(c.id) ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground')}
                >
                  {classLabel(c)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={!v.name.trim() || createSubject.isPending || updateSubject.isPending} onClick={() => void save()}>
            <Save /> Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Subjects({ classes }: { classes: ApiClass[] }) {
  const subjects = useSubjects()
  const [editing, setEditing] = useState<Subject | null | 'new'>(null)
  const [removing, setRemoving] = useState<Subject | null>(null)
  const { removeSubject } = useAcademicsMutations()
  const names = (ids: string[]) => (ids.length ? classes.filter((c) => ids.includes(c.id)).map(classLabel) : ['All classes'])
  return (
    <GlassPanel className="grid gap-4 p-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')}>
          <Plus /> Add subject
        </Button>
      </div>
      {subjects.isLoading ? (
        <Skeleton className="h-48" />
      ) : subjects.isError ? (
        <ErrorState description={errorMessage(subjects.error)} onRetry={() => void subjects.refetch()} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Subject</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Classes</TableHead>
              <TableHead className="no-print">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(subjects.data ?? []).map((s) => (
              <TableRow key={s.id} className="align-top">
                <TableCell className="font-medium">
                  {s.name}
                  {s.code ? <span className="ml-1 text-xs text-muted-foreground">{s.code}</span> : null}
                </TableCell>
                <TableCell>{s.type}</TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1">
                    {names(s.classIds).map((n) => (
                      <span key={n} className="rounded bg-muted px-1.5 py-0.5 text-xs">
                        {n}
                      </span>
                    ))}
                  </span>
                </TableCell>
                <TableCell className="no-print">
                  <RowActions actions={[{ label: 'Edit', icon: Pencil, onClick: () => setEditing(s) }, { label: 'Delete', icon: Trash2, danger: true, onClick: () => setRemoving(s) }]} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {editing ? <SubjectDialog subject={editing === 'new' ? null : editing} classes={classes} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Delete ${removing?.name}?`}
        description="Refused when it already has a syllabus or subject teachers."
        confirmLabel="Delete"
        destructive
        loading={removeSubject.isPending}
        onConfirm={async () => {
          try {
            await removeSubject.mutateAsync(removing!.id)
            toast.success(`${removing!.name} deleted.`)
            setRemoving(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </GlassPanel>
  )
}

// ---- page ---------------------------------------------------------------------------------------

export function SyllabusPage() {
  const router = useRouter()
  const params = useSearchParams()
  const { hasPermission } = useAuth()
  const manage = hasPermission('academics.manage')
  const tab = params.get('tab') ?? (manage ? 'tracker' : 'mine')
  const classes = useClasses()
  const list = classes.data ?? []
  return (
    <div className="grid gap-5">
      <PageHeader
        title="Syllabus"
        description={manage ? 'Plan each class’s chapters subject by subject, assign subject teachers, and see how far every section has got.' : 'Your subjects and how far each section has got. Mark chapters as you teach them.'}
      />
      <Tabs value={tab} onValueChange={(v) => router.replace(`?tab=${v}`, { scroll: false })}>
        <TabsList>
          <TabsTrigger value="mine">My subjects</TabsTrigger>
          {manage ? (
            <>
              <TabsTrigger value="tracker">Tracker</TabsTrigger>
              <TabsTrigger value="plan">Syllabus plan</TabsTrigger>
              <TabsTrigger value="teachers">Subject teachers</TabsTrigger>
              <TabsTrigger value="subjects">Subjects</TabsTrigger>
            </>
          ) : null}
        </TabsList>
        {classes.isLoading ? (
          <Skeleton className="mt-4 h-64" />
        ) : classes.isError ? (
          <ErrorState description={errorMessage(classes.error)} onRetry={() => void classes.refetch()} />
        ) : (
          <>
            <TabsContent value="mine" className="mt-4">
              <MySubjects />
            </TabsContent>
            {manage ? (
              <>
                <TabsContent value="tracker" className="mt-4">
                  <Tracker classes={list} />
                </TabsContent>
                <TabsContent value="plan" className="mt-4">
                  <PlanEditor classes={list} />
                </TabsContent>
                <TabsContent value="teachers" className="mt-4">
                  <SubjectTeachersMoved />
                </TabsContent>
                <TabsContent value="subjects" className="mt-4">
                  <Subjects classes={list} />
                </TabsContent>
              </>
            ) : null}
          </>
        )}
      </Tabs>
    </div>
  )
}
