'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { errorMessage } from '@/lib/api/client'
import { fmtMarks, useReportCard, useResults, type ReportCard } from '@/lib/api/exams'
import { useIdCardSettings, useSignature } from '@/lib/api/student-profile'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'

function Card({ c, signature }: { c: ReportCard; signature: string | null | undefined }) {
  const { school } = useAuth()
  // Subjects in the order they first appear across exams; one column group per exam.
  const subjects = [...new Map(c.exams.flatMap((e) => e.papers.map((p) => [p.subjectId, p.subjectName] as const))).entries()]
  const finalOf = (id: string) => c.final?.subjects.find((s) => s.subjectId === id)
  const s = c.student
  return (
    <article className="report-card mx-auto w-full max-w-4xl break-after-page rounded-lg border bg-white p-6 text-[13px] text-black print:max-w-none print:rounded-none print:border-0 print:p-0">
      <header className="border-b-2 border-black pb-2 text-center">
        <h1 className="text-xl font-bold uppercase">{school?.name}</h1>
        <p className="text-xs">{school?.address}</p>
        <p className="mt-2 text-sm font-semibold tracking-wide uppercase">Report Card · Session {c.session}</p>
      </header>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 py-3 sm:grid-cols-3">
        {[
          ['Student', s.name],
          ['Class', `${s.classLabel} ${s.section}`],
          ['Roll no', s.rollNo ?? '—'],
          ['Admission no', s.admissionNo],
          ["Father's name", s.fatherName ?? '—'],
          ["Mother's name", s.motherName ?? '—'],
          ['Date of birth', s.dob ? formatDate(s.dob) : '—'],
          ['Attendance', c.attendance.total ? `${c.attendance.present} / ${c.attendance.total} days (${Math.round((c.attendance.present / c.attendance.total) * 100)}%)` : '—'],
        ].map(([k, v]) => (
          <div key={k as string} className="flex gap-2">
            <dt className="text-gray-600">{k}:</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {!c.exams.length ? (
        <p className="py-8 text-center text-gray-600">No exam of this class is locked or published yet.</p>
      ) : (
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <th rowSpan={2} className="border border-black px-2 py-1 text-left">
                Subject
              </th>
              {c.exams.map((e) => (
                <th key={e.id} colSpan={2} className="border border-black px-2 py-1">
                  {e.name}
                </th>
              ))}
              {c.final ? (
                <th colSpan={2} className="border border-black bg-gray-100 px-2 py-1">
                  Final
                </th>
              ) : null}
            </tr>
            <tr className="text-xs">
              {c.exams.map((e) => [
                <th key={`${e.id}m`} className="border border-black px-1">
                  Marks
                </th>,
                <th key={`${e.id}g`} className="border border-black px-1">
                  Grade
                </th>,
              ])}
              {c.final ? (
                <>
                  <th className="border border-black bg-gray-100 px-1">%</th>
                  <th className="border border-black bg-gray-100 px-1">Grade</th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {subjects.map(([id, name]) => {
              const f = finalOf(id)
              return (
                <tr key={id}>
                  <td className="border border-black px-2 py-1 text-left">{name}</td>
                  {c.exams.map((e) => {
                    const p = e.papers.find((x) => x.subjectId === id)
                    return [
                      <td key={`${e.id}m`} className={`border border-black px-1 tabular-nums ${p?.passed === false ? 'font-bold' : ''}`}>
                        {!p ? '—' : p.absent ? 'AB' : p.pending ? '' : `${fmtMarks(p.obtained)}/${fmtMarks(p.max)}`}
                        {p?.passed === false ? '*' : ''}
                      </td>,
                      <td key={`${e.id}g`} className="border border-black px-1">
                        {p?.grade ?? ''}
                      </td>,
                    ]
                  })}
                  {c.final ? (
                    <>
                      <td className="border border-black bg-gray-50 px-1 tabular-nums">{fmtMarks(f?.percent)}</td>
                      <td className="border border-black bg-gray-50 px-1">{f?.percent != null ? (c.rules.grades.find((g) => f.percent! >= g.min)?.grade ?? '') : ''}</td>
                    </>
                  ) : null}
                </tr>
              )
            })}
            <tr className="font-semibold">
              <td className="border border-black px-2 py-1 text-left">Total</td>
              {c.exams.map((e) => [
                <td key={`${e.id}m`} className="border border-black px-1 tabular-nums">
                  {fmtMarks(e.obtained)}/{fmtMarks(e.max)}
                </td>,
                <td key={`${e.id}g`} className="border border-black px-1">
                  {e.grade ?? ''}
                </td>,
              ])}
              {c.final ? (
                <>
                  <td className="border border-black bg-gray-100 px-1 tabular-nums">{fmtMarks(c.final.percent)}</td>
                  <td className="border border-black bg-gray-100 px-1">{c.final.grade ?? ''}</td>
                </>
              ) : null}
            </tr>
            <tr>
              <td className="border border-black px-2 py-1 text-left">Percentage{c.rules.showRank ? ' / Rank' : ''}</td>
              {c.exams.map((e) => (
                <td key={e.id} colSpan={2} className="border border-black px-1 tabular-nums">
                  {fmtMarks(e.percent)}%{c.rules.showRank && e.rank ? ` · Rank ${e.rank}` : ''}
                </td>
              ))}
              {c.final ? <td colSpan={2} className="border border-black bg-gray-100 px-1" /> : null}
            </tr>
            <tr>
              <td className="border border-black px-2 py-1 text-left">Result</td>
              {c.exams.map((e) => (
                <td key={e.id} colSpan={2} className="border border-black px-1 font-semibold">
                  {e.result}
                </td>
              ))}
              {c.final ? (
                <td colSpan={2} className="border border-black bg-gray-100 px-1 font-bold">
                  {c.final.result === 'NotSet' ? '' : c.final.result}
                </td>
              ) : null}
            </tr>
          </tbody>
        </table>
      )}
      {c.exams.some((e) => e.remark) ? (
        <div className="mt-3 grid gap-1">
          {c.exams
            .filter((e) => e.remark)
            .map((e) => (
              <p key={e.id}>
                <b>Remarks ({e.name}):</b> {e.remark}
              </p>
            ))}
        </div>
      ) : null}
      {c.final && c.final.result !== 'Pending' && c.final.result !== 'NotSet' ? (
        <p className="mt-3">
          <b>Final result:</b> {c.final.result}
          {c.final.failedSubjects.length ? ` (needs to clear: ${c.final.failedSubjects.join(', ')})` : ''}. Final = {c.final.exams.map((e) => `${e.name} ${e.weight}%`).join(' + ')}.
        </p>
      ) : null}
      <p className="mt-2 text-xs text-gray-600">
        * below pass marks · AB absent · Grades: {c.rules.grades.map((g) => `${g.grade} ${g.min}%+`).join(', ')}
      </p>
      <footer className="mt-12 flex items-end justify-between text-sm">
        <span className="border-t border-black px-4 pt-1">Class teacher</span>
        <span className="border-t border-black px-4 pt-1">Parent</span>
        <span className="flex flex-col items-center gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {signature ? <img src={signature} alt="Principal's signature" className="h-10 object-contain" /> : <span className="h-10" />}
          <span className="border-t border-black px-4 pt-1">Principal</span>
        </span>
      </footer>
    </article>
  )
}

function OneCard({ studentId, signature }: { studentId: string; signature: string | null | undefined }) {
  const q = useReportCard(studentId)
  if (q.isLoading) return <Skeleton className="mx-auto h-[36rem] w-full max-w-4xl" />
  if (q.error || !q.data) return <ErrorState title="Report card not available" description={q.error ? errorMessage(q.error) : undefined} />
  return <Card c={q.data} signature={signature} />
}

export function ReportCardPrintPage() {
  const p = useSearchParams()
  const one = p.get('studentId') ?? ''
  const classId = p.get('classId') ?? ''
  const section = p.get('section') ?? ''
  const results = useResults(one ? '' : classId, section, '')
  const settings = useIdCardSettings()
  const sign = useSignature(settings.data?.signature)
  const ids = one ? [one] : (results.data?.rows ?? []).map((r) => r.studentId)
  return (
    <div className="grid gap-4">
      <title>{`Report cards · SchoolERP`}</title>
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => history.back()} className="-ml-2">
          <ArrowLeft data-icon="inline-start" /> Back
        </Button>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">
            {ids.length} report card{ids.length === 1 ? '' : 's'} · one per page
          </span>
          <Button onClick={() => window.print()} disabled={!ids.length}>
            <Printer data-icon="inline-start" /> Print
          </Button>
        </div>
      </div>
      {!one && !classId ? (
        <EmptyState title="Nothing to print" description="Open this from Examinations › Report Card." action={<Link href="/exams/report-card">Report Card</Link>} />
      ) : !one && results.isLoading ? (
        <Skeleton className="h-96" />
      ) : results.isError ? (
        <ErrorState description={errorMessage(results.error)} onRetry={() => void results.refetch()} />
      ) : (
        ids.map((id) => <OneCard key={id} studentId={id} signature={sign.data} />)
      )}
    </div>
  )
}
