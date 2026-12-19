'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import {
  RefreshCw,
  ArrowDown,
  ArrowUp,
  Bell,
  Cake,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  IndianRupee,
  Eye,
  EyeOff,
  GripVertical,
  Megaphone,
  Plus,
  RotateCcw,
  Send,
  Settings2,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StatusBadge } from '@/components/shared/status-badge'
import { FormDialog } from '@/components/screens/form-dialog'
import { useAttendanceSummary } from '@/lib/api/attendance'
import { useStaffRegister } from '@/lib/api/hr'
import { useNotices } from '@/lib/api/communication'
import { MyDay } from './my-day'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR, formatNumber, maskAmount } from '@/lib/format'
import { Skeleton } from '@/components/ui/skeleton'
import { useCollectionReport, useDashboard } from '@/lib/api/dashboard'
import { localToday } from '@/lib/api/dates'
import { errorMessage } from '@/lib/api/client'
import type { FormSpec } from '@/lib/screens/types'
import { cn } from '@/lib/utils'
import { MonthlyBars, SegmentBar } from './charts'
import { useDayBook, useLedger } from '@/lib/api/accounts'
import { SetupBanner } from '@/components/onboarding/getting-started-page'

// ------------------------------------------------------------------ data

const EVENTS = [
  { date: '2026-12-15', title: 'Science exhibition (classes 6–8)' },
  { date: '2026-12-17', title: 'Parent–teacher meeting' },
  { date: '2026-12-19', title: 'Annual Sports Meet' },
  { date: '2026-12-20', title: 'Annual Sports Meet' },
  { date: '2026-12-25', title: 'Christmas (holiday)' },
  { date: '2026-12-31', title: 'Winter vacation begins' },
]

const ANNOUNCEMENTS = [
  { title: 'Class-wise due slip access for staff', date: '2026-12-14', isNew: true },
  { title: 'Winter timing from 1 December', date: '2026-11-30', isNew: false },
  { title: 'New report card templates', date: '2026-11-17', isNew: false },
]


const EVENT_FORM: FormSpec = {
  title: 'Add Event',
  sections: [
    {
      fields: [
        { name: 'title', label: 'Title', type: 'text', required: true, span: 2 },
        { name: 'from', label: 'From', type: 'date', required: true, defaultValue: localToday() },
        { name: 'to', label: 'To', type: 'date' },
        { name: 'holiday', label: 'Holiday', type: 'switch' },
      ],
    },
  ],
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']


// ------------------------------------------------------------------ card shell

function DashCard({ title, icon: Icon, action, children, className }: { title: string; icon?: typeof Bell; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <GlassPanel className={cn('flex flex-col gap-3 p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          {Icon ? <Icon className="size-4 text-primary" /> : null}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </GlassPanel>
  )
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'danger' }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted/40 px-3 py-2">
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-base font-semibold tabular-nums', tone === 'success' && 'text-success', tone === 'danger' && 'text-destructive')}>{value}</p>
    </div>
  )
}

// ------------------------------------------------------------------ cards

function AnnouncementsCard() {
  return (
    <DashCard
      title="Latest announcements"
      icon={Megaphone}
      action={
        <Button variant="link" size="sm" render={<Link href="/communication/whats-new" />} nativeButton={false}>
          View all
        </Button>
      }
    >
      <ul className="flex flex-col gap-2">
        {ANNOUNCEMENTS.map((a) => (
          <li key={a.title} className="flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/40">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{a.title}</p>
              <p className="text-xs text-muted-foreground">{formatDate(a.date)}</p>
            </div>
            {a.isNew ? <StatusBadge tone="primary">New</StatusBadge> : null}
          </li>
        ))}
      </ul>
    </DashCard>
  )
}

function useSessionInfo() {
  const { sessions, sessionId } = useAuth()
  const s = sessions.find((x) => x.id === sessionId)
  return { name: s?.name ?? '', start: s?.startDate?.slice(0, 10), end: s?.endDate?.slice(0, 10) }
}

/** Months of the session up to this month (or the session end, if it is over). */
function sessionMonths(start?: string, end?: string, today = localToday()) {
  if (!start || !end) return []
  const last = (today < end ? today : end).slice(0, 7)
  const out: string[] = []
  let [y, m] = start.slice(0, 7).split('-').map(Number) as [number, number]
  for (let key = start.slice(0, 7); key <= last && out.length < 24; ) {
    out.push(key)
    m++
    if (m > 12) {
      m = 1
      y++
    }
    key = `${y}-${String(m).padStart(2, '0')}`
  }
  return out
}

function CardLoading() {
  return <Skeleton className="h-24 w-full rounded-xl" />
}

/** A card whose data did not load: says so (not "no access") and offers a retry. */
function CardError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl bg-destructive/5 p-3 text-sm">
      <p className="text-destructive">Could not load this card. {errorMessage(error)}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        <RefreshCw data-icon="inline-start" />
        Try again
      </Button>
    </div>
  )
}

