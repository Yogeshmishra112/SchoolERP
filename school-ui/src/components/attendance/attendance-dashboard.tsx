'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CalendarDays, CheckCheck, ClipboardCheck, Clock, Lock, Percent, Phone, UserCheck, UserX, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { dayLabel, MARK_LABEL, useAbsentees, useAttendanceSummary, useMonthly, type Mark, type SectionRow, type Summary } from '@/lib/api/attendance'
import { useAuth } from '@/lib/auth/auth-context'
import { cn } from '@/lib/utils'

const pctTone = (p: number | null) => (p === null ? 'bg-muted' : p >= 90 ? 'bg-success' : p >= 75 ? 'bg-warning' : 'bg-destructive')

/** Attendance → Dashboard: the school at a glance for one date, class by class. */
export function AttendanceDashboard() {
  const router = useRouter()
  const params = useSearchParams()
  const { hasPermission } = useAuth()
  const date = params.get('date') ?? undefined
  const { data, isLoading, isError, refetch, isFetching } = useAttendanceSummary(date)

  if (!hasPermission('attendance.view')) {
    return <EmptyState icon={Lock} title="No access" description="The attendance dashboard needs the Attendance › View permission." />
  }

  return (
    <div className="flex flex-col gap-5">
      <title>Attendance Dashboard · School AI</title>
      <PageHeader title="Attendance Dashboard" description={data ? `${dayLabel(data.date)} · class-wise student attendance` : 'Class-wise student attendance'}>
        <label className="flex items-center gap-1.5 text-sm">
          <CalendarDays className="size-4 text-muted-foreground" />
          <Input
            type="date"
            value={data?.date ?? ''}
            max={data?.today}
            onChange={(e) => e.target.value && router.replace(`/attendance?date=${e.target.value}`)}
            className="h-8 w-40"
            aria-label="Date"
          />
        </label>
        {hasPermission('attendance.mark') ? (
          <Button render={<Link href={data && data.date !== data.today ? `/attendance/mark?date=${data.date}` : '/attendance/mark'} />} nativeButton={false}>
            <ClipboardCheck data-icon="inline-start" /> Mark attendance
          </Button>
        ) : null}
      </PageHeader>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : isError || !data ? (
        <GlassPanel>
          <ErrorState onRetry={() => void refetch()} />
        </GlassPanel>
      ) : (
        <div className={cn('flex flex-col gap-5 transition-opacity', isFetching && 'opacity-70')}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Attendance" value={data.percent === null ? '—' : `${data.percent}%`} icon={Percent} tone="primary" hint={`of ${data.total} marked`} />
            <StatCard label="Present" value={data.present + data.halfDay} icon={UserCheck} tone="success" hint={data.halfDay ? `incl. ${data.halfDay} half day` : undefined} />
            <StatCard label="Absent" value={data.absent} icon={UserX} tone="danger" />
            <StatCard label="On leave" value={data.leave} icon={Clock} tone="warning" />
            <StatCard
              label="Registers taken"
              value={`${data.sectionsMarked}/${data.sectionsTotal}`}
              icon={CheckCheck}
              tone={data.sectionsMarked >= data.sectionsTotal ? 'success' : 'info'}
              hint={data.sectionsMarked < data.sectionsTotal ? `${data.sectionsTotal - data.sectionsMarked} classes pending` : 'All classes marked'}
            />
          </div>

          <Trend data={data} />

          <Tabs defaultValue="classes" className="gap-4">
            <TabsList variant="line" className="h-9 justify-start border-b border-border/70 pb-0">
              <TabsTrigger value="classes" className="flex-none px-3">Class-wise</TabsTrigger>
              <TabsTrigger value="absentees" className="flex-none px-3">Absentees</TabsTrigger>
              <TabsTrigger value="monthly" className="flex-none px-3">Monthly register</TabsTrigger>
            </TabsList>
            <TabsContent value="classes">
              <ClassWise data={data} />
            </TabsContent>
            <TabsContent value="absentees">
              <Absentees date={data.date} sections={data.sections} />
            </TabsContent>
            <TabsContent value="monthly">
              <MonthlyRegister sections={data.sections} today={data.today} />
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  )
}

/** Last seven days as thin bars, one series; the value rides on top, hover gives the detail. */
function Trend({ data }: { data: Summary }) {
  return (
    <GlassPanel className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Last 7 days</h2>
        <span className="text-xs text-muted-foreground">% present, school-wide</span>
      </div>
      <div className="grid h-36 grid-cols-7 items-end gap-2 sm:gap-4">
        {data.trend.map((d) => (
          <div key={d.date} className="group flex h-full flex-col items-center justify-end gap-1" title={d.percent === null ? `${dayLabel(d.date)}: no registers` : `${dayLabel(d.date)}: ${d.percent}% present · ${d.absent} absent of ${d.marked}`}>
            <span className="text-xs font-medium tabular-nums text-foreground">{d.percent === null ? '—' : `${Math.round(d.percent)}%`}</span>
            <div className="relative flex w-full max-w-10 flex-1 items-end rounded-t-[4px] bg-muted/50">
              <div
                className={cn('w-full rounded-t-[4px] transition-opacity group-hover:opacity-80', d.date === data.date ? 'bg-primary' : 'bg-primary/55')}
                style={{ height: `${d.percent ?? 0}%` }}
              />
            </div>
            <span className={cn('text-[11px] text-muted-foreground', d.date === data.date && 'font-semibold text-foreground')}>{dayLabel(d.date).split(',')[0]}</span>
          </div>
        ))}
      </div>
    </GlassPanel>
  )
}

function ClassWise({ data }: { data: Summary }) {
  const [pendingOnly, setPendingOnly] = useState(false)
  const rows = data.sections.filter((s) => s.enrolled > 0 && (!pendingOnly || !s.register))
  return (
    <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
      <label className="flex items-center gap-2 self-end text-sm">
        <Switch checked={pendingOnly} onCheckedChange={setPendingOnly} /> Not marked only
      </label>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Class</TableHead>
            <TableHead>Class teacher</TableHead>
            <TableHead className="text-right">Students</TableHead>
            <TableHead className="text-right">Present</TableHead>
            <TableHead className="text-right">Absent</TableHead>
            <TableHead className="text-right">Leave</TableHead>
            <TableHead className="min-w-40">Attendance</TableHead>
            <TableHead>Taken by</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((s) => (
            <TableRow key={`${s.classId}:${s.section}`}>
              <TableCell className="font-medium">{s.label}</TableCell>
              <TableCell className="text-muted-foreground">{s.classTeacher?.name ?? '—'}</TableCell>
              <TableCell className="text-right tabular-nums">{s.enrolled}</TableCell>
              {s.register ? (
                <>
                  <TableCell className="text-right tabular-nums">{s.register.present + s.register.halfDay}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', s.register.absent > 0 && 'font-semibold text-destructive')}>{s.register.absent}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.register.leave}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <span className={cn('block h-full rounded-full', pctTone(s.register.percent))} style={{ width: `${s.register.percent ?? 0}%` }} />
                      </span>
                      <span className="w-12 text-right text-xs tabular-nums">{s.register.percent}%</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{s.register.takenByName}</TableCell>
                </>
              ) : (
                <>
                  <TableCell colSpan={4}>
                    <StatusBadge tone="warning">Not marked yet</StatusBadge>
                  </TableCell>
                  <TableCell />
                </>
              )}
            </TableRow>
          ))}
          {!rows.length ? (
            <TableRow>
              <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                Every class has been marked.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </GlassPanel>
  )
}

function SectionSelect({ sections, value, onChange, allLabel }: { sections: SectionRow[]; value: string; onChange: (v: string) => void; allLabel?: string }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Class"
      className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30 [&>option]:bg-popover"
    >
      {allLabel ? <option value="">{allLabel}</option> : null}
      {sections
        .filter((s) => s.enrolled > 0)
        .map((s) => (
          <option key={`${s.classId}:${s.section}`} value={`${s.classId}:${s.section}`}>
            {s.label}
          </option>
        ))}
    </select>
  )
}

function Absentees({ date, sections }: { date: string; sections: SectionRow[] }) {
  const [withLeave, setWithLeave] = useState(false)
  const [pick, setPick] = useState('')
  const [classId, section] = pick ? pick.split(':') : [undefined, undefined]
  const { data, isLoading, isError, refetch } = useAbsentees(date, withLeave ? 'absent-leave' : 'absent', classId, section)

  return (
    <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionSelect sections={sections} value={pick} onChange={setPick} allLabel="All classes" />
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={withLeave} onCheckedChange={setWithLeave} /> Include leave
        </label>
      </div>
      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : !data?.items.length ? (
        <EmptyState icon={Users} title="Nobody absent" description={`No absences recorded for ${dayLabel(date)}${pick ? ' in this class' : ''}.`} />
      ) : (
        <div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Class</TableHead>
                <TableHead className="text-right">Roll</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Father</TableHead>
                <TableHead>Parent mobile</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((a) => (
                <TableRow key={a.studentId}>
                  <TableCell>{a.classLabel}</TableCell>
                  <TableCell className="text-right tabular-nums">{a.rollNo ?? '—'}</TableCell>
                  <TableCell>
                    <p className="font-medium">{a.name}</p>
                    <p className="text-xs text-muted-foreground">{a.admissionNo}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{a.fatherName ?? '—'}</TableCell>
                  <TableCell>
                    <a href={`tel:${a.mobile}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                      <Phone className="size-3.5" /> {a.mobile}
                    </a>
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={a.status === 'A' ? 'danger' : 'warning'}>{MARK_LABEL[a.status]}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{a.remark ?? ''}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">{data.items.length} students</p>
        </div>
      )}
    </GlassPanel>
  )
}

const CELL: Record<Mark, string> = {
  P: 'text-success',
  A: 'bg-destructive/15 font-semibold text-destructive',
  L: 'bg-warning/20 text-foreground',
  H: 'bg-info/15 text-foreground',
}

function MonthlyRegister({ sections, today }: { sections: SectionRow[]; today: string }) {
  const first = sections.find((s) => s.enrolled > 0)
  const [pick, setPick] = useState(first ? `${first.classId}:${first.section}` : '')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [classId, section] = pick ? pick.split(':') : [null, null]
  const { data, isLoading, isError, refetch } = useMonthly(classId ?? null, section ?? null, month)
  const taken = useMemo(() => new Set(data?.takenDays ?? []), [data])

  return (
    <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <SectionSelect sections={sections} value={pick} onChange={setPick} />
        <Input type="month" value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-8 w-40" aria-label="Month" />
        <span className="ml-auto flex flex-wrap gap-3 text-xs text-muted-foreground">
          {(['P', 'A', 'L', 'H'] as Mark[]).map((m) => (
            <span key={m} className="flex items-center gap-1">
              <span className={cn('inline-flex size-5 items-center justify-center rounded text-[11px]', CELL[m])}>{m}</span> {MARK_LABEL[m]}
            </span>
          ))}
        </span>
      </div>
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError || !data ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : !data.days.length ? (
        <EmptyState icon={CalendarDays} title="Nothing yet" description="This month has not started." />
      ) : (
        <Table density="compact" className="w-max min-w-full text-xs [&_td]:px-1.5 [&_th]:px-1.5">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="sticky left-0 z-10 bg-muted">Student</TableHead>
              {data.days.map((d) => (
                <TableHead key={d} className={cn('w-7 text-center tabular-nums', !taken.has(d) && 'text-muted-foreground/50')} title={dayLabel(d)}>
                  {Number(d.slice(8))}
                </TableHead>
              ))}
              <TableHead className="text-right">P</TableHead>
              <TableHead className="text-right">A</TableHead>
              <TableHead className="text-right">%</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.students.map((s) => (
              <TableRow key={s.studentId}>
                <TableCell className="sticky left-0 z-10 max-w-48 truncate bg-card">
                  <span className="mr-1.5 text-muted-foreground tabular-nums">{s.rollNo ?? '–'}</span>
                  {s.name}
                </TableCell>
                {data.days.map((d) => {
                  const m = s.marks[d]
                  return (
                    <TableCell key={d} className="text-center">
                      {m ? (
                        <span className={cn('inline-flex size-6 items-center justify-center rounded', CELL[m])} title={`${dayLabel(d)}: ${MARK_LABEL[m]}`}>
                          {m}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/40">·</span>
                      )}
                    </TableCell>
                  )
                })}
                <TableCell className="text-right tabular-nums">{s.present + s.halfDay}</TableCell>
                <TableCell className={cn('text-right tabular-nums', s.absent > 0 && 'text-destructive')}>{s.absent}</TableCell>
                <TableCell className={cn('text-right font-medium tabular-nums', s.percent !== null && s.percent < 75 && 'text-destructive')}>{s.percent ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p className="text-xs text-muted-foreground">Faded dates had no register. Below 75% is shown in red.</p>
    </GlassPanel>
  )
}
