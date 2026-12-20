'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { BookOpenCheck, CalendarClock, ClipboardCheck, ClipboardList, Plane } from 'lucide-react'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StatusBadge } from '@/components/shared/status-badge'
import { useTracker } from '@/lib/api/academics'
import { useMyClasses } from '@/lib/api/attendance'
import { localToday } from '@/lib/api/dates'
import { LEAVE_TYPE_NAME, MARK_NAME, useMyDay } from '@/lib/api/hr'
import { useTeacherView } from '@/lib/api/timetable'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { errorMessage } from '@/lib/api/client'

/**
 * The signed-in staff member's day: periods (with substitutions), registers still to take,
 * syllabus running behind, exam duties and leave. Shown only to logins linked to a staff record.
 */
export function MyDay() {
  const me = useMyDay()
  if (!me.data?.staffId) return null
  return <MyDayPanel />
}

function MyDayPanel() {
  const { hasPermission } = useAuth()
  const today = localToday()
  const me = useMyDay().data!
  const teaches = hasPermission('academics.view')
  const tt = useTeacherView('', today, teaches)
  const classes = useMyClasses()
  const tracker = useTracker({ mine: true })

  const periods = tt.data?.schoolDay ? tt.data.today.filter((p) => !p.isBreak && (p.own || p.substitution)) : []
  // The class running now, else the next one today (a period handed to a substitute does not count).
  const now = useClock()
  const teaching = periods.filter((p) => !p.away)
  const current = teaching.find((p) => p.start <= now && now < p.end)
  const next = current ?? teaching.find((p) => p.start > now)
  const nextText = (p: (typeof periods)[number]) => (p.own ? `${p.own.classLabel} · ${p.own.subject}${p.own.room ? ` · ${p.own.room}` : ''}` : `${p.substitution!.classLabel} · substituting for ${p.substitution!.for}`)
  const ownSections = classes.data && !classes.data.canManage ? classes.data.sections : []
  const notTaken = ownSections.filter((s) => !s.register)
  const behind = (tracker.data?.rows ?? []).filter((r) => r.behind > 0)
  const upcomingLeave = (me.leave ?? []).slice(0, 3)

  return (
    <GlassPanel className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">My day</h2>
        {me.attendance ? <StatusBadge tone={me.attendance === 'P' ? 'success' : me.attendance === 'A' ? 'danger' : 'warning'}>{MARK_NAME[me.attendance]}</StatusBadge> : null}
        {tt.data?.absent ? <StatusBadge tone="info">On leave today</StatusBadge> : null}
      </div>
      {teaches && tt.data?.schoolDay && periods.length ? (
        <Link href="/academics/timetable?tab=mine" className="mb-3 flex flex-wrap items-baseline gap-x-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm hover:border-primary">
          {next ? (
            <>
              <span className="font-semibold">{current ? 'Now' : 'Next class'}:</span>
              <span className="tabular-nums">
                {next.name}, {next.start}–{next.end}
              </span>
              <span className="font-medium">{nextText(next)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">No more classes today.</span>
          )}
        </Link>
      ) : null}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Block icon={CalendarClock} title="Today's periods" href="/academics/timetable?tab=mine">
          {!teaches ? (
            <Muted>No timetable access.</Muted>
          ) : tt.isLoading ? (
            <Muted>Loading…</Muted>
          ) : tt.isError ? (
            <Muted>Could not load today&apos;s periods. {errorMessage(tt.error)}</Muted>
          ) : !tt.data?.schoolDay ? (
            <Muted>Not a school day.</Muted>
          ) : !periods.length ? (
            <Muted>No periods today.</Muted>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {periods.map((p) => (
                <li key={p.no} className="flex justify-between gap-2">
                  <span className="text-muted-foreground tabular-nums">{p.start}</span>
                  <span className="truncate text-right">
                    {p.own ? (
                      <>
                        {p.own.classLabel} · {p.own.subject}
                        {p.away ? <span className="text-muted-foreground"> (covered{p.away.substitute ? ` by ${p.away.substitute}` : ''})</span> : null}
                      </>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">
                        {p.substitution!.classLabel} · for {p.substitution!.for}
                      </span>
                    )}
                  </span>
                </li>
              ))}
              {tt.data.free.length ? <li className="text-xs text-muted-foreground">Free: {tt.data.free.join(', ')}</li> : null}
            </ul>
          )}
        </Block>

        <Block icon={ClipboardCheck} title="Attendance to take" href="/attendance/mark">
          {!ownSections.length ? (
            <Muted>You are not a class teacher.</Muted>
          ) : notTaken.length ? (
            <ul className="flex flex-col gap-1 text-sm">
              {notTaken.map((s) => (
                <li key={`${s.classId}|${s.section}`} className="text-red-600 dark:text-red-400">
                  {s.label} — not taken yet
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">All registers taken today.</p>
          )}
        </Block>

        <Block icon={BookOpenCheck} title="Syllabus behind" href="/academics/syllabus?tab=tracker">
          {tracker.isLoading ? (
            <Muted>Loading…</Muted>
          ) : tracker.isError ? (
            <Muted>Could not load the syllabus tracker. {errorMessage(tracker.error)}</Muted>
          ) : !tracker.data?.rows.length ? (
            <Muted>No subjects assigned to you.</Muted>
          ) : behind.length ? (
            <ul className="flex flex-col gap-1 text-sm">
              {behind.slice(0, 4).map((r) => (
                <li key={`${r.classId}|${r.section}|${r.subjectId}`} className="flex justify-between gap-2">
                  <span className="truncate">
                    {r.classLabel} {r.section} · {r.subject}
                  </span>
                  <span className="shrink-0 text-amber-600 dark:text-amber-400">{r.behind} behind</span>
                </li>
              ))}
              {behind.length > 4 ? <li className="text-xs text-muted-foreground">and {behind.length - 4} more</li> : null}
            </ul>
          ) : (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">On track in all {tracker.data.rows.length} subjects.</p>
          )}
        </Block>

        <Block icon={ClipboardList} title="Exam duties & leave" href="/hr/staff-leave?tab=mine">
          <ul className="flex flex-col gap-1 text-sm">
            {(me.examDuties ?? []).slice(0, 5).map((d) => (
              <li key={`${d.date}|${d.startTime}`}>
                <Link className="hover:underline" href="/exams/date-sheet?tab=duties">
                  Invigilation {formatDate(d.date)} {d.startTime !== '00:00' ? d.startTime : ''} · Room {d.room}
                </Link>
              </li>
            ))}
            {(me.examDuties?.length ?? 0) > 5 ? (
              <li>
                <Link className="text-xs text-primary hover:underline" href="/exams/date-sheet?tab=duties">
                  All {me.examDuties!.length} duties →
                </Link>
              </li>
            ) : null}
            {upcomingLeave.map((l) => (
              <li key={l.id} className="flex items-center gap-1">
                <Plane className="size-3.5 text-muted-foreground" />
                {l.type} {formatDate(l.fromDate)}
                {l.toDate !== l.fromDate ? ` – ${formatDate(l.toDate)}` : ''} <StatusBadge tone={l.status === 'Approved' ? 'success' : 'warning'}>{l.status}</StatusBadge>
              </li>
            ))}
            {!me.examDuties?.length && !upcomingLeave.length ? <Muted>No duties or leave coming up.</Muted> : null}
            <li className="pt-1 text-xs text-muted-foreground">
              Left: {(me.balances ?? []).map((b) => `${LEAVE_TYPE_NAME[b.type].split(' ')[0]} ${b.left}`).join(' · ')}
            </li>
          </ul>
        </Block>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{formatDate(today)}</span>
        <span className="flex flex-wrap gap-3">
          <Link href="/academics/homework" className={me.homeworkToCheck ? 'text-amber-600 hover:underline dark:text-amber-400' : 'hover:underline'}>
            Homework to check: {me.homeworkToCheck ?? 0}
          </Link>
          <Link href="/reception/complaints" className={me.complaintsAssigned ? 'text-amber-600 hover:underline dark:text-amber-400' : 'hover:underline'}>
            Complaints with you: {me.complaintsAssigned ?? 0}
          </Link>
        </span>
      </div>
    </GlassPanel>
  )
}

function Block({ icon: Icon, title, href, children }: { icon: typeof CalendarClock; title: string; href: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border/60 p-3">
      <Link href={href} className="flex items-center gap-2 text-sm font-medium hover:underline">
        <Icon className="size-4 text-muted-foreground" />
        {title}
      </Link>
      {children}
    </div>
  )
}

function Muted({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

/** The time now as HH:MM (24-hour, like the bell times), updated every half minute. */
function useClock() {
  const read = () => new Date().toTimeString().slice(0, 5)
  const [now, setNow] = useState(read)
  useEffect(() => {
    const t = setInterval(() => setNow(read()), 30_000)
    return () => clearInterval(t)
  }, [])
  return now
}
