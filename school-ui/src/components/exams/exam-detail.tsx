'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Copy, MessageSquareText, Pencil, Save, Trash2, Trophy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { MOVE_LABEL, STATUS_LABEL, STATUS_TONE, fmtMarks, useExam, useExamMutations, useRemarks, type ExamDetail, type ExamStatus } from '@/lib/api/exams'
import { formatDate } from '@/lib/format'
import { classLabel, type ApiClass } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'
import { ExamDialog, Progress, useClassList } from './exams-page'

const MOVE_HELP: Record<ExamStatus, string> = {
  Draft: 'Teachers will no longer be able to enter marks.',
  Open: 'Subject teachers can enter marks for their sections.',
  Locked: 'Marks can no longer be changed (you can open it again). Report cards can be printed.',
  Published: 'The result becomes final: it counts for promotion and the TC. Every mark must be entered first.',
}

function CopyDialog({ exam, classes, onClose }: { exam: ExamDetail; classes: ApiClass[]; onClose: () => void }) {
  const { copy } = useExamMutations()
  const [to, setTo] = useState<string[]>([])
  const [name, setName] = useState(exam.name)
  async function run() {
    try {
      const r = await copy.mutateAsync({ id: exam.id, toClassIds: to, name: name.trim() !== exam.name ? name.trim() : undefined })
      toast.success(`Created as Draft in ${r.created.map((c) => `${c.classLabel} (${c.papers} subjects${c.skipped ? `, ${c.skipped} not taught there` : ''})`).join(', ')}.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Copy to other classes</DialogTitle>
          <DialogDescription>Copies the name, dates, weight and the subjects each class studies, with the same maximum marks. Each copy starts as a Draft with all its sections.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label>Name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {classes
            .filter((c) => c.id !== exam.classId)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setTo((t) => (t.includes(c.id) ? t.filter((x) => x !== c.id) : [...t, c.id]))}
                className={cn('rounded-full border px-2.5 py-0.5 text-xs', to.includes(c.id) ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground')}
              >
                {classLabel(c)}
              </button>
            ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={!to.length || copy.isPending} onClick={() => void run()}>
            <Copy /> Copy to {to.length || ''} class{to.length === 1 ? '' : 'es'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RemarksDialog({ exam, onClose }: { exam: ExamDetail; onClose: () => void }) {
  const [section, setSection] = useState(exam.sections[0] ?? '')
  const r = useRemarks(exam.id, section)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const { saveRemarks } = useExamMutations()
  const rows = r.data?.rows ?? []
  const changed = rows.filter((x) => x.studentId in draft && draft[x.studentId] !== x.remark)
  async function save() {
    try {
      await saveRemarks.mutateAsync({ id: exam.id, section, items: changed.map((x) => ({ studentId: x.studentId, remark: draft[x.studentId]!.trim() })) })
      setDraft({})
      toast.success('Remarks saved.')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Report card remarks · {exam.name}</DialogTitle>
          <DialogDescription>Printed on each student&apos;s report card. The class teacher of the section, the admin or the principal can write them.</DialogDescription>
        </DialogHeader>
        <NativeSelect className="w-28" aria-label="Section" options={exam.sections} value={section} onChange={(e) => (setSection(e.target.value), setDraft({}))} />
        {r.isLoading ? (
          <Skeleton className="h-40" />
        ) : r.isError ? (
          <ErrorState description={errorMessage(r.error)} onRetry={() => void r.refetch()} />
        ) : (
          <div className="grid gap-1.5">
            {rows.map((x) => (
              <div key={x.studentId} className="grid grid-cols-[3rem_12rem_1fr] items-center gap-2 text-sm">
                <span className="text-xs text-muted-foreground tabular-nums">{x.rollNo ?? '—'}</span>
                <span className="truncate">{x.name}</span>
                <Input
                  className="h-8"
                  aria-label={`Remark for ${x.name}`}
                  disabled={!r.data?.canEdit}
                  maxLength={300}
                  placeholder="e.g. Good progress, needs practice in Maths"
                  value={draft[x.studentId] ?? x.remark}
                  onChange={(e) => setDraft((d) => ({ ...d, [x.studentId]: e.target.value }))}
                />
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {r.data?.canEdit ? (
            <Button disabled={!changed.length || saveRemarks.isPending} onClick={() => void save()}>
              <Save /> Save {changed.length || ''}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ExamDetailPage() {
  const router = useRouter()
  const id = useSearchParams().get('id') ?? ''
  const q = useExam(id)
  const classes = useClassList()
  const { setStatus, remove } = useExamMutations()
  const [move, setMove] = useState<ExamStatus | null>(null)
  const [editing, setEditing] = useState(false)
  const [copying, setCopying] = useState(false)
  const [remarks, setRemarks] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (q.isLoading) return <Skeleton className="h-96" />
  if (q.error || !q.data) return <ErrorState title="Exam not found" description={q.error ? errorMessage(q.error) : undefined} />
  const e = q.data
  const entered = e.subjects.reduce((a, s) => a + s.sections.reduce((b, x) => b + x.entered, 0), 0)
  const expected = e.subjects.reduce((a, s) => a + s.sections.reduce((b, x) => b + x.students, 0), 0)
  const editable = e.canManage && (e.status === 'Draft' || e.status === 'Open')

  return (
    <div className="grid gap-4">
      <title>{`${e.name} · ${e.classLabel} · SchoolERP`}</title>
      <Button variant="ghost" size="sm" render={<Link href="/exams/exams" />} nativeButton={false} className="-ml-2 w-fit">
        <ArrowLeft data-icon="inline-start" /> Exams
      </Button>
      <GlassPanel className="grid gap-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
              {e.name} · {e.classLabel}
              <StatusBadge tone={STATUS_TONE[e.status]}>{STATUS_LABEL[e.status]}</StatusBadge>
            </h1>
            <p className="text-sm text-muted-foreground">
              {e.kind} · sections {e.sections.join(', ')}
              {e.startDate ? ` · ${formatDate(e.startDate)}${e.endDate && e.endDate !== e.startDate ? ` – ${formatDate(e.endDate)}` : ''}` : ''} · {e.weight ? `${e.weight}% of the final result` : 'not in the final result'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {e.moves.map((m) => (
              <Button key={m} variant={m === 'Draft' || (e.status === 'Locked' && m === 'Open') || (e.status === 'Published' && m === 'Locked') ? 'outline' : 'default'} onClick={() => setMove(m)}>
                {e.status === 'Published' && m === 'Locked' ? 'Unpublish' : e.status === 'Locked' && m === 'Open' ? 'Reopen marks entry' : MOVE_LABEL[m]}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <span className="mr-2 text-sm">
            Marks entered <Progress done={entered} total={expected} />
          </span>
          <Button variant="outline" size="sm" render={<Link href={`/exams/report-card?classId=${e.classId}&examId=${e.id}`} />} nativeButton={false}>
            <Trophy /> Result
          </Button>
          <Button variant="outline" size="sm" onClick={() => setRemarks(true)}>
            <MessageSquareText /> Remarks
          </Button>
          {editable ? (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </Button>
          ) : null}
          {e.canManage ? (
            <Button variant="outline" size="sm" onClick={() => setCopying(true)}>
              <Copy /> Copy to classes
            </Button>
          ) : null}
          {e.canManage && !entered ? (
            <Button variant="ghost" size="sm" onClick={() => setDeleting(true)}>
              <Trash2 /> Delete
            </Button>
          ) : null}
        </div>
      </GlassPanel>
      {e.status === 'Draft' ? (
        <p className="text-sm text-muted-foreground">Check the subjects and marks below, then press &quot;Open marks entry&quot;. Teachers see their papers under Exams &amp; Tests › My marks entry.</p>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Subject</TableHead>
            <TableHead>Max (Th + Pr)</TableHead>
            <TableHead>Pass</TableHead>
            <TableHead>Date</TableHead>
            {e.sections.map((s) => (
              <TableHead key={s}>
                Section {s}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {e.subjects.map((p) => (
            <TableRow key={p.id} className="align-top">
              <TableCell className="font-medium">{p.subjectName}</TableCell>
              <TableCell className="tabular-nums">
                {fmtMarks(p.maxTheory)}
                {p.maxPractical ? ` + ${fmtMarks(p.maxPractical)}` : ''}
              </TableCell>
              <TableCell className="tabular-nums">{p.passMarks == null ? <span className="text-muted-foreground">Auto</span> : fmtMarks(p.passMarks)}</TableCell>
              <TableCell className="text-xs">{p.examDate ? formatDate(p.examDate) : '—'}</TableCell>
              {p.sections.map((x) => (
                <TableCell key={x.section}>
                  <Link href={`/exams/marks?examId=${e.id}&section=${x.section}&subjectId=${p.subjectId}`} className="grid gap-0.5 hover:underline">
                    <Progress done={x.entered} total={x.students} />
                    <span className={cn('text-xs', x.teacher ? 'text-muted-foreground' : 'text-warning')}>{x.teacher ?? 'No subject teacher'}</span>
                    <span className="text-xs font-medium text-primary">{x.canEnter ? 'Enter marks' : 'View'}</span>
                  </Link>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ConfirmDialog
        open={!!move}
        onOpenChange={(o) => !o && setMove(null)}
        title={move ? `${e.status === 'Published' && move === 'Locked' ? 'Unpublish' : MOVE_LABEL[move]}?` : ''}
        description={move ? MOVE_HELP[move] : ''}
        confirmLabel="Yes"
        loading={setStatus.isPending}
        onConfirm={async () => {
          try {
            await setStatus.mutateAsync({ id: e.id, status: move! })
            toast.success(`${e.name}: ${STATUS_LABEL[move!].toLowerCase()}.`)
            setMove(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${e.name}?`}
        description="Only an exam with no marks can be deleted."
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(e.id)
            toast.success('Exam deleted.')
            router.push('/exams/exams')
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
      {editing ? <ExamDialog classes={classes.data ?? []} exam={e} onClose={() => setEditing(false)} /> : null}
      {copying ? <CopyDialog exam={e} classes={classes.data ?? []} onClose={() => setCopying(false)} /> : null}
      {remarks ? <RemarksDialog exam={e} onClose={() => setRemarks(false)} /> : null}
    </div>
  )
}
