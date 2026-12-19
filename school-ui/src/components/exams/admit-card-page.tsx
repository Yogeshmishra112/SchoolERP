'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { IdCard, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { useExams } from '@/lib/api/exams'
import { useIdCardSettings, usePhoto, useSignature } from '@/lib/api/student-profile'
import { useAdmitCards, type AdmitCards } from '@/lib/api/timetable'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { ClassSelect, useClassList } from './exams-page'
import { errorMessage } from '@/lib/api/client'
import { ErrorState } from '@/components/shared/error-state'

type Student = AdmitCards['students'][number]

function Photo({ s }: { s: Student }) {
  const photo = usePhoto(s.studentId, 'student', s.photo)
  return photo.data ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo.data} alt={`Photo of ${s.name}`} className="h-28 w-24 border border-black object-cover" />
  ) : (
    <div className="flex h-28 w-24 items-center justify-center border border-black text-[10px] text-gray-500">Paste photo</div>
  )
}

function AdmitCard({ data, s, signature }: { data: AdmitCards; s: Student; signature: string | null | undefined }) {
  const { school, session } = useAuth()
  return (
    <article className="mx-auto w-full max-w-3xl break-inside-avoid rounded-lg border bg-white p-5 text-[13px] text-black print:mb-4 print:rounded-none">
      <header className="border-b-2 border-black pb-2 text-center">
        <h2 className="text-lg font-bold uppercase">{school?.name}</h2>
        <p className="text-xs">{school?.address}</p>
        <p className="mt-1 font-semibold tracking-wide uppercase">
          Admit Card · {data.exam.name} · {session}
        </p>
      </header>
      <div className="flex gap-4 py-3">
        <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1">
          {[
            ['Name', s.name],
            ['Class', `${data.exam.classLabel} ${s.section}`],
            ['Roll no', s.rollNo ?? '—'],
            ['Admission no', s.admissionNo],
            ["Father's name", s.fatherName ?? '—'],
            ['Date of birth', s.dob ? formatDate(s.dob) : '—'],
          ].map(([k, v]) => (
            <div key={k as string} className="flex gap-1.5">
              <dt className="text-gray-600">{k}:</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <Photo s={s} />
      </div>
      <table className="w-full border-collapse text-center">
        <thead>
          <tr>
            {['Date', 'Day', 'Time', 'Subject', 'Invigilator sign'].map((h) => (
              <th key={h} className="border border-black px-2 py-1">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.papers.map((p) => (
            <tr key={p.subjectName}>
              <td className="border border-black px-2 py-1">{p.examDate ? formatDate(p.examDate) : 'To be announced'}</td>
              <td className="border border-black px-2 py-1">{p.examDate ? new Date(`${p.examDate}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }) : ''}</td>
              <td className="border border-black px-2 py-1">{p.startTime ? `${p.startTime}–${p.endTime ?? ''}` : ''}</td>
              <td className="border border-black px-2 py-1 text-left">{p.subjectName}</td>
              <td className="w-28 border border-black px-2 py-1" />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px]">Bring this card to every paper. Reach the room 15 minutes before the start. Mobile phones are not allowed.</p>
      <footer className="mt-6 flex items-end justify-between text-xs">
        <span className="border-t border-black px-6 pt-1">Class teacher</span>
        <span className="flex flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {signature ? <img src={signature} alt="Principal's signature" className="h-10 object-contain" /> : <span className="h-10" />}
          <span className="border-t border-black px-6 pt-1">Principal</span>
        </span>
      </footer>
    </article>
  )
}

function DeskSlips({ data }: { data: AdmitCards }) {
  return (
    <div className="grid grid-cols-2 gap-2 bg-white p-2 text-black sm:grid-cols-3 print:grid-cols-3">
      {data.students.map((s) => (
        <div key={s.studentId} className="break-inside-avoid border-2 border-black p-3 text-center">
          <div className="text-3xl font-bold tabular-nums">{s.rollNo ?? '—'}</div>
          <div className="font-semibold">{s.name}</div>
          <div className="text-xs">
            {data.exam.classLabel} {s.section} · {data.exam.name}
          </div>
        </div>
      ))}
    </div>
  )
}

export function AdmitCardPage() {
  const router = useRouter()
  const params = useSearchParams()
  const classes = useClassList()
  const classId = params.get('classId') ?? ''
  const examId = params.get('examId') ?? ''
  const section = params.get('section') ?? ''
  const view = params.get('view') ?? 'cards'
  const exams = useExams(classId)
  const data = useAdmitCards(examId, section)
  const settings = useIdCardSettings()
  const sign = useSignature(settings.data?.signature)
  const cls = (classes.data ?? []).find((c) => c.id === classId)
  const list = exams.data ?? []
  const exam = list.find((e) => e.id === examId)
  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    router.replace(`?${p}`)
  }
  const d = data.data
  return (
    <div className="flex flex-col gap-5">
      <div className="print:hidden">
        <PageHeader title="Admit Card" description="Admit cards with the date sheet, photo and principal's signature, and desk slips for the exam rooms. Print a whole section at once.">
          <Button onClick={() => window.print()} disabled={!d?.students.length}>
            <Printer /> Print
          </Button>
        </PageHeader>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <ClassSelect classes={classes.data ?? []} value={classId} onChange={(id) => go({ classId: id, examId: '', section: '' })} />
          <NativeSelect
            aria-label="Exam"
            className="w-44"
            disabled={!classId}
            options={classId ? list.map((e) => ({ value: e.id, label: e.name })) : []}
            placeholder={classId ? 'Pick an exam' : 'Pick a class first'}
            value={classId ? (exam?.id ?? '') : ''}
            onChange={(e) => go({ examId: e.target.value })}
          />
          {cls && exam ? <NativeSelect aria-label="Section" className="w-28" options={exam.sections} placeholder="All sections" value={section} onChange={(e) => go({ section: e.target.value })} /> : null}
          <NativeSelect aria-label="Print" className="w-36" options={['Admit cards', 'Desk slips']} value={view === 'slips' ? 'Desk slips' : 'Admit cards'} onChange={(e) => go({ view: e.target.value === 'Desk slips' ? 'slips' : 'cards' })} />
        </div>
        {d?.undated.length ? <p className="mt-3 rounded-lg bg-warning/10 p-2.5 text-sm">No date yet for {d.undated.join(', ')}. Make the date sheet under Examinations › Date Sheet first; the card says “To be announced” meanwhile.</p> : null}
      </div>
      {!examId ? (
        <EmptyState icon={IdCard} title="Pick a class and an exam" description="Cards follow the exam's papers and dates." />
      ) : data.isError ? (
        <ErrorState description={errorMessage(data.error)} onRetry={() => void data.refetch()} />
      ) : data.isLoading || !d ? (
        <Skeleton className="h-64" />
      ) : !d.students.length ? (
        <EmptyState icon={IdCard} title="No students" description="No student is placed in this class and section." />
      ) : view === 'slips' ? (
        <DeskSlips data={d} />
      ) : (
        <div className="flex flex-col gap-4">
          {d.students.map((s) => (
            <AdmitCard key={s.studentId} data={d} s={s} signature={sign.data} />
          ))}
        </div>
      )}
    </div>
  )
}
