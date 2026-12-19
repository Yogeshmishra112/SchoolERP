'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { ClipboardPen, FileSpreadsheet, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GridInput } from '@/components/shared/table-parts'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { useSubjects } from '@/lib/api/academics'
import { errorMessage } from '@/lib/api/client'
import {
  EXAM_KINDS,
  STATUS_LABEL,
  STATUS_TONE,
  useExamMutations,
  useExams,
  useExamSettings,
  useMyPapers,
  type ExamDetail,
  type ExamInput,
  type ExamKind,
  type GradeBand,
  type PaperInput,
} from '@/lib/api/exams'
import { useApiScope } from '@/lib/api/scope'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { classLabel, fetchClasses, type ApiClass } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'
import { ErrorState } from '@/components/shared/error-state'

export function useClassList() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
}

export function ClassSelect({ classes, value, onChange, allLabel, className }: { classes: ApiClass[]; value: string; onChange: (id: string) => void; allLabel?: string; className?: string }) {
  const cls = classes.find((c) => c.id === value)
  return (
    <NativeSelect
      className={className ?? 'w-44'}
      aria-label="Class"
      options={classes.map(classLabel)}
      placeholder={allLabel ?? 'Pick a class'}
      value={cls ? classLabel(cls) : ''}
      onChange={(e) => onChange(classes.find((c) => classLabel(c) === e.target.value)?.id ?? '')}
    />
  )
}

export function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
        <span className={cn('block h-full rounded-full', pct === 100 ? 'bg-success' : 'bg-primary')} style={{ width: `${pct}%` }} />
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">
        {done}/{total}
      </span>
    </span>
  )
}

const dateRange = (a: string | null, b: string | null) => (a ? `${formatDate(a)}${b && b !== a ? ` – ${formatDate(b)}` : ''}` : '—')

// ---- exam list ----------------------------------------------------------------------------------

