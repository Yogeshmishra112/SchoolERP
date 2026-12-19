'use client'

import Link from 'next/link'
import { Eye, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/shared/page-header'
import { DataGrid } from '@/components/screens/data-grid'
import { SUBSCRIPTION_LABEL, planOf, subscriptionState, usePlatform } from '@/lib/platform/store'
import type { ColumnSpec, Row } from '@/lib/screens/types'

const COLUMNS: ColumnSpec[] = [
  { key: 'school', header: 'School', kind: 'stacked', href: '/super-admin/schools/{id}' },
  { key: 'code', header: 'Code', kind: 'mono' },
  { key: 'city', header: 'City' },
  { key: 'board', header: 'Board', hidden: true },
  { key: 'plan', header: 'Plan' },
  { key: 'students', header: 'Students / limit', align: 'right' },
  { key: 'subscriptionEnd', header: 'Valid till', kind: 'date' },
  { key: 'subscription', header: 'Subscription', kind: 'status' },
  { key: 'status', header: 'Status', kind: 'status' },
  { key: 'admin', header: 'School admin', kind: 'stacked', hidden: true },
  { key: 'actions', header: '', kind: 'actions', actions: [{ label: 'Open', icon: Eye, href: '/super-admin/schools/{id}' }] },
]

export function SchoolsList() {
  const platform = usePlatform()
  const rows: Row[] = platform.schools.map((s) => ({
    id: s.id,
    school: { title: s.name, sub: s.address },
    code: s.code,
    city: s.city,
    board: s.board,
    plan: planOf(platform, s.planId)?.name ?? '—',
    students: `${s.studentsUsed} / ${s.studentLimit} (${s.studentLimit ? Math.round((s.studentsUsed / s.studentLimit) * 100) : 0}%)`,
    subscriptionEnd: s.subscriptionEnd,
    subscription: SUBSCRIPTION_LABEL[subscriptionState(s)],
    status: s.status === 'active' ? 'Active' : s.status === 'suspended' ? 'Suspended' : 'Inactive',
    admin: { title: s.adminName, sub: s.adminLogin },
  }))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="All Schools" description="Every school (tenant) on School AI. Open one to renew, change plan or suspend.">
        <Button render={<Link href="/super-admin/schools/new" />} nativeButton={false}>
          <Plus />
          Register school
        </Button>
      </PageHeader>
      <DataGrid
        columns={COLUMNS}
        rows={rows}
        rowHref="/super-admin/schools/{id}"
        searchPlaceholder="Search school, code, city or plan"
        exportName="schools"
        filters={[
          { key: 'plan', label: 'Plan', options: platform.plans.map((p) => p.name) },
          { key: 'subscription', label: 'Subscription', options: Object.values(SUBSCRIPTION_LABEL) },
          { key: 'status', label: 'Status', options: ['Active', 'Suspended', 'Inactive'] },
        ]}
      />
    </div>
  )
}
