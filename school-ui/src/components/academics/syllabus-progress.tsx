'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft, Check, Circle, Clock, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { monthLabel, useAcademicsMutations, useSectionProgress, useSubjects, type ChapterProgress, type ChapterStatus } from '@/lib/api/academics'
import { useApiScope } from '@/lib/api/scope'
import { formatDate } from '@/lib/format'
import { classLabel, fetchClasses } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'

const today = () => new Date().toLocaleDateString('en-CA')

const STATUS: Array<{ value: ChapterStatus; label: string; icon: typeof Check }> = [
  { value: 'NotStarted', label: 'Not started', icon: Circle },
  { value: 'InProgress', label: 'Teaching', icon: Clock },
  { value: 'Completed', label: 'Completed', icon: Check },
]

function ChapterRow({ c, section, canUpdate, thisMonth }: { c: ChapterProgress; section: string; canUpdate: boolean; thisMonth: string }) {
  const { saveProgress } = useAcademicsMutations()
  const [open, setOpen] = useState(false)
  const [d, setD] = useState({ startedOn: c.startedOn ?? '', completedOn: c.completedOn ?? '', periodsTaken: c.periodsTaken?.toString() ?? '', note: c.note ?? '' })
  const overdue = c.status !== 'Completed' && !!c.targetMonth && c.targetMonth < thisMonth
  const dueNow = c.status !== 'Completed' && c.targetMonth === thisMonth

  async function setStatus(status: ChapterStatus) {
    if (status === c.status) return
    try {
      await saveProgress.mutateAsync({ chapterId: c.id, section, status, completedOn: status === 'Completed' ? today() : undefined })
      toast.success(`${c.name}: ${STATUS.find((s) => s.value === status)!.label.toLowerCase()}.`)
      if (status === 'Completed' || status === 'InProgress') setD((x) => ({ ...x, completedOn: status === 'Completed' ? today() : '', startedOn: x.startedOn || today() }))
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function saveDetails() {
    try {
      await saveProgress.mutateAsync({
        chapterId: c.id,
        section,
        status: c.status,
        startedOn: d.startedOn || null,
        completedOn: c.status === 'Completed' ? d.completedOn || today() : null,
        periodsTaken: d.periodsTaken ? Number(d.periodsTaken) : null,
        note: d.note.trim() || null,
      })
      toast.success('Saved.')
      setOpen(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="border-t px-3 py-2.5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {c.name}
            {overdue ? (
              <StatusBadge tone="warning" className="ml-2">
                Due {monthLabel(c.targetMonth)}
              </StatusBadge>
            ) : dueNow ? (
              <StatusBadge tone="info" className="ml-2">
                Due this month
              </StatusBadge>
            ) : null}
          </p>
          <p className="text-xs text-muted-foreground">
            {[c.topics.length ? c.topics.join(', ') : null, c.periods ? `${c.periods} periods planned` : null, c.targetMonth && !overdue && !dueNow ? `finish by ${monthLabel(c.targetMonth)}` : null]
              .filter(Boolean)
              .join(' · ') || 'No topics listed'}
          </p>
          {c.status !== 'NotStarted' ? (
            <p className="text-xs text-muted-foreground">
              {c.status === 'Completed' ? `Completed ${formatDate(c.completedOn!)}` : `Started ${c.startedOn ? formatDate(c.startedOn) : ''}`}
              {c.periodsTaken != null ? ` · ${c.periodsTaken} periods taken` : ''}
              {c.updatedBy ? ` · by ${c.updatedBy}` : ''}
              {c.note ? ` · “${c.note}”` : ''}
            </p>
          ) : null}
        </div>
        <div className="flex rounded-md border p-0.5" role="radiogroup" aria-label={`Status of ${c.name}`}>
          {STATUS.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={c.status === s.value}
              disabled={!canUpdate || saveProgress.isPending}
              onClick={() => void setStatus(s.value)}
              className={cn(
                'flex items-center gap-1 rounded px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed',
                c.status === s.value ? (s.value === 'Completed' ? 'bg-success/15 text-success' : s.value === 'InProgress' ? 'bg-info/15 text-info' : 'bg-muted text-foreground') : 'text-muted-foreground hover:bg-muted/60',
              )}
            >
              <s.icon className="size-3.5" /> {s.label}
            </button>
          ))}
        </div>
        {canUpdate && c.status !== 'NotStarted' ? (
          <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)}>
            {open ? 'Close' : 'Details'}
          </Button>
        ) : null}
      </div>
      {open ? (
        <div className="mt-3 grid gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-4">
          <div className="grid gap-1">
            <Label className="text-xs">Started on</Label>
            <Input type="date" className="h-8" max={today()} value={d.startedOn} onChange={(e) => setD({ ...d, startedOn: e.target.value })} />
          </div>
          {c.status === 'Completed' ? (
            <div className="grid gap-1">
              <Label className="text-xs">Completed on</Label>
              <Input type="date" className="h-8" max={today()} value={d.completedOn} onChange={(e) => setD({ ...d, completedOn: e.target.value })} />
            </div>
          ) : null}
          <div className="grid gap-1">
            <Label className="text-xs">Periods taken</Label>
            <Input className="h-8" inputMode="numeric" value={d.periodsTaken} onChange={(e) => setD({ ...d, periodsTaken: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
          </div>
          <div className="grid gap-1 sm:col-span-4">
            <Label className="text-xs">Note (e.g. revision left, test taken)</Label>
            <Textarea rows={2} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
          </div>
          <div className="sm:col-span-4">
            <Button size="sm" disabled={saveProgress.isPending} onClick={() => void saveDetails()}>
              <Save /> Save details
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function SyllabusProgressPage() {
  const params = useSearchParams()
  const classId = params.get('classId') ?? ''
  const section = params.get('section') ?? ''
  const subjectId = params.get('subjectId') ?? ''
  const { scope, enabled } = useApiScope()
  const classes = useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
  const subjects = useSubjects()
  const p = useSectionProgress(classId, section, subjectId)
  const cls = classes.data?.find((c) => c.id === classId)
  const subject = subjects.data?.find((s) => s.id === subjectId)

  if (p.isLoading) return <Skeleton className="h-96" />
  if (p.error || !p.data) return <ErrorState title="Could not open this syllabus" description={p.error ? errorMessage(p.error) : undefined} />
  const { chapters, canUpdate, teacher, thisMonth } = p.data
  const done = chapters.filter((c) => c.status === 'Completed').length
  const due = chapters.filter((c) => c.targetMonth && c.targetMonth <= thisMonth).length
  const units = [...new Map(chapters.map((c) => [c.unitNo, c.unitName])).entries()]

  return (
    <div className="grid gap-4">
      <title>{`${subject?.name ?? 'Syllabus'} · ${cls ? classLabel(cls) : ''} ${section} · SchoolERP`}</title>
      <Button variant="ghost" size="sm" render={<Link href="/academics/syllabus" />} nativeButton={false} className="-ml-2 w-fit">
        <ArrowLeft data-icon="inline-start" /> Syllabus
      </Button>
      <GlassPanel className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <h1 className="text-xl font-semibold">
            {subject?.name} · {cls ? classLabel(cls) : ''} {section}
          </h1>
          <p className="text-sm text-muted-foreground">Teacher: {teacher ?? 'not assigned yet'}</p>
        </div>
        <div className="flex gap-6 text-sm">
          <span>
            <b className="text-lg tabular-nums">
              {done}/{chapters.length}
            </b>
            <span className="block text-xs text-muted-foreground">chapters completed</span>
          </span>
          <span>
            <b className={cn('text-lg tabular-nums', done < due && 'text-warning')}>{due}</b>
            <span className="block text-xs text-muted-foreground">should be done by {monthLabel(thisMonth)}</span>
          </span>
        </div>
      </GlassPanel>
      {!canUpdate ? <p className="text-sm text-muted-foreground">You can view this. Only the subject teacher of this section, the admin or the principal can mark chapters.</p> : null}
      {!chapters.length ? (
        <EmptyState title="No syllabus for this subject yet" description="The admin or principal adds chapters in Academics › Syllabus › Syllabus plan." />
      ) : (
        units.map(([no, name]) => (
          <GlassPanel key={no} className="overflow-hidden p-0">
            <p className="bg-muted/40 px-3 py-2 text-sm font-semibold">
              Unit {no}: {name}
            </p>
            {chapters
              .filter((c) => c.unitNo === no)
              .map((c) => (
                <ChapterRow key={`${c.id}-${c.status}-${c.updatedAt}`} c={c} section={section} canUpdate={canUpdate} thisMonth={thisMonth} />
              ))}
          </GlassPanel>
        ))
      )}
    </div>
  )
}