function ExamList({ classes, manage }: { classes: ApiClass[]; manage: boolean }) {
  const router = useRouter()
  const [classId, setClassId] = useState('')
  const [creating, setCreating] = useState(false)
  const exams = useExams(classId)
  const rows = exams.data ?? []
  return (
    <GlassPanel className="grid gap-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <ClassSelect classes={classes} value={classId} onChange={setClassId} allLabel="All classes" />
        {manage ? (
          <Button className="ml-auto" onClick={() => setCreating(true)}>
            <Plus /> Create exam
          </Button>
        ) : null}
      </div>
      {exams.isLoading ? (
        <Skeleton className="h-48" />
      ) : exams.isError ? (
        <ErrorState description={errorMessage(exams.error)} onRetry={() => void exams.refetch()} />
      ) : !rows.length ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No exams yet"
          description="Create an exam for a class: pick its sections and subjects with maximum marks. Then open marks entry, so subject teachers can fill in marks, lock it, and publish the result."
          action={
            manage ? (
              <Button onClick={() => setCreating(true)}>
                <Plus /> Create exam
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Exam</TableHead>
              <TableHead>Class</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead>Subjects</TableHead>
              <TableHead>In final result</TableHead>
              <TableHead>Marks entered</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((e) => (
              <TableRow key={e.id} className="cursor-pointer hover:bg-muted/40" onClick={() => router.push(`/exams/exam?id=${e.id}`)}>
                <TableCell>
                  <span className="font-medium">{e.name}</span>
                  <span className="block text-xs text-muted-foreground">{e.kind}</span>
                </TableCell>
                <TableCell>
                  {e.classLabel} <span className="text-xs text-muted-foreground">{e.sections.join(', ')}</span>
                </TableCell>
                <TableCell className="text-xs">{dateRange(e.startDate, e.endDate)}</TableCell>
                <TableCell className="tabular-nums">{e.papers}</TableCell>
                <TableCell className="tabular-nums">{e.weight ? `${e.weight}%` : <span className="text-muted-foreground">No</span>}</TableCell>
                <TableCell>
                  <Progress done={e.marksEntered} total={e.marksExpected} />
                </TableCell>
                <TableCell>
                  <StatusBadge tone={STATUS_TONE[e.status]}>{STATUS_LABEL[e.status]}</StatusBadge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {creating ? <ExamDialog classes={classes} defaultClassId={classId} onClose={() => setCreating(false)} onSaved={(id) => router.push(`/exams/exam?id=${id}`)} /> : null}
    </GlassPanel>
  )
}

// ---- create / edit ------------------------------------------------------------------------------

type PaperDraft = { on: boolean; maxTheory: string; maxPractical: string; passMarks: string; examDate: string }

export function ExamDialog({
  classes,
  exam,
  defaultClassId,
  onClose,
  onSaved,
}: {
  classes: ApiClass[]
  exam?: ExamDetail
  defaultClassId?: string
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const subjects = useSubjects()
  const { create, update } = useExamMutations()
  const [v, setV] = useState({
    name: exam?.name ?? '',
    kind: (exam?.kind ?? 'Unit Test') as ExamKind,
    classId: exam?.classId ?? defaultClassId ?? '',
    sections: exam?.sections ?? classes.find((c) => c.id === defaultClassId)?.sections ?? [],
    startDate: exam?.startDate ?? '',
    endDate: exam?.endDate ?? '',
    weight: String(exam?.weight ?? 0),
    note: exam?.note ?? '',
  })
  const [papers, setPapers] = useState<Record<string, PaperDraft>>(() =>
    Object.fromEntries(
      (exam?.subjects ?? []).map((s) => [
        s.subjectId,
        { on: true, maxTheory: String(s.maxTheory), maxPractical: String(s.maxPractical || ''), passMarks: s.passMarks == null ? '' : String(s.passMarks), examDate: s.examDate ?? '' },
      ]),
    ),
  )
  const [all, setAll] = useState({ maxTheory: '100', maxPractical: '' })
  const cls = classes.find((c) => c.id === v.classId)
  const classSubjects = (subjects.data ?? []).filter((s) => !s.classIds.length || s.classIds.includes(v.classId))
  const paper = (id: string): PaperDraft => papers[id] ?? { on: !exam, maxTheory: all.maxTheory, maxPractical: all.maxPractical, passMarks: '', examDate: '' }
  const setPaper = (id: string, patch: Partial<PaperDraft>) => setPapers((p) => ({ ...p, [id]: { ...paper(id), ...patch } }))
  const num = (s: string) => (s.trim() === '' ? null : Number(s))

  function pickClass(id: string) {
    setV((x) => ({ ...x, classId: id, sections: classes.find((c) => c.id === id)?.sections ?? [] }))
    setPapers({})
  }

  function applyAll() {
    setPapers((p) => Object.fromEntries(classSubjects.map((s) => [s.id, { ...paper(s.id), ...p[s.id], maxTheory: all.maxTheory, maxPractical: all.maxPractical }])))
  }

  async function save() {
    const chosen = classSubjects.filter((s) => paper(s.id).on)
    if (!v.name.trim()) return toast.error('Give the exam a name')
    if (!v.classId || !v.sections.length) return toast.error('Pick the class and at least one section')
    if (!chosen.length) return toast.error('Tick at least one subject')
    const subjectsIn: PaperInput[] = chosen.map((s) => {
      const p = paper(s.id)
      return { subjectId: s.id, maxTheory: num(p.maxTheory) ?? 0, maxPractical: num(p.maxPractical) ?? 0, passMarks: num(p.passMarks), examDate: p.examDate || null }
    })
    const bad = subjectsIn.find((p) => p.maxTheory + p.maxPractical <= 0)
    if (bad) return toast.error(`${classSubjects.find((s) => s.id === bad.subjectId)?.name}: give maximum marks`)
    const body: ExamInput = {
      name: v.name.trim(),
      kind: v.kind,
      classId: v.classId,
      sections: v.sections,
      startDate: v.startDate || null,
      endDate: v.endDate || null,
      weight: Number(v.weight) || 0,
      note: v.note.trim() || null,
      subjects: subjectsIn,
    }
    try {
      const r = exam ? await update.mutateAsync({ id: exam.id, ...body }) : await create.mutateAsync(body)
      toast.success(exam ? 'Exam saved.' : `${r.name} created for ${r.classLabel}. Open marks entry when teachers should start.`)
      onClose()
      onSaved?.(r.id)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{exam ? `Edit ${exam.name}` : 'Create exam'}</DialogTitle>
          <DialogDescription>One exam per class. Its sections share the subjects and maximum marks. Pass marks left blank use the session&apos;s pass percentage.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="grid gap-1.5">
            <Label>Type</Label>
            <NativeSelect options={[...EXAM_KINDS]} value={v.kind} onChange={(e) => setV((x) => ({ ...x, kind: e.target.value as ExamKind, name: x.name || e.target.value }))} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Name *</Label>
            <Input value={v.name} placeholder="e.g. Unit Test 1, Half Yearly" onChange={(e) => setV({ ...v, name: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label>Class *</Label>
            <ClassSelect classes={classes} value={v.classId} onChange={pickClass} className="w-full" />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Sections</Label>
            <div className="flex flex-wrap gap-1.5">
              {(cls?.sections ?? []).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setV((x) => ({ ...x, sections: x.sections.includes(s) ? x.sections.filter((y) => y !== s) : [...x.sections, s].sort() }))}
                  className={cn('rounded-full border px-3 py-0.5 text-xs', v.sections.includes(s) ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground')}
                >
                  {s}
                </button>
              ))}
              {!cls ? <span className="text-xs text-muted-foreground">Pick a class first</span> : null}
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>From</Label>
            <Input type="date" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label>To</Label>
            <Input type="date" value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-4">
            <Label>Weight in the final result (%)</Label>
            <div className="flex items-center gap-3">
              <Input className="w-24" inputMode="decimal" aria-label="Weight in the final result" value={v.weight} onChange={(e) => setV({ ...v, weight: e.target.value.replace(/[^\d.]/g, '') })} />
              <span className="text-xs text-muted-foreground">0 = practice only. Example: Half Yearly 30, Annual 70. The final result (used for promotion) weighs every exam of the class that has a weight.</span>
            </div>
          </div>
        </div>
        {cls ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-end gap-2 rounded-md bg-muted/40 p-2 text-xs">
              <span className="self-center font-medium">Same marks for all:</span>
              <Input className="h-8 w-20" aria-label="Theory for all" placeholder="Theory" value={all.maxTheory} onChange={(e) => setAll({ ...all, maxTheory: e.target.value.replace(/[^\d.]/g, '') })} />
              <Input className="h-8 w-20" aria-label="Practical for all" placeholder="Practical" value={all.maxPractical} onChange={(e) => setAll({ ...all, maxPractical: e.target.value.replace(/[^\d.]/g, '') })} />
              <Button size="sm" variant="outline" onClick={applyAll}>
                Apply
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Subject</TableHead>
                  <TableHead className="w-24">Max theory</TableHead>
                  <TableHead className="w-24">Max practical</TableHead>
                  <TableHead className="w-24">Pass marks</TableHead>
                  <TableHead className="w-40">Paper date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classSubjects.map((s) => {
                  const p = paper(s.id)
                  return (
                    <TableRow key={s.id} className={cn('', !p.on && 'opacity-50')}>
                      <TableCell>
                        <label className="flex items-center gap-2">
                          <input type="checkbox" checked={p.on} onChange={(e) => setPaper(s.id, { on: e.target.checked })} /> {s.name}
                        </label>
                      </TableCell>
                      <TableCell>
                        <GridInput aria-label={`${s.name} max theory`} disabled={!p.on} value={p.maxTheory} onChange={(e) => setPaper(s.id, { maxTheory: e.target.value.replace(/[^\d.]/g, '') })} />
                      </TableCell>
                      <TableCell>
                        <GridInput aria-label={`${s.name} max practical`} disabled={!p.on} value={p.maxPractical} placeholder="0" onChange={(e) => setPaper(s.id, { maxPractical: e.target.value.replace(/[^\d.]/g, '') })} />
                      </TableCell>
                      <TableCell>
                        <GridInput aria-label={`${s.name} pass marks`} disabled={!p.on} value={p.passMarks} placeholder="Auto" onChange={(e) => setPaper(s.id, { passMarks: e.target.value.replace(/[^\d.]/g, '') })} />
                      </TableCell>
                      <TableCell>
                        <GridInput type="date" aria-label={`${s.name} date`} disabled={!p.on} value={p.examDate} onChange={(e) => setPaper(s.id, { examDate: e.target.value })} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {!classSubjects.length ? <p className="text-xs text-muted-foreground">This class has no subjects. Add them in Academics › Syllabus › Subjects.</p> : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={create.isPending || update.isPending} onClick={() => void save()}>
            <Save /> {exam ? 'Save' : 'Create exam'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- my marks entry (teacher) -------------------------------------------------------------------

function MyPapers() {
  const papers = useMyPapers()
  const rows = papers.data ?? []
  if (papers.isLoading) return <Skeleton className="h-48" />
  if (papers.isError) return <ErrorState description={errorMessage(papers.error)} onRetry={() => void papers.refetch()} />
  if (!rows.length) {
    return (
      <EmptyState
        icon={ClipboardPen}
        title="No marks to enter"
        description="Papers appear here when an exam of a class you teach is open for marks entry. Your subjects are set in Academics › Syllabus › Subject teachers."
      />
    )
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((p) => (
        <Link key={`${p.examId}-${p.section}-${p.subjectId}`} href={`/exams/marks?examId=${p.examId}&section=${p.section}&subjectId=${p.subjectId}`}>
          <GlassPanel className="grid gap-2 p-4 transition-colors hover:ring-1 hover:ring-primary/30">
            <div className="flex items-start justify-between gap-2">
              <span>
                <span className="block font-semibold">
                  {p.subjectName} · {p.classLabel} {p.section}
                </span>
                <span className="text-sm text-muted-foreground">
                  {p.examName}
                  {p.examDate ? ` · ${formatDate(p.examDate)}` : ''}
                </span>
              </span>
              <StatusBadge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</StatusBadge>
            </div>
            <Progress done={p.entered} total={p.students} />
            <span className="text-sm font-medium text-primary">{p.status === 'Open' ? (p.entered < p.students ? 'Enter marks →' : 'Review marks →') : 'View marks →'}</span>
          </GlassPanel>
        </Link>
      ))}
    </div>
  )
}

// ---- grading & passing --------------------------------------------------------------------------

const UP_BOARD: GradeBand[] = [
  { min: 60, grade: 'I', remark: 'First division' },
  { min: 45, grade: 'II', remark: 'Second division' },
  { min: 33, grade: 'III', remark: 'Third division' },
  { min: 0, grade: 'F', remark: 'Fail' },
]

function Grading({ manage }: { manage: boolean }) {
  const s = useExamSettings()
  const { saveSettings } = useExamMutations()
  const [draft, setDraft] = useState<{ passPercent: string; compartmentMax: string; showRank: boolean; grades: Array<{ min: string; grade: string; remark: string }> } | null>(null)
  if (s.isError) return <ErrorState description={errorMessage(s.error)} onRetry={() => void s.refetch()} />
  if (s.isLoading || !s.data) return <Skeleton className="h-64" />
  const v = draft ?? {
    passPercent: String(s.data.passPercent),
    compartmentMax: String(s.data.compartmentMax),
    showRank: s.data.showRank,
    grades: s.data.grades.map((g) => ({ min: String(g.min), grade: g.grade, remark: g.remark ?? '' })),
  }
  const edit = (patch: Partial<typeof v>) => setDraft({ ...v, ...patch })
  const setGrade = (i: number, patch: Partial<(typeof v.grades)[number]>) => edit({ grades: v.grades.map((g, k) => (k === i ? { ...g, ...patch } : g)) })

  async function save() {
    try {
      await saveSettings.mutateAsync({
        passPercent: Number(v.passPercent),
        compartmentMax: Number(v.compartmentMax),
        showRank: v.showRank,
        grades: v.grades.filter((g) => g.grade.trim()).map((g) => ({ min: Number(g.min) || 0, grade: g.grade.trim(), remark: g.remark.trim() || undefined })),
      })
      setDraft(null)
      toast.success('Grading and passing rules saved for this session.')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="grid gap-5 p-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label>Pass percentage per subject</Label>
          <Input disabled={!manage} inputMode="decimal" value={v.passPercent} onChange={(e) => edit({ passPercent: e.target.value.replace(/[^\d.]/g, '') })} />
          <span className="text-xs text-muted-foreground">Used when a paper has no pass marks of its own. CBSE and UP Board use 33.</span>
        </div>
        <div className="grid gap-1.5">
          <Label>Compartment allowed in up to</Label>
          <NativeSelect disabled={!manage} options={['0', '1', '2', '3']} value={v.compartmentMax} onChange={(e) => edit({ compartmentMax: e.target.value })} />
          <span className="text-xs text-muted-foreground">subjects. Failing in more subjects is Fail. 0 = no compartment.</span>
        </div>
        <label className="flex items-center gap-2 self-center text-sm">
          <input type="checkbox" disabled={!manage} checked={v.showRank} onChange={(e) => edit({ showRank: e.target.checked })} /> Show class rank on results and report cards
        </label>
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Label>Grades</Label>
          {manage ? (
            <>
              <Button size="sm" variant="outline" onClick={() => edit({ grades: [{ min: '91', grade: 'A1', remark: 'Outstanding' }, { min: '81', grade: 'A2', remark: 'Excellent' }, { min: '71', grade: 'B1', remark: 'Very good' }, { min: '61', grade: 'B2', remark: 'Good' }, { min: '51', grade: 'C1', remark: 'Above average' }, { min: '41', grade: 'C2', remark: 'Average' }, { min: '33', grade: 'D', remark: 'Pass' }, { min: '0', grade: 'E', remark: 'Needs improvement' }] })}>
                CBSE (A1–E)
              </Button>
              <Button size="sm" variant="outline" onClick={() => edit({ grades: UP_BOARD.map((g) => ({ min: String(g.min), grade: g.grade, remark: g.remark ?? '' })) })}>
                Divisions (I, II, III)
              </Button>
            </>
          ) : null}
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>From %</TableHead>
              <TableHead>Grade</TableHead>
              <TableHead>Remark</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {v.grades.map((g, i) => (
              <TableRow key={i}>
                <TableCell>
                  <GridInput className="w-20" disabled={!manage} aria-label="From percent" value={g.min} onChange={(e) => setGrade(i, { min: e.target.value.replace(/[^\d.]/g, '') })} />
                </TableCell>
                <TableCell>
                  <GridInput className="w-20" disabled={!manage} aria-label="Grade" value={g.grade} onChange={(e) => setGrade(i, { grade: e.target.value })} />
                </TableCell>
                <TableCell>
                  <GridInput disabled={!manage} aria-label="Grade remark" value={g.remark} onChange={(e) => setGrade(i, { remark: e.target.value })} />
                </TableCell>
                <TableCell>
                  {manage ? (
                    <Button variant="ghost" size="icon-sm" aria-label="Remove grade" onClick={() => edit({ grades: v.grades.filter((_, k) => k !== i) })}>
                      <Trash2 />
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {manage ? (
          <Button size="sm" variant="outline" className="w-fit" onClick={() => edit({ grades: [...v.grades, { min: '', grade: '', remark: '' }] })}>
            <Plus /> Add grade
          </Button>
        ) : null}
        <p className="text-xs text-muted-foreground">A student gets the grade whose &quot;From %&quot; they reach. One grade must start at 0.</p>
      </div>
      {manage ? (
        <div className="flex gap-2">
          <Button disabled={!draft || saveSettings.isPending} onClick={() => void save()}>
            <Save /> Save rules
          </Button>
          {draft ? (
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Undo changes
            </Button>
          ) : null}
        </div>
      ) : null}
    </GlassPanel>
  )
}

// ---- page ---------------------------------------------------------------------------------------

export function ExamsPage() {
  const router = useRouter()
  const params = useSearchParams()
  const { hasPermission } = useAuth()
  const manage = hasPermission('exams.manage')
  const tab = params.get('tab') ?? (manage ? 'exams' : 'mine')
  const classes = useClassList()
  return (
    <div className="grid gap-5">
      <PageHeader title="Exams & Tests" description="Set up exams class by class, let subject teachers enter marks, then lock and publish the result." />
      <Tabs value={tab} onValueChange={(v) => router.replace(`?tab=${v}`, { scroll: false })}>
        <TabsList>
          <TabsTrigger value="exams">Exams</TabsTrigger>
          <TabsTrigger value="mine">My marks entry</TabsTrigger>
          <TabsTrigger value="grading">Grading &amp; passing</TabsTrigger>
        </TabsList>
        <TabsContent value="exams" className="mt-4">
          {classes.isLoading ? <Skeleton className="h-64" /> : classes.isError ? <ErrorState description={errorMessage(classes.error)} onRetry={() => void classes.refetch()} /> : <ExamList classes={classes.data ?? []} manage={manage} />}
        </TabsContent>
        <TabsContent value="mine" className="mt-4">
          <MyPapers />
        </TabsContent>
        <TabsContent value="grading" className="mt-4">
          <Grading manage={manage} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
