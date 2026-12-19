'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GridInput } from '@/components/shared/table-parts'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { STATUS_LABEL, STATUS_TONE, fmtMarks, useExamMutations, useMarksSheet } from '@/lib/api/exams'
import { cn } from '@/lib/utils'

type Cell = { theory: string; practical: string; absent: boolean }

const toText = (n: number | null) => (n == null ? '' : String(n))
const parse = (s: string) => (s.trim() === '' ? null : Number(s))

/** Moves focus to the same field in the next or previous row (Enter / arrows), like a register. */
function focusRow(field: string, row: number) {
  const el = document.querySelector<HTMLInputElement>(`input[data-field="${field}"][data-row="${row}"]`)
  if (el) {
    el.focus()
    el.select()
  }
}

export function MarksEntryPage() {
  const p = useSearchParams()
  const examId = p.get('examId') ?? ''
  const section = p.get('section') ?? ''
  const subjectId = p.get('subjectId') ?? ''
  const q = useMarksSheet(examId, section, subjectId)
  const { saveMarks } = useExamMutations()
  const [draft, setDraft] = useState<Record<string, Cell>>({})

  if (!examId || !section || !subjectId)
    return (
      <EmptyState
        title="Pick a paper first"
        description="Open Examinations › Exams and choose the class and subject (My papers) to enter marks."
        action={
          <Button variant="outline" render={<Link href="/exams/exams" />} nativeButton={false}>
            Go to exams
          </Button>
        }
      />
    )
  if (q.isLoading) return <Skeleton className="h-96" />
  if (q.error || !q.data) return <ErrorState title="Could not open the marks sheet" description={q.error ? errorMessage(q.error) : undefined} />
  const { exam, paper, canEdit, rows } = q.data
  const hasPr = paper.maxPractical > 0
  const hasTh = paper.maxTheory > 0
  const cell = (r: (typeof rows)[number]): Cell => draft[r.studentId] ?? { theory: toText(r.theory), practical: toText(r.practical), absent: r.absent }
  const set = (id: string, patch: Partial<Cell>) => setDraft((d) => ({ ...d, [id]: { ...cell(rows.find((r) => r.studentId === id)!), ...patch } }))
  const changed = rows.filter((r) => {
    const c = draft[r.studentId]
    return c && (c.absent !== r.absent || parse(c.theory) !== r.theory || parse(c.practical) !== r.practical)
  })
  const errors = new Map<string, string>()
  for (const r of rows) {
    const c = cell(r)
    if (c.absent) continue
    const t = parse(c.theory)
    const pr = parse(c.practical)
    if (c.theory && Number.isNaN(t)) errors.set(r.studentId, 'Not a number')
    else if (t != null && t > paper.maxTheory) errors.set(r.studentId, `Theory max ${fmtMarks(paper.maxTheory)}`)
    else if (pr != null && pr > paper.maxPractical) errors.set(r.studentId, `Practical max ${fmtMarks(paper.maxPractical)}`)
  }
  const filled = rows.filter((r) => {
    const c = cell(r)
    return c.absent || ((!hasTh || c.theory !== '') && (!hasPr || c.practical !== ''))
  }).length

  async function save() {
    if (errors.size) return toast.error(`${errors.size} row(s) have marks above the maximum`)
    try {
      const r = await saveMarks.mutateAsync({
        id: examId,
        section,
        subjectId,
        rows: changed.map((x) => {
          const c = cell(x)
          return { studentId: x.studentId, theory: c.absent ? null : parse(c.theory), practical: c.absent ? null : parse(c.practical), absent: c.absent }
        }),
      })
      setDraft({})
      toast.success(`Saved ${r.saved} student${r.saved === 1 ? '' : 's'}${r.cleared ? `, cleared ${r.cleared}` : ''}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const input = (r: (typeof rows)[number], i: number, field: 'theory' | 'practical') => {
    const c = cell(r)
    return (
      <GridInput
        data-field={field}
        data-row={i}
        inputMode="decimal"
        aria-label={`${field === 'theory' ? 'Theory' : 'Practical'} marks of ${r.name}`}
        disabled={!canEdit || c.absent}
        value={c.absent ? '' : c[field]}
        placeholder={c.absent ? 'AB' : ''}
        onChange={(e) => set(r.studentId, { [field]: e.target.value.replace(/[^\d.]/g, '').slice(0, 7) })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'ArrowDown') {
            e.preventDefault()
            focusRow(field, i + 1)
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            focusRow(field, i - 1)
          }
        }}
        invalid={errors.has(r.studentId)}
        className="w-20 text-right tabular-nums"
      />
    )
  }

  return (
    <div className="grid gap-4">
      <title>{`Marks · ${paper.subjectName} · ${exam.classLabel} ${section} · SchoolERP`}</title>
      <Button variant="ghost" size="sm" render={<Link href={`/exams/exam?id=${exam.id}`} />} nativeButton={false} className="-ml-2 w-fit">
        <ArrowLeft data-icon="inline-start" /> {exam.name}
      </Button>
      <GlassPanel className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
            {paper.subjectName} · {exam.classLabel} {section}
            <StatusBadge tone={STATUS_TONE[exam.status]}>{STATUS_LABEL[exam.status]}</StatusBadge>
          </h1>
          <p className="text-sm text-muted-foreground">
            {exam.name} · max {hasTh ? `theory ${fmtMarks(paper.maxTheory)}` : ''}
            {hasTh && hasPr ? ' + ' : ''}
            {hasPr ? `practical ${fmtMarks(paper.maxPractical)}` : ''} · pass {fmtMarks(paper.passMarks)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm tabular-nums text-muted-foreground">
            {filled}/{rows.length} filled
          </span>
          {canEdit ? (
            <Button disabled={!changed.length || saveMarks.isPending} onClick={() => void save()}>
              <Save /> Save {changed.length ? `(${changed.length})` : ''}
            </Button>
          ) : null}
        </div>
      </GlassPanel>
      {!canEdit ? (
        <p className="text-sm text-muted-foreground">
          {exam.status === 'Open' ? 'Only the subject teacher of this section, the admin or the principal can enter these marks.' : exam.status === 'Draft' ? 'Marks entry opens when the exam is opened.' : `The exam is ${exam.status.toLowerCase()}: marks can no longer change.`}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Press Enter to go to the next student. Leave a box empty if the marks are not ready; tick Absent for a student who missed the paper.</p>
      )}
      <Table density="compact">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-14">Roll</TableHead>
            <TableHead className="sticky left-0 z-[2] bg-muted">Student</TableHead>
            {hasTh ? <TableHead>Theory / {fmtMarks(paper.maxTheory)}</TableHead> : null}
            {hasPr ? <TableHead>Practical / {fmtMarks(paper.maxPractical)}</TableHead> : null}
            <TableHead>Absent</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Result</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => {
            const c = cell(r)
            const t = parse(c.theory)
            const pr = parse(c.practical)
            const total = c.absent ? null : t == null && pr == null ? null : (t ?? 0) + (pr ?? 0)
            const pass = total != null && total >= paper.passMarks
            return (
              <TableRow key={r.studentId} className={cn(draft[r.studentId] && 'bg-primary/5')}>
                <TableCell className="tabular-nums text-muted-foreground">{r.rollNo ?? '—'}</TableCell>
                <TableCell className="sticky left-0 z-[1] bg-card">
                  <span className="font-medium">{r.name}</span>
                  {r.status !== 'Active' ? <span className="ml-2 text-xs text-muted-foreground">({r.status})</span> : null}
                </TableCell>
                {hasTh ? <TableCell>{input(r, i, 'theory')}</TableCell> : null}
                {hasPr ? <TableCell>{input(r, i, 'practical')}</TableCell> : null}
                <TableCell>
                  <Checkbox aria-label={`${r.name} absent`} disabled={!canEdit} checked={c.absent} onCheckedChange={(on) => set(r.studentId, { absent: !!on })} />
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">{c.absent ? 'AB' : fmtMarks(total)}</TableCell>
                <TableCell className="text-xs">
                  {errors.has(r.studentId) ? (
                    <span className="text-destructive">{errors.get(r.studentId)}</span>
                  ) : c.absent ? (
                    <span className="text-destructive">Absent</span>
                  ) : total == null ? null : pass ? (
                    <span className="text-success">Pass</span>
                  ) : (
                    <span className="text-destructive">Below pass</span>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
