'use client'

import { CalendarPlus } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/shared/page-header'
import { DataGrid } from '@/components/screens/data-grid'
import { dueText, daysUntil } from '@/components/platform/shared'
import { SUBSCRIPTION_LABEL, planOf, subscriptionState, usePlatform } from '@/lib/platform/store'
import type { ColumnSpec, Row } from '@/lib/screens/types'

const RENEWAL_COLS: ColumnSpec[] = [
  { key: 'school', header: 'School', kind: 'stacked', href: '/super-admin/schools/{id}' },
  { key: 'plan', header: 'Plan' },
  { key: 'limit', header: 'Student limit', kind: 'number' },
  { key: 'start', header: 'From', kind: 'date' },
  { key: 'end', header: 'Valid till', kind: 'date' },
  { key: 'left', header: 'Days left' },
  { key: 'subscription', header: 'Subscription', kind: 'status' },
  { key: 'actions', header: '', kind: 'actions', actions: [{ label: 'Renew', icon: CalendarPlus, href: '/super-admin/schools/{id}' }] },
]

const PAYMENT_COLS: ColumnSpec[] = [
  { key: 'invoiceNo', header: 'Invoice', kind: 'mono' },
  { key: 'date', header: 'Date', kind: 'date' },
  { key: 'school', header: 'School', kind: 'stacked', href: '/super-admin/schools/{schoolId}' },
  { key: 'plan', header: 'Plan' },
  { key: 'limit', header: 'Limit', kind: 'number' },
  { key: 'period', header: 'Period' },
  { key: 'mode', header: 'Mode' },
  { key: 'reference', header: 'Reference', kind: 'mono', hidden: true },
  { key: 'amount', header: 'Amount', kind: 'money' },
]

export function Subscriptions() {
  const platform = usePlatform()

  const renewals: Row[] = platform.schools
    .filter((s) => s.status === 'active')
    .sort((a, b) => a.subscriptionEnd.localeCompare(b.subscriptionEnd))
    .map((s) => ({
      id: s.id,
      school: { title: s.name, sub: s.code },
      plan: planOf(platform, s.planId)?.name ?? '—',
      limit: s.studentLimit,
      start: s.subscriptionStart,
      end: s.subscriptionEnd,
      left: daysUntil(s.subscriptionEnd) < 0 ? dueText(s.subscriptionEnd) : `${daysUntil(s.subscriptionEnd)} days`,
      subscription: SUBSCRIPTION_LABEL[subscriptionState(s)],
    }))

  const payments: Row[] = platform.schools
    .flatMap((s) => s.payments.map((p) => ({ p, s })))
    .sort((a, b) => b.p.date.localeCompare(a.p.date))
    .map(({ p, s }) => ({
      id: p.id,
      schoolId: s.id,
      invoiceNo: p.invoiceNo,
      date: p.date,
      school: { title: s.name, sub: s.code },
      plan: planOf(platform, p.planId)?.name ?? '—',
      limit: p.studentLimit,
      period: p.period.replaceAll('-', '/').replace(' → ', ' – '),
      mode: p.mode,
      reference: p.reference || '—',
      amount: p.amount,
    }))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Subscriptions" description="Renewals across all schools and every payment recorded. Renew from a school’s page." />
      <Tabs defaultValue="renewals" className="gap-4">
        <TabsList variant="line" className="h-9 w-fit justify-start border-b border-border/70 pb-0">
          <TabsTrigger value="renewals" className="flex-none px-3">
            Renewals
          </TabsTrigger>
          <TabsTrigger value="payments" className="flex-none px-3">
            Payments
          </TabsTrigger>
        </TabsList>
        <TabsContent value="renewals">
          <DataGrid
            columns={RENEWAL_COLS}
            rows={renewals}
            rowHref="/super-admin/schools/{id}"
            exportName="renewals"
            searchPlaceholder="Search school or plan"
            filters={[{ key: 'subscription', label: 'Subscription', options: Object.values(SUBSCRIPTION_LABEL) }]}
          />
        </TabsContent>
        <TabsContent value="payments">
          <DataGrid
            columns={PAYMENT_COLS}
            rows={payments}
            exportName="subscription-payments"
            searchPlaceholder="Search invoice, school or reference"
            filters={[
              { key: 'plan', label: 'Plan', options: platform.plans.map((p) => p.name) },
              { key: 'mode', label: 'Mode', options: ['UPI', 'NEFT', 'Cheque', 'Cash', 'Complimentary'] },
            ]}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