function NoAccess({ what }: { what: string }) {
  return <p className="text-sm text-muted-foreground">You do not have access to {what}.</p>
}

function StudentsCard() {
  const { data, isLoading, error, refetch } = useDashboard()
  const active = data?.students?.active ?? 0
  const fresh = data?.admissions?.byMonth.reduce((n, m) => n + m.count, 0) ?? 0
  return (
    <DashCard
      title="Students"
      action={
        <Button size="sm" render={<Link href="/student-management/students/create-student" />} nativeButton={false}>
          <UserPlus data-icon="inline-start" />
          Add student
        </Button>
      }
    >
      {isLoading ? (
        <CardLoading />
      ) : error ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : !data?.students ? (
        <NoAccess what="student numbers" />
      ) : (
        <>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatNumber(active)}</p>
          <div className="grid grid-cols-3 gap-2">
            <Metric label="Old" value={formatNumber(Math.max(active - fresh, 0))} />
            <Metric label="New" value={formatNumber(fresh)} />
            <Metric label="% new" value={active ? `${Math.round((fresh / active) * 100)}%` : '—'} />
          </div>
        </>
      )}
    </DashCard>
  )
}

function StaffCard() {
  const { data, isLoading, error, refetch } = useDashboard()
  return (
    <DashCard
      title="Staff"
      action={
        <Button size="sm" variant="outline" render={<Link href="/hr/staff/new" />} nativeButton={false}>
          <UserPlus data-icon="inline-start" />
          Add staff
        </Button>
      }
    >
      {error && !data ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <CardLoading />
      ) : (
        <>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">{data.staff.active}</p>
          <div className="grid grid-cols-2 gap-2">
            <Metric label="Teaching" value={String(data.staff.teachers)} />
            <Metric label="Non-teaching" value={String(data.staff.active - data.staff.teachers)} />
          </div>
        </>
      )}
    </DashCard>
  )
}

