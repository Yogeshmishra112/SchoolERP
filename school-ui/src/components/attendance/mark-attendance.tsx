'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ArrowLeft, CalendarDays, CheckCheck, ClipboardCheck, Lock, Search, UserRound, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import {
  dayLabel,
  isSunday,
  MARK_LABEL,
  MARK_ORDER,
  useMyClasses,
  useRegister,
  useSaveRegister,
  type Mark,
  type SectionRow,
} from '@/lib/api/attendance'
import { errorMessage } from '@/lib/api/client'
import { useAuth } from '@/lib/auth/auth-context'
import { cn } from '@/lib/utils'

/** Selected-state colours for the four marks; text stays in text tokens. */
const MARK_STYLE: Record<Mark, string> = {
  P: 'bg-success text-white border-success',
  A: 'bg-destructive text-white border-destructive',
  L: 'bg-warning text-warning-foreground border-warning',
  H: 'bg-info text-white border-info',
}

const registerHref = (s: { classId: string; section: string }, date?: string) =>
  `/attendance/mark?classId=${s.classId}&section=${encodeURIComponent(s.section)}${date ? `&date=${date}` : ''}`

/** Attendance → Mark Attendance. Without a class in the URL it lists classes; with one it opens the register. */
export function MarkAttendance() {
  const params = useSearchParams()
  const { hasPermission } = useAuth()
  const classId = params.get('classId')
  const section = params.get('section')
  const date = params.get('date') ?? undefined

  if (!hasPermission('attendance.mark')) {
    return <EmptyState icon={Lock} title="No access" description="Taking attendance needs the Attendance › Mark permission. Ask your administrator." />
  }
  return classId && section ? <RegisterView classId={classId} section={section} date={date} /> : <ClassPicker date={date} />
}

// ---- class picker -----------------------------------------------------------------------------

function ClassPicker({ date }: { date?: string }) {
  const router = useRouter()
  const { data, isLoading, isError, refetch } = useMyClasses(date)
  const pending = data?.sections.filter((s) => !s.register && s.enrolled > 0).length ?? 0

  return (
    <div className="flex flex-col gap-5">
      <title>Mark Attendance · SchoolERP</title>
      <PageHeader
        title="Mark Attendance"
        description={
          data ? `${dayLabel(data.date)} · ${data.canManage ? 'all classes' : 'your classes'} · ${pending ? `${pending} still to mark` : 'all marked'}` : 'Pick your class to open its register.'
        }
      >
        {data?.canManage ? (
          <label className="flex items-center gap-1.5 text-sm">
            <CalendarDays className="size-4 text-muted-foreground" />
            <Input
              type="date"
              value={data.date}
              max={data.today}
              onChange={(e) => e.target.value && router.replace(`/attendance/mark?date=${e.target.value}`)}
              className="h-8 w-40"
              aria-label="Attendance date"
            />
          </label>
        ) : null}
        <Button variant="outline" render={<Link href="/attendance" />} nativeButton={false}>
          Class-wise dashboard
        </Button>
      </PageHeader>

      {data && isSunday(data.date) ? (
        <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm">This date is a Sunday. Mark it only if the school was open.</p>
      ) : null}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <GlassPanel>
          <ErrorState onRetry={() => void refetch()} />
        </GlassPanel>
      ) : !data?.sections.length ? (
        <GlassPanel>
          <EmptyState
            icon={Users}
            title="No class assigned to you"
            description="You can take the register once the administrator makes you class teacher (Attendance › Class Teachers)."
          />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.sections.map((s) => (
            <ClassCard key={`${s.classId}:${s.section}`} row={s} date={date} />
          ))}
        </div>
      )}
    </div>
  )
}

