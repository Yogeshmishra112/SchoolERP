'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { CheckCircle2, Download, Hourglass, Printer, Trophy, TriangleAlert, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { RESULT_TONE, STATUS_LABEL, fmtMarks, useResults } from '@/lib/api/exams'
import { downloadText, toCsv } from '@/lib/students/csv'
import { ClassSelect, useClassList } from './exams-page'
import { errorMessage } from '@/lib/api/client'
import { ErrorState } from '@/components/shared/error-state'

const FINAL = 'final'

export function ReportCardPage() {
  const router = useRouter()
  const p = useSearchParams()
  const classId = p.get('classId') ?? ''
  const section = p.get('section') ?? ''
  const examParam = p.get('examId') ?? FINAL
  const classes = useClassList()
  const cls = classes.data?.find((c) => c.id === classId)
  const r = useResults(classId, section, examParam === FINAL ? '' : examParam)
  const go = (patch: Record<string, string>) => {
    const next = new URLSearchParams({ classId, section, examId: examParam, ...patch })
    for (const [k, v] of [...next.entries()]) if (!v) next.delete(k)
    router.replace(`?${next.toString()}`, { scroll: false })
  }
  const data = r.data
  const isFinal = examParam === FINAL
  const printHref = `/exams/report-card/print?classId=${classId}${section ? `&section=${section}` : ''}`

  function exportCsv() {
    if (!data) return
    const head = ['Rank', 'Roll', 'Admission no', 'Student', 'Section', ...data.columns.map((c) => (isFinal ? `${c.subjectName} %` : `${c.subjectName} (${fmtMarks(c.max)})`)), isFinal ? '' : 'Total', '%', 'Grade', 'Result', 'Failed in']
    const rows = data.rows.map((x) => [
      x.rank ?? '',
      x.rollNo ?? '',
      x.admissionNo,
      x.name,
      x.section,
      ...x.cells.map((c) => c ?? ''),
      isFinal ? '' : `${x.obtained}/${x.max}`,
      x.percent ?? '',
      x.grade ?? '',
      x.result,
      x.failed.join('; '),
    ])
    downloadText(`result-${data.classLabel}${section ? `-${section}` : ''}-${isFinal ? 'final' : data.exam?.name}.csv`.replace(/\s+/g, '-'), toCsv([head, ...rows]))
  }

  return (
    <div className="grid gap-5">
      <PageHeader title="Report Card" description="Results class by class: one exam, or the final result that weighs every exam with a weight. Print report cards for a section or one student." />
      <GlassPanel className="flex flex-wrap items-end gap-3 p-4">
        <div className="grid gap-1.5">
          <Label>Class</Label>
          <ClassSelect classes={classes.data ?? []} value={classId} onChange={(id) => go({ classId: id, section: '', examId: FINAL })} />
        </div>
        <div className="grid gap-1.5">
          <Label>Section</Label>
          <NativeSelect className="w-28" aria-label="Section" options={cls?.sections ?? []} placeholder="All" value={section} disabled={!cls} onChange={(e) => go({ section: e.target.value })} />
        </div>
        <div className="grid gap-1.5">
          <Label>Result of</Label>
          <NativeSelect
            className="w-60"
            aria-label="Exam"
            disabled={!cls}
            options={['Final result', ...(data?.exams ?? []).map((e) => `${e.name} (${STATUS_LABEL[e.status]})`)]}
            value={isFinal ? 'Final result' : (() => { const e = data?.exams.find((x) => x.id === examParam); return e ? `${e.name} (${STATUS_LABEL[e.status]})` : '' })()}
            onChange={(e) => go({ examId: data?.exams.find((x) => `${x.name} (${STATUS_LABEL[x.status]})` === e.target.value)?.id ?? FINAL })}
          />
        </div>
        {data?.rows.length ? (
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={exportCsv}>
              <Download /> Export
            </Button>
            <Button render={<Link href={printHref} />} nativeButton={false}>
              <Printer /> Print report cards
            </Button>
          </div>
        ) : null}
      </GlassPanel>
      {!classId ? (
        <EmptyState icon={Trophy} title="Pick a class" description="Results appear once marks are entered. The final result needs exams with a weight (set when creating the exam)." />
      ) : r.isError ? (
        <ErrorState description={errorMessage(r.error)} onRetry={() => void r.refetch()} />
      ) : r.isLoading || !data ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          {isFinal ? (
            <p className="text-sm text-muted-foreground">
              {data.finalExams.length
                ? `Final result = ${data.finalExams.map((e) => `${e.name} ${e.weight}%`).join(' + ')}. Pass needs ${data.rules.passPercent}% in every subject; up to ${data.rules.compartmentMax} failed subject(s) gives Compartment. It stays Pending until the weights add up to 100%${(() => { const t = data.finalExams.reduce((x, e) => x + e.weight, 0); return t !== 100 ? ` (now ${t}%)` : '' })()}, those exams are locked and every mark is in. Promotion and the TC use it once the exams are published.`
                : 'No exam of this class has a weight yet, so there is no final result. Give the Half Yearly and Annual exams a weight (for example 30 and 70) when you edit them.'}
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Passed" value={data.summary.pass} hint={`of ${data.summary.students} students`} icon={CheckCircle2} tone="success" />
            <StatCard label="Compartment" value={data.summary.compartment} icon={TriangleAlert} tone="warning" />
            <StatCard label="Failed" value={data.summary.fail} icon={XCircle} tone="danger" />
            <StatCard label="Pending" value={data.summary.pending} hint="Marks missing or exam not locked" icon={Hourglass} tone="neutral" />
          </div>
          {!data.rows.length ? (
            <EmptyState title="No students" />
          ) : (
            <Table density="compact">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {data.rules.showRank ? <TableHead>Rank</TableHead> : null}
                  <TableHead>Roll</TableHead>
                  <TableHead className="sticky left-0 z-[2] bg-muted">Student</TableHead>
                  {data.columns.map((c) => (
                    <TableHead key={c.subjectId} className="text-right">
                      {c.subjectName}
                      <span className="block font-normal">{isFinal ? '%' : `/ ${fmtMarks(c.max)}`}</span>
                    </TableHead>
                  ))}
                  {!isFinal ? <TableHead className="text-right">Total</TableHead> : null}
                  <TableHead className="text-right">%</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((x) => (
                  <TableRow key={x.studentId} className="cursor-pointer hover:bg-muted/40" onClick={() => router.push(`/exams/report-card/print?studentId=${x.studentId}`)}>
                    {data.rules.showRank ? <TableCell className="tabular-nums">{x.rank ?? '—'}</TableCell> : null}
                    <TableCell className="tabular-nums text-muted-foreground">
                      {x.section}-{x.rollNo ?? '—'}
                    </TableCell>
                    <TableCell className="sticky left-0 z-[1] bg-card font-medium">{x.name}</TableCell>
                    {x.cells.map((c, i) => (
                      <TableCell key={i} className={`text-right tabular-nums ${c === 'AB' ? 'text-destructive' : ''}`}>
                        {c === 'AB' ? 'AB' : fmtMarks(c)}
                      </TableCell>
                    ))}
                    {!isFinal ? (
                      <TableCell className="text-right tabular-nums">
                        {fmtMarks(x.obtained)}/{fmtMarks(x.max)}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-right tabular-nums">{fmtMarks(x.percent)}</TableCell>
                    <TableCell>{x.grade ?? '—'}</TableCell>
                    <TableCell>
                      <StatusBadge tone={RESULT_TONE[x.result] ?? 'neutral'}>{x.result === 'NotSet' ? '—' : x.result}</StatusBadge>
                      {x.failed.length ? <span className="block text-xs text-muted-foreground">{x.failed.join(', ')}</span> : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  )
}
