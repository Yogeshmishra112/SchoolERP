'use client'

import { IndianRupee, Printer, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { SubscriptionBadge, UsageMeter, dueText } from '@/components/platform/shared'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'
import { planOf, refreshPlatform, subscriptionState, usePlatform } from '@/lib/platform/store'
import { ErrorState } from '@/components/shared/error-state'
import { Skeleton } from '@/components/ui/skeleton'

/** School view of what the super admin set: plan, limit, validity and invoices. */
export function BillsUsage() {
  const { school } = useAuth()
  const platform = usePlatform('school', school?.id)
  const record = platform.schools.find((s) => s.id === school?.id)
  const plan = record ? planOf(platform, record.planId) : undefined
  const used = record?.studentsUsed ?? 0
  const expired = record ? subscriptionState(record) === 'expired' : false

  return (
    <div className="flex flex-col gap-5">
      <title>Bills & Usage · School AI</title>
      <PageHeader
        title="Bills & Usage"
        description="Subscription is separate from the academic session: an unpaid bill never marks the session expired."
      >
        <Button variant="outline" onClick={() => toast.info('Online payment is not part of the demo. Ribhava records your payment.')}>
          <IndianRupee />
          Pay now
        </Button>
      </PageHeader>

      {!platform.loaded ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : platform.error && !record ? (
        <ErrorState description={`Could not load the subscription. ${platform.error}`} onRetry={() => void refreshPlatform('school', school?.id)} />
      ) : record ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Plan" value={plan?.name ?? '—'} icon={IndianRupee} tone="primary" hint={plan ? `${formatINR(plan.pricePerStudent)} / student / year` : undefined} />
            <StatCard label="Student limit" value={record.studentLimit} icon={Users} tone="info" />
            <StatCard label="Students this session" value={used} icon={Users} tone={used > record.studentLimit ? 'danger' : 'success'} />
            <StatCard label={expired ? 'Expired on' : 'Valid till'} value={formatDate(record.subscriptionEnd)} icon={IndianRupee} tone={expired ? 'danger' : 'success'} hint={dueText(record.subscriptionEnd)} />
          </div>

          <GlassPanel className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Usage</h2>
              <SubscriptionBadge school={record} />
            </div>
            <UsageMeter used={used} limit={record.studentLimit} />
            <p className="text-xs text-muted-foreground">Need more students or another module? Raise a ticket and Ribhava will change your plan.</p>
          </GlassPanel>

          <GlassPanel className="p-4">
            <h2 className="mb-3 font-semibold">Invoices</h2>
            {record.payments.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead className="text-right">Limit</TableHead>
                    <TableHead>Paid by</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {record.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs">{p.invoiceNo}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatDate(p.date)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{p.period.split(' → ').map((d) => formatDate(d)).join(' → ')}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.studentLimit}</TableCell>
                      <TableCell>{p.mode}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatINR(p.amount)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon-sm" aria-label={`Print invoice ${p.invoiceNo}`} onClick={() => toast.info('Invoice print is not specified yet.')}>
                          <Printer />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">No invoices yet.</p>
            )}
          </GlassPanel>
        </>
      ) : (
        <GlassPanel className="p-6 text-center text-sm text-muted-foreground">No subscription found for this school.</GlassPanel>
      )}
    </div>
  )
}