function ClassCard({ row, date }: { row: SectionRow; date?: string }) {
  const r = row.register
  return (
    <GlassPanel className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-lg font-semibold">{row.label}</p>
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <UserRound className="size-3" />
            {row.classTeacher?.name ?? 'No class teacher'}
          </p>
        </div>
        {r ? <StatusBadge tone="success" icon={CheckCheck}>Marked</StatusBadge> : <StatusBadge tone="warning">Not marked</StatusBadge>}
      </div>
      {r ? (
        <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
          <Count label="Present" value={r.present} />
          <Count label="Absent" value={r.absent} danger={r.absent > 0} />
          <Count label="Leave" value={r.leave} />
          <Count label="%" value={r.percent ?? 0} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{row.enrolled} students enrolled</p>
      )}
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="truncate text-xs text-muted-foreground">{r ? `by ${r.takenByName}` : ''}</span>
        <Button size="sm" variant={r ? 'outline' : 'default'} disabled={!row.enrolled} render={<Link href={registerHref(row, date)} />} nativeButton={false}>
          <ClipboardCheck data-icon="inline-start" />
          {r ? 'View / correct' : 'Take register'}
        </Button>
      </div>
    </GlassPanel>
  )
}

function Count({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="rounded-lg bg-muted/50 px-1 py-1.5">
      <p className={cn('text-base font-semibold tabular-nums', danger && 'text-destructive')}>{value}</p>
      <p className="text-muted-foreground">{label}</p>
    </div>
  )
}

// ---- register ---------------------------------------------------------------------------------

function RegisterView({ classId, section, date }: { classId: string; section: string; date?: string }) {
  const { data, isLoading, isError, error, refetch } = useRegister(classId, section, date)
  const back = date ? `/attendance/mark?date=${date}` : '/attendance/mark'

  if (isLoading) return <Skeleton className="h-[70vh] w-full rounded-2xl" />
  if (isError || !data) {
    return (
      <GlassPanel>
        <ErrorState title="Could not open this register" description={errorMessage(error)} onRetry={() => void refetch()} />
        <div className="flex justify-center pb-6">
          <Button variant="ghost" render={<Link href={back} />} nativeButton={false}>
            <ArrowLeft data-icon="inline-start" /> Back to classes
          </Button>
        </div>
      </GlassPanel>
    )
  }
  // Keyed so a fresh load (another date, or after saving) resets the marks being edited.
  return <RegisterForm key={`${data.classId}:${data.section}:${data.date}:${data.register?.updatedAt ?? 'new'}`} data={data} back={back} />
}

