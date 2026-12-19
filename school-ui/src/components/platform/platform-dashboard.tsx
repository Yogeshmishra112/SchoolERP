'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { AlarmClock, Ban, Building2, CircleCheck, GraduationCap, IndianRupee, LifeBuoy, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { PairedBars, SegmentBar } from '@/components/dashboard/charts'
import { SchoolStatusBadge, SubscriptionBadge, TicketStatusBadge, dueText, daysUntil } from '@/components/platform/shared'
import { formatDate, formatINR, formatNumber } from '@/lib/format'
import { planOf, subscriptionState, usePlatform } from '@/lib/platform/store'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function PlatformDashboard() {
  const platform = usePlatform()
  const { schools, tickets } = platform

  const stats = useMemo(() => {
    const live = schools.filter((s) => s.status === 'active')
    const payments = schools.flatMap((s) => s.payments)
    return {
      total: schools.length,
      active: live.filter((s) => subscriptionState(s) !== 'expired').length,
      expired: live.filter((s) => subscriptionState(s) === 'expired').length,
      expiring: live.filter((s) => subscriptionState(s) === 'expiring').length,
      suspended: schools.filter((s) => s.status !== 'active').length,
      students: live.reduce((n, s) => n + s.studentsUsed, 0),
      revenue2026: payments.filter((p) => p.date.startsWith('2026')).reduce((n, p) => n + p.amount, 0),
      openTickets: tickets.filter((t) => t.status !== 'Resolved').length,
      revenueByMonth: MONTHS.map((month, i) => ({
        month,
        revenue: payments.filter((p) => p.date.startsWith(`2026-${String(i + 1).padStart(2, '0')}`)).reduce((n, p) => n + p.amount, 0),
      })),
    }
  }, [schools, tickets])

  const byPlan = platform.plans.map((p) => ({ label: p.name, value: schools.filter((s) => s.planId === p.id && s.status === 'active').length }))

  const renewals = schools
    .filter((s) => s.status === 'active' && daysUntil(s.subscriptionEnd) <= 45)
    .sort((a, b) => a.subscriptionEnd.localeCompare(b.subscriptionEnd))

  const recent = [...schools].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
  const openTickets = tickets.filter((t) => t.status !== 'Resolved').slice(0, 5)
  const schoolName = (id: string) => schools.find((s) => s.id === id)?.name ?? '—'

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Super Admin" description="Every school on SchoolERP: subscriptions, renewals and support.">
        <Button render={<Link href="/super-admin/schools/new" />} nativeButton={false}>
          <Plus />
          Register school
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Schools" value={stats.total} icon={Building2} tone="primary" hint={`${stats.suspended} suspended or inactive`} href="/super-admin/schools" />
        <StatCard label="Active subscriptions" value={stats.active} icon={CircleCheck} tone="success" hint={`${stats.expiring} expiring in 30 days`} href="/super-admin/subscriptions" />
        <StatCard label="Expired, not renewed" value={stats.expired} icon={AlarmClock} tone="danger" hint="Still working — never blocked" href="/super-admin/subscriptions" />
        <StatCard label="Students on platform" value={formatNumber(stats.students)} icon={GraduationCap} tone="info" hint="Across active schools" />
        <StatCard label="Revenue in 2026" value={formatINR(stats.revenue2026)} icon={IndianRupee} tone="success" hint="Subscription payments" href="/super-admin/subscriptions" />
        <StatCard label="Open tickets" value={stats.openTickets} icon={LifeBuoy} tone="warning" hint="Open or in progress" href="/super-admin/tickets" />
        <StatCard label="Suspended" value={stats.suspended} icon={Ban} tone="neutral" hint="Only these are blocked" href="/super-admin/schools" />
        <StatCard label="Plans" value={platform.plans.filter((p) => p.active).length} icon={GraduationCap} tone="primary" hint="Offered to schools" href="/super-admin/plans" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <GlassPanel className="p-4 lg:col-span-2">
          <h2 className="font-semibold">Subscription revenue, 2026</h2>
          <p className="mb-3 text-xs text-muted-foreground">Payments recorded by month</p>
          <PairedBars data={stats.revenueByMonth} series={[{ key: 'revenue', name: 'Revenue' }]} />
        </GlassPanel>
        <GlassPanel className="p-4">
          <h2 className="font-semibold">Active schools by plan</h2>
          <p className="mb-4 text-xs text-muted-foreground">Suspended schools left out</p>
          <SegmentBar parts={byPlan} />
        </GlassPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Renewals due</h2>
              <p className="text-xs text-muted-foreground">Expired or ending in the next 45 days</p>
            </div>
            <Button variant="ghost" size="sm" render={<Link href="/super-admin/subscriptions" />} nativeButton={false}>
              View all
            </Button>
          </div>
          {renewals.length ? (
            <ul className="divide-y divide-border/60">
              {renewals.map((s) => (
                <li key={s.id}>
                  <Link href={`/super-admin/schools/${s.id}`} className="flex items-center gap-3 py-2.5 hover:text-primary">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{s.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {planOf(platform, s.planId)?.name} · ends {formatDate(s.subscriptionEnd)} · {dueText(s.subscriptionEnd)}
                      </span>
                    </span>
                    <SubscriptionBadge school={s} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No renewals due.</p>
          )}
        </GlassPanel>

        <GlassPanel className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Open tickets</h2>
              <p className="text-xs text-muted-foreground">Raised by schools from “My tickets”</p>
            </div>
            <Button variant="ghost" size="sm" render={<Link href="/super-admin/tickets" />} nativeButton={false}>
              Inbox
            </Button>
          </div>
          {openTickets.length ? (
            <ul className="divide-y divide-border/60">
              {openTickets.map((t) => (
                <li key={t.id}>
                  <Link href={`/super-admin/tickets?open=${t.id}`} className="flex items-center gap-3 py-2.5 hover:text-primary">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{t.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {t.number} · {schoolName(t.schoolId)} · {t.module}
                      </span>
                    </span>
                    <TicketStatusBadge status={t.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">No open tickets.</p>
          )}
        </GlassPanel>
      </div>

      <GlassPanel className="p-4">
        <h2 className="mb-3 font-semibold">Recently registered</h2>
        <ul className="divide-y divide-border/60">
          {recent.map((s) => (
            <li key={s.id}>
              <Link href={`/super-admin/schools/${s.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 hover:text-primary">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{s.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {s.code} · {s.city} · {s.board} · registered {formatDate(s.createdAt)}
                  </span>
                </span>
                <SchoolStatusBadge status={s.status} />
              </Link>
            </li>
          ))}
        </ul>
      </GlassPanel>
    </div>
  )
}