function PendingCard() {
  const { data, isLoading, error, refetch } = useDashboard()
  const items = [
    data?.admissions ? { label: 'Profiles not verified', count: data.admissions.unverified, href: '/student-management/students' } : null,
    data?.enquiries ? { label: 'Enquiry follow-ups due', count: data.enquiries.followUpsDue, href: '/admission-enquiry/enquiry' } : null,
    data?.feePosition ? { label: 'Students with dues', count: data.feePosition.students.partial + data.feePosition.students.unpaid, href: '/fee-management/due-list' } : null,
  ].filter((x): x is { label: string; count: number; href: string } => !!x)
  return (
    <DashCard title="Pending Actions" icon={ClipboardCheck}>
      {isLoading ? (
        <CardLoading />
      ) : error ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : !items.length ? (
        <p className="text-sm text-muted-foreground">Nothing waiting on you.</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((i) => (
            <li key={i.label}>
              <Link href={i.href} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40">
                <span>{i.label}</span>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">{formatNumber(i.count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DashCard>
  )
}

function FeeCollectionCard() {
  const [show, setShow] = useState(false)
  const { data, isLoading, error, refetch } = useDashboard()
  const session = useSessionInfo()
  const p = data?.feePosition
  const f = data?.fees
  const rows: [string, number, ('success' | 'danger')?][] = p && f
    ? [
        ['Session fee (billed)', p.annual],
        ['Total paid', p.paid, 'success'],
        ['Balance for the year', Math.max(p.annual - p.paid, 0)],
        ['Dues till this month', p.dues, 'danger'],
        ['Collected today', f.today, 'success'],
        ['Collected this month', f.month, 'success'],
      ]
    : []
  return (
    <DashCard
      title={`Fee Collection · ${session.name}`}
      action={
        <Button variant="ghost" size="icon-sm" aria-label={show ? 'Hide amounts' : 'Show amounts'} onClick={() => setShow((v) => !v)}>
          {show ? <EyeOff /> : <Eye />}
        </Button>
      }
    >
      {isLoading ? (
        <CardLoading />
      ) : error ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : !p || !f ? (
        <NoAccess what="fee figures" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {rows.map(([label, value, tone]) => (
              <Metric key={label} label={label} value={maskAmount(value, show)} tone={show ? tone : undefined} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {p.annual ? `${Math.round((p.paid / p.annual) * 100)}% of the session fee collected. ` : ''}
            {!show ? 'Amounts are masked; use the eye button to show them.' : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" render={<Link href="/fee-management/collect" />} nativeButton={false}>
              <IndianRupee data-icon="inline-start" />
              Collect fee
            </Button>
            <Button size="sm" variant="ghost" render={<Link href="/fee-management/due-list" />} nativeButton={false}>
              <Send data-icon="inline-start" />
              Due list
            </Button>
          </div>
        </>
      )}
    </DashCard>
  )
}

function DayBookCard() {
  const today = localToday()
  const [date, setDate] = useState(today)
  const { hasPermission } = useAuth()
  const can = hasPermission('fees.report')
  const { data, isLoading, error, refetch } = useCollectionReport(date, date, can)
  // Expenses and cash in hand come from the day book (Ledger / Accounts), for those who may see it.
  const books = useDayBook(date, hasPermission('ledger.view')).data
  return (
    <DashCard
      title="Day Book"
      action={<input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} className="h-7 rounded-md border bg-transparent px-2 text-xs" aria-label="Day book date" />}
    >
      {!can ? (
        <NoAccess what="fee reports" />
      ) : error && !data ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <CardLoading />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Metric label="Fee collection" value={formatINR(data.total)} tone="success" />
            <Metric label="Receipts" value={formatNumber(data.receipts)} />
          </div>
          <p className="text-xs text-muted-foreground">
            {data.byMode.length ? data.byMode.map((m) => `${m.key} ${formatINR(m.amount)}`).join(' · ') : 'No receipts on this day.'}
            {books ? ` · Paid out ${formatINR(books.paid.total)} · Closing cash ${formatINR(books.closing.cash)}, bank ${formatINR(books.closing.bank)}` : ''}
          </p>
        </>
      )}
      <Button size="sm" variant="ghost" className="self-start" render={<Link href="/fee-management/fee-invoice" />} nativeButton={false}>
        Open receipts
      </Button>
    </DashCard>
  )
}

function AdmissionStatsCard() {
  const { data, isLoading, error, refetch } = useDashboard()
  const session = useSessionInfo()
  const counts = new Map((data?.admissions?.byMonth ?? []).map((m) => [m.month, m.count]))
  const chart = sessionMonths(session.start, session.end).map((key) => ({ month: MONTH_SHORT[Number(key.slice(5)) - 1]!, admissions: counts.get(key) ?? 0 }))
  const total = [...counts.values()].reduce((n, c) => n + c, 0)
  return (
    <DashCard title="Admission Stats" action={<span className="text-xs text-muted-foreground">{total} new this session</span>}>
      {isLoading ? <CardLoading /> : error ? <CardError error={error} onRetry={() => void refetch()} /> : !data?.admissions ? <NoAccess what="admissions" /> : <MonthlyBars data={chart} dataKey="admissions" name="New admissions" />}
    </DashCard>
  )
}

function FeeStatusCard() {
  const { data, isLoading, error, refetch } = useDashboard()
  const s = data?.feePosition?.students
  return (
    <DashCard title="Fee Payment Status">
      {isLoading ? (
        <CardLoading />
      ) : error ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : !s ? (
        <NoAccess what="fee figures" />
      ) : (
        <SegmentBar
          parts={[
            { label: 'Fully paid', value: s.paid },
            { label: 'Partly paid', value: s.partial },
            { label: 'Not paid', value: s.unpaid },
          ]}
        />
      )}
    </DashCard>
  )
}

function PromotionCard() {
  const { data, isLoading, error, refetch } = useDashboard()
  const session = useSessionInfo()
  const rows = [
    { label: 'Active students to promote', value: data?.students?.active ?? 0 },
    { label: 'Left / TC issued', value: data?.admissions?.left ?? 0 },
  ]
  return (
    <DashCard
      title="Promotion Summary"
      action={
        <Button variant="link" size="sm" render={<Link href="/student-management/promotion-and-migration" />} nativeButton={false}>
          Open
        </Button>
      }
    >
      {isLoading ? (
        <CardLoading />
      ) : error ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : (
        <ul className="flex flex-col gap-2 text-sm">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center justify-between">
              <span className="text-muted-foreground">{r.label}</span>
              <span className="font-medium tabular-nums">{formatNumber(r.value)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">Promotion opens once the session after {session.name} is created.</p>
    </DashCard>
  )
}

function AttendanceBar({ present, absent, leave }: { present: number; absent: number; leave?: number }) {
  const total = present + absent + (leave ?? 0)
  const pct = total ? Math.round((present / total) * 100) : 0
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end justify-between">
        <p className="text-3xl font-semibold tabular-nums">{pct}%</p>
        <p className="text-xs text-muted-foreground">present today</p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Metric label="Present" value={String(present)} />
        <Metric label="Absent" value={String(absent)} />
        {leave !== undefined ? <Metric label="Leave" value={String(leave)} /> : <Metric label="Total" value={String(total)} />}
      </div>
    </div>
  )
}

function StudentAttendanceCard() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('attendance.view')
  const { data, isLoading, error, refetch } = useAttendanceSummary()
  if (!canView) {
    return (
      <DashCard title="Student Attendance">
        <p className="text-sm text-muted-foreground">You do not have access to attendance.</p>
      </DashCard>
    )
  }
  const pending = data ? data.sectionsTotal - data.sectionsMarked : 0
  return (
    <DashCard
      title="Student Attendance"
      action={
        <Button variant="link" size="sm" render={<Link href="/attendance" />} nativeButton={false}>
          Class-wise
        </Button>
      }
    >
      {error && !data ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <div className="h-24 animate-pulse rounded-xl bg-muted/50" />
      ) : data.total ? (
        <AttendanceBar present={data.present + data.halfDay} absent={data.absent} leave={data.leave} />
      ) : (
        <p className="text-sm text-muted-foreground">No register has been taken today yet.</p>
      )}
      {data ? (
        <p className="text-xs text-muted-foreground">
          {data.sectionsMarked} of {data.sectionsTotal} classes marked{pending ? ` · ${pending} pending` : ''}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {hasPermission('attendance.mark') ? (
          <Button size="sm" variant="outline" render={<Link href="/attendance/mark" />} nativeButton={false}>
            <ClipboardCheck data-icon="inline-start" />
            Mark Attendance
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" render={<Link href="/attendance" />} nativeButton={false}>
          Attendance Report
        </Button>
      </div>
    </DashCard>
  )
}

function StaffAttendanceCard() {
  const { hasPermission } = useAuth()
  const can = hasPermission('hr.view') || hasPermission('reception.view')
  const { data, isLoading, error, refetch } = useStaffRegister(localToday(), can)
  const href = hasPermission('hr.view') ? '/hr/staff-attendance' : '/reception/staff-attendance'
  return (
    <DashCard
      title="Staff Attendance"
      action={
        can ? (
          <Button size="sm" variant="outline" render={<Link href={href} />} nativeButton={false}>
            <ClipboardCheck data-icon="inline-start" />
            Mark
          </Button>
        ) : undefined
      }
    >
      {!can ? (
        <NoAccess what="the staff register" />
      ) : error && !data ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <CardLoading />
      ) : (
        <>
          <AttendanceBar present={data.counts.present + data.counts.halfDay} absent={data.counts.absent} leave={data.counts.leave} />
          {data.counts.unmarked ? <p className="text-xs text-muted-foreground">{data.counts.unmarked} of {data.counts.total} not marked yet</p> : null}
        </>
      )}
    </DashCard>
  )
}

function CalendarCard() {
  const [cursor, setCursor] = useState({ y: Number(localToday().slice(0, 4)), m: Number(localToday().slice(5, 7)) - 1 })
  const [addOpen, setAddOpen] = useState(false)
  const first = new Date(Date.UTC(cursor.y, cursor.m, 1)).getUTCDay()
  const days = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate()
  const key = (d: number) => `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const move = (delta: number) =>
    setCursor((c) => {
      const m = c.m + delta
      return { y: c.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 }
    })
  const todays = EVENTS.filter((e) => e.date === localToday())
  return (
    <DashCard
      title="Calendar"
      action={
        <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
          <CalendarPlus data-icon="inline-start" />
          Add Event
        </Button>
      }
    >
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => move(-1)}>
          <ChevronLeft />
        </Button>
        <p className="text-sm font-medium">
          {MONTH_SHORT[cursor.m]} {cursor.y}
        </p>
        <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => move(1)}>
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i} className="py-1 text-muted-foreground">
            {d}
          </span>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const k = key(i + 1)
          const has = EVENTS.some((e) => e.date === k)
          const isToday = k === localToday()
          return (
            <span
              key={k}
              title={EVENTS.filter((e) => e.date === k).map((e) => e.title).join(', ') || undefined}
              className={cn('relative rounded-md py-1 tabular-nums', isToday ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-muted/50')}
            >
              {i + 1}
              {has && !isToday ? <span className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-primary" /> : null}
            </span>
          )
        })}
      </div>
      <div className="border-t pt-2">
        <p className="mb-1 text-xs font-medium text-muted-foreground">Today&apos;s events</p>
        {todays.length ? todays.map((e) => <p key={e.title} className="text-sm">{e.title}</p>) : <p className="text-sm text-muted-foreground">No events today</p>}
      </div>
      <FormDialog form={EVENT_FORM} open={addOpen} onOpenChange={setAddOpen} />
    </DashCard>
  )
}

function EventsWishesCard() {
  const today = localToday()
  const { data } = useDashboard()
  const upcoming = EVENTS.filter((e) => e.date >= today).slice(0, 4)
  const birthdays = (data?.birthdays ?? []).slice(0, 5)
  return (
    <DashCard title="Today's Events" icon={Cake}>
      <ul className="flex flex-col gap-1.5">
        {upcoming.map((e) => (
          <li key={e.date + e.title} className="flex items-center justify-between gap-2 text-sm">
            <span className="truncate">{e.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{e.date === today ? 'Today' : formatDate(e.date)}</span>
          </li>
        ))}
        {!upcoming.length ? <li className="text-sm text-muted-foreground">No upcoming events</li> : null}
      </ul>
      <div className="border-t pt-2">
        <p className="mb-1 text-xs font-medium text-muted-foreground">Birthdays today</p>
        {birthdays.length ? (
          <ul className="flex flex-col gap-1">
            {birthdays.map((b) => (
              <li key={b.id} className="text-sm">
                <Link href={`/student-management/students/${b.id}`} className="hover:underline">
                  🎂 {b.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No birthdays today</p>
        )}
      </div>
    </DashCard>
  )
}

function NoticeBoardCard() {
  const q = useNotices('board')
  const items = q.data?.items.slice(0, 4) ?? []
  return (
    <DashCard
      title={q.data?.unread ? `Notice Board · ${q.data.unread} new` : 'Notice Board'}
      icon={Bell}
      action={
        q.data?.canPost ? (
          <Button size="sm" variant="outline" render={<Link href="/communication/notice-board" />} nativeButton={false}>
            <Plus data-icon="inline-start" />
            Add New
          </Button>
        ) : undefined
      }
    >
      {q.isLoading ? (
        <CardLoading />
      ) : q.error ? (
        <CardError error={q.error} onRetry={() => void q.refetch()} />
      ) : !items.length ? (
        <p className="text-sm text-muted-foreground">No notices on the board.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((n) => (
            <li key={n.id}>
              <Link href="/communication/notice-board" className="block rounded-lg px-2 py-1.5 hover:bg-muted/40">
                <div className="flex items-center justify-between gap-2">
                  <p className={`truncate text-sm ${n.read ? '' : 'font-semibold'}`}>{n.title}</p>
                  <StatusBadge tone={n.category === 'Urgent' ? 'danger' : 'info'}>{n.category}</StatusBadge>
                </div>
                <p className="text-xs text-muted-foreground">{formatDate(n.publishOn)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DashCard>
  )
}

function CollectionExpenseCard() {
  const session = useSessionInfo()
  const { hasPermission } = useAuth()
  const today = localToday()
  const to = session.end && session.end < today ? session.end : today
  const { data, isLoading, error, refetch } = useCollectionReport(session.start, to, hasPermission('fees.report'))
  const ledger = useLedger(session.start ?? '', to, hasPermission('ledger.report')).data
  const byMonth = new Map<string, number>()
  for (const d of data?.byDay ?? []) byMonth.set(d.key.slice(0, 7), (byMonth.get(d.key.slice(0, 7)) ?? 0) + d.amount)
  const chart = sessionMonths(session.start, session.end).map((key) => ({ month: MONTH_SHORT[Number(key.slice(5)) - 1]!, collection: Math.round(byMonth.get(key) ?? 0) }))
  return (
    <DashCard title={`Monthly Fee Collection · ${session.name}`}>
      {!hasPermission('fees.report') ? (
        <NoAccess what="fee reports" />
      ) : error && !data ? (
        <CardError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <CardLoading />
      ) : (
        <>
          <div className={ledger ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2'}>
            <Metric label="Collected this session" value={formatINR(data.total)} tone="success" />
            <Metric label="Receipts" value={formatNumber(data.receipts)} />
            {ledger ? <Metric label="Expenses this session" value={formatINR(ledger.expense.reduce((n, e) => n + e.amount, 0))} /> : null}
          </div>
          <MonthlyBars data={chart} dataKey="collection" name="Fee collection" />
          <p className="text-xs text-muted-foreground">
            Bars show fee collection.{' '}
            {ledger ? (
              <Link href="/ledger-account/ledger-report" className="text-primary hover:underline">
                Income against expenses month by month
              </Link>
            ) : null}
          </p>
        </>
      )}
    </DashCard>
  )
}

// ------------------------------------------------------------------ layout & settings

type CardDef = { id: string; title: string; span?: 2; render: () => ReactNode }

const CARDS: CardDef[] = [
  { id: 'announcements', title: 'Latest announcements', render: () => <AnnouncementsCard /> },
  { id: 'students', title: 'Students', render: () => <StudentsCard /> },
  { id: 'staff', title: 'Staff', render: () => <StaffCard /> },
  { id: 'pending', title: 'Pending Actions', render: () => <PendingCard /> },
  { id: 'fee', title: 'Fee Collection', span: 2, render: () => <FeeCollectionCard /> },
  { id: 'daybook', title: 'Day Book', render: () => <DayBookCard /> },
  { id: 'admissions', title: 'Admission Stats', render: () => <AdmissionStatsCard /> },
  { id: 'feestatus', title: 'Fee Payment Status', render: () => <FeeStatusCard /> },
  { id: 'promotion', title: 'Promotion Summary', render: () => <PromotionCard /> },
  { id: 'studentatt', title: 'Student Attendance', render: () => <StudentAttendanceCard /> },
  { id: 'staffatt', title: 'Staff Attendance', render: () => <StaffAttendanceCard /> },
  { id: 'calendar', title: 'Calendar', render: () => <CalendarCard /> },
  { id: 'events', title: "Today's Events", render: () => <EventsWishesCard /> },
  { id: 'notices', title: 'Notice Board', render: () => <NoticeBoardCard /> },
  { id: 'cve', title: 'Monthly Fee Collection', span: 2, render: () => <CollectionExpenseCard /> },
]

type Layout = { id: string; visible: boolean }[]
const STORAGE_KEY = 'schoolerp.dashboard.cards'
const DEFAULT_LAYOUT: Layout = CARDS.map((c) => ({ id: c.id, visible: true }))

function loadLayout(): Layout {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_LAYOUT
    const saved = (JSON.parse(raw) as Layout).filter((l) => CARDS.some((c) => c.id === l.id))
    const missing = DEFAULT_LAYOUT.filter((d) => !saved.some((s) => s.id === d.id))
    return [...saved, ...missing]
  } catch {
    return DEFAULT_LAYOUT
  }
}

function CardSettingsDialog({ open, onOpenChange, layout, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; layout: Layout; onSave: (l: Layout) => void }) {
  const [draft, setDraft] = useState(layout)
  const [dragId, setDragId] = useState<string | null>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the draft each time the dialog opens
    if (open) setDraft(layout)
  }, [open, layout])

  function move(from: number, to: number) {
    if (to < 0 || to >= draft.length) return
    setDraft((d) => {
      const next = [...d]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item!)
      return next
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Dashboard card settings</DialogTitle>
          <DialogDescription>Toggle what you see, and drag to reorder. Saved on this device.</DialogDescription>
        </DialogHeader>
        <ul className="flex max-h-[55vh] flex-col gap-1 overflow-y-auto pr-1">
          {draft.map((l, i) => {
            const card = CARDS.find((c) => c.id === l.id)!
            return (
              <li
                key={l.id}
                draggable
                onDragStart={() => setDragId(l.id)}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (dragId && dragId !== l.id) move(draft.findIndex((d) => d.id === dragId), i)
                }}
                onDragEnd={() => setDragId(null)}
                className={cn('flex items-center gap-2 rounded-lg border bg-background/60 px-2 py-1.5', dragId === l.id && 'opacity-50')}
              >
                <GripVertical className="size-4 cursor-grab text-muted-foreground" />
                <span className="flex-1 text-sm">{card.title}</span>
                <Button variant="ghost" size="icon-xs" aria-label={`Move ${card.title} up`} onClick={() => move(i, i - 1)} disabled={i === 0}>
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon-xs" aria-label={`Move ${card.title} down`} onClick={() => move(i, i + 1)} disabled={i === draft.length - 1}>
                  <ArrowDown />
                </Button>
                <Switch
                  checked={l.visible}
                  aria-label={`Show ${card.title}`}
                  onCheckedChange={(v) => setDraft((d) => d.map((x) => (x.id === l.id ? { ...x, visible: Boolean(v) } : x)))}
                />
              </li>
            )
          })}
        </ul>
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" onClick={() => setDraft(DEFAULT_LAYOUT)}>
            <RotateCcw data-icon="inline-start" />
            Reset to default
          </Button>
          <Button
            onClick={() => {
              onSave(draft)
              onOpenChange(false)
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clock starts after hydration
    setNow(new Date())
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!now) return <span className="tabular-nums">&nbsp;</span>
  return <span className="tabular-nums">{now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
}

export function Dashboard() {
  const { user, school } = useAuth()
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const [greeting, setGreeting] = useState('Welcome')

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- saved layout and local time are read after hydration
    setLayout(loadLayout())
    const hour = new Date().getHours()
    setGreeting(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')
  }, [])

  function save(l: Layout) {
    setLayout(l)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(l))
    toast.success('Dashboard layout saved')
  }

  const visible = layout.filter((l) => l.visible).map((l) => CARDS.find((c) => c.id === l.id)!)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {greeting}, {user?.name ?? 'there'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {school?.name ? `${school.name} · ` : ''}
            {formatDate(localToday())} · <Clock />
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
          <Settings2 data-icon="inline-start" />
          Customize
        </Button>
      </div>

      <SetupBanner />
      <MyDay />

      {visible.length ? (
        <div className="grid grid-flow-row-dense grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4 4xl:grid-cols-5">
          {visible.map((c) => (
            <div key={c.id} className={cn('min-w-0 [&>*]:h-full', c.span === 2 && 'md:col-span-2')}>
              {c.render()}
            </div>
          ))}
        </div>
      ) : (
        <GlassPanel className="p-10 text-center text-sm text-muted-foreground">All cards are hidden. Use Customize to bring them back.</GlassPanel>
      )}

      <CardSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} layout={layout} onSave={save} />
    </div>
  )
}

