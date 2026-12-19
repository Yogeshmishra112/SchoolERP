'use client'

import Link from 'next/link'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/shared/status-badge'
import { RESULT_TONE, fmtMarks, useReportCard } from '@/lib/api/exams'
import { errorMessage } from '@/lib/api/client'
import { ErrorState } from '@/components/shared/error-state'

/** The Report Card tab of a student's profile: each locked exam and the final result. */
export function ProfileReportCard({ studentId }: { studentId: string }) {
  const q = useReportCard(studentId)
  if (q.isLoading) return <Skeleton className="h-40" />
  if (q.isError) return <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  const c = q.data
  if (!c || !c.exams.length) {
    return <p className="text-sm text-muted-foreground">No exam of this student&apos;s class is locked or published yet this session. Results appear here once the marks are locked (Examinations › Exams &amp; Tests).</p>
  }
  return (
    <div className="grid gap-3">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Exam</TableHead>
            <TableHead className="text-right">Marks</TableHead>
            <TableHead className="text-right">%</TableHead>
            <TableHead>Grade</TableHead>
            {c.rules.showRank ? <TableHead>Rank</TableHead> : null}
            <TableHead>Result</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {c.exams.map((e) => (
            <TableRow key={e.id}>
              <TableCell className="font-medium">{e.name}</TableCell>
              <TableCell className="text-right tabular-nums">
                {fmtMarks(e.obtained)}/{fmtMarks(e.max)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{fmtMarks(e.percent)}</TableCell>
              <TableCell>{e.grade ?? '—'}</TableCell>
              {c.rules.showRank ? <TableCell className="tabular-nums">{e.rank ?? '—'}</TableCell> : null}
              <TableCell>
                <StatusBadge tone={RESULT_TONE[e.result] ?? 'neutral'}>{e.result}</StatusBadge>
              </TableCell>
            </TableRow>
          ))}
          {c.final ? (
            <TableRow>
              <TableCell>Final result</TableCell>
              <TableCell />
              <TableCell className="text-right tabular-nums">{fmtMarks(c.final.percent)}</TableCell>
              <TableCell>{c.final.grade ?? '—'}</TableCell>
              {c.rules.showRank ? <TableCell /> : null}
              <TableCell>
                <StatusBadge tone={RESULT_TONE[c.final.result] ?? 'neutral'}>{c.final.result === 'NotSet' ? '—' : c.final.result}</StatusBadge>
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
      <Button variant="outline" className="w-fit" render={<Link href={`/exams/report-card/print?studentId=${studentId}`} />} nativeButton={false}>
        <Printer /> Print report card
      </Button>
    </div>
  )
}