function RegisterForm({ data, back }: { data: NonNullable<ReturnType<typeof useRegister>['data']>; back: string }) {
  const router = useRouter()
  const save = useSaveRegister()
  const initial = useMemo(() => new Map(data.students.map((s) => [s.studentId, s.status ?? 'P'] as const)), [data])
  const [marks, setMarks] = useState<Map<string, Mark>>(initial)
  const [remarks, setRemarks] = useState<Map<string, string>>(() => new Map(data.students.map((s) => [s.studentId, s.remark ?? ''])))
  const [q, setQ] = useState('')
  const locked = !data.editable

  const counts = useMemo(() => {
    const c: Record<Mark, number> = { P: 0, A: 0, L: 0, H: 0 }
    for (const m of marks.values()) c[m]++
    return c
  }, [marks])
  const dirty = data.students.some((s) => marks.get(s.studentId) !== (s.status ?? 'P') || (remarks.get(s.studentId) ?? '') !== (s.remark ?? '')) || !data.register

  const term = q.trim().toLowerCase()
  const shown = term
    ? data.students.filter((s) => s.name.toLowerCase().includes(term) || String(s.rollNo ?? '').includes(term) || s.admissionNo.toLowerCase().includes(term))
    : data.students

  const set = (id: string, m: Mark) => setMarks((prev) => new Map(prev).set(id, m))
  const allPresent = () => setMarks(new Map(data.students.map((s) => [s.studentId, 'P'])))

  async function submit() {
    try {
      const saved = await save.mutateAsync({
        classId: data.classId,
        section: data.section,
        date: data.date,
        marks: data.students.map((s) => {
          const status = marks.get(s.studentId) ?? 'P'
          const remark = status === 'P' ? '' : (remarks.get(s.studentId) ?? '').trim()
          return remark ? { studentId: s.studentId, status, remark } : { studentId: s.studentId, status }
        }),
      })
      const r = saved.register!
      toast.success(`${data.label} saved: ${r.present} present, ${r.absent} absent${r.leave ? `, ${r.leave} on leave` : ''}.`)
      router.push(back)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <title>{`${data.label} register · SchoolERP`}</title>
      <PageHeader title={`${data.label} · Attendance register`} description={`${dayLabel(data.date)} · ${data.students.length} students`}>
        <Button variant="ghost" render={<Link href={back} />} nativeButton={false}>
          <ArrowLeft data-icon="inline-start" /> Classes
        </Button>
      </PageHeader>

      {data.register ? (
        <p className="rounded-xl border border-info/20 bg-info/5 px-3 py-2 text-sm text-muted-foreground">
          Already submitted by <span className="font-medium text-foreground">{data.register.takenByName}</span>. {locked ? '' : 'Saving again replaces it.'}
        </p>
      ) : null}
      {locked ? (
        <p className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
          <Lock className="size-4 shrink-0" /> {data.lockedReason} This register is read only.
        </p>
      ) : null}

      <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, roll or admission no." className="pl-8" aria-label="Search students" />
          </div>
          {!locked ? (
            <Button variant="outline" size="sm" onClick={allPresent}>
              <CheckCheck data-icon="inline-start" /> Mark all present
            </Button>
          ) : null}
        </div>

        <ul className="divide-y divide-border/60">
          {shown.map((s) => {
            const m = marks.get(s.studentId) ?? 'P'
            return (
              <li key={s.studentId} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold tabular-nums">{s.rollNo ?? '–'}</span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{s.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.admissionNo}
                      {s.fatherName ? ` · S/D of ${s.fatherName}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 sm:items-end">
                  <div role="radiogroup" aria-label={`Attendance for ${s.name}`} className="grid grid-cols-4 gap-1.5 sm:flex">
                    {MARK_ORDER.map((code) => (
                      <button
                        key={code}
                        type="button"
                        role="radio"
                        aria-checked={m === code}
                        disabled={locked}
                        onClick={() => set(s.studentId, code)}
                        title={MARK_LABEL[code]}
                        className={cn(
                          'h-9 min-w-11 rounded-lg border px-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed',
                          m === code ? MARK_STYLE[code] : 'border-border bg-background text-muted-foreground hover:bg-muted',
                          locked && m !== code && 'opacity-40',
                        )}
                      >
                        <span className="sm:hidden">{MARK_LABEL[code]}</span>
                        <span className="hidden sm:inline">{code}</span>
                      </button>
                    ))}
                  </div>
                  {m !== 'P' && !locked ? (
                    <Input
                      value={remarks.get(s.studentId) ?? ''}
                      onChange={(e) => setRemarks((prev) => new Map(prev).set(s.studentId, e.target.value))}
                      maxLength={120}
                      placeholder="Reason (optional)"
                      className="h-7 text-xs sm:w-64"
                      aria-label={`Reason for ${s.name}`}
                    />
                  ) : m !== 'P' && remarks.get(s.studentId) ? (
                    <p className="text-xs text-muted-foreground">{remarks.get(s.studentId)}</p>
                  ) : null}
                </div>
              </li>
            )
          })}
          {!shown.length ? <li className="py-8 text-center text-sm text-muted-foreground">No student matches “{q}”.</li> : null}
        </ul>
      </GlassPanel>

      <div className="sticky bottom-2 z-20 rounded-2xl border border-border/60 bg-background/90 shadow-lg backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap gap-3 text-sm tabular-nums">
            <span>
              <span className="font-semibold text-success">{counts.P}</span> present
            </span>
            <span>
              <span className="font-semibold text-destructive">{counts.A}</span> absent
            </span>
            <span>
              <span className="font-semibold">{counts.L}</span> leave
            </span>
            <span>
              <span className="font-semibold">{counts.H}</span> half day
            </span>
          </div>
          {!locked ? (
            <Button onClick={submit} disabled={save.isPending || !dirty}>
              <ClipboardCheck data-icon="inline-start" />
              {save.isPending ? 'Saving…' : data.register ? 'Save changes' : 'Submit attendance'}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
