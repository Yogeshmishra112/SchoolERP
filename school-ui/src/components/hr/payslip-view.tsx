'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useQueries } from '@tanstack/react-query'
import { ArrowLeft, FileText, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { AutoStatusBadge } from '@/components/shared/status-badge'
import { rupeesInWords } from '@/components/fees/receipt-view'
import { api, errorMessage } from '@/lib/api/client'
import { monthName, usePayrollMonth, usePayslip, type PayslipDetail } from '@/lib/api/payroll'
import { useApiScope } from '@/lib/api/scope'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'

/** A printable payslip (?id=) or every payslip of a month (?month=YYYY-MM) for bulk printing. */
export function PayslipView() {
  const params = useSearchParams()
  const id = params.get('id')
  const month = params.get('month')
  return (
    <div className="flex flex-col gap-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" render={<Link href="/hr/payroll" />} nativeButton={false} className="-ml-2">
          <ArrowLeft data-icon="inline-start" /> Payroll
        </Button>
        <Button onClick={() => window.print()}>
          <Printer data-icon="inline-start" /> Print
        </Button>
      </div>
      {id ? <Single id={id} /> : month ? <Bulk month={month} /> : <EmptyState icon={FileText} title="No payslip picked" description="Open a payslip from Payroll." />}
    </div>
  )
}

function Single({ id }: { id: string }) {
  const { data, isLoading, isError, error, refetch } = usePayslip(id)
  if (isLoading) return <Skeleton className="h-[70vh] w-full rounded-2xl" />
  if (isError || !data) return <ErrorState title="Payslip not found" description={errorMessage(error)} onRetry={() => void refetch()} />
  return <Slip slip={data} />
}

function Bulk({ month }: { month: string }) {
  const { scope, enabled } = useApiScope()
  const { data, isLoading, isError, error, refetch } = usePayrollMonth(month)
  const ids = (data?.items ?? []).flatMap((i) => (i.slip ? [i.slip.id] : []))
  const slips = useQueries({
    queries: ids.map((sid) => ({ queryKey: [...scope, 'payroll', 'slip', sid], queryFn: () => api.get<PayslipDetail>(`/payroll/payslips/${sid}`), enabled })),
  })
  const failed = slips.find((q) => q.isError)
  if (isError || failed) return <ErrorState description={errorMessage(error ?? failed?.error)} onRetry={() => void (isError ? refetch() : failed?.refetch())} />
  if (isLoading || slips.some((q) => q.isLoading)) return <Skeleton className="h-[70vh] w-full rounded-2xl" />
  if (!ids.length) return <EmptyState icon={FileText} title={`No payslips for ${monthName(month)}`} description="Create payslips first." />
  return (
    <>
      <title>{`Payslips ${monthName(month)} · SchoolERP`}</title>
      {slips.map((q) => (q.data ? <Slip key={q.data.id} slip={q.data} /> : null))}
    </>
  )
}

function Slip({ slip }: { slip: PayslipDetail }) {
  const { school } = useAuth()
  const earnings = slip.lines.filter((l) => l.type === 'Earning')
  const deductions = slip.lines.filter((l) => l.type === 'Deduction')
  const rows = Math.max(earnings.length, deductions.length)
  const s = slip.staff
  return (
    <GlassPanel strong className="mx-auto w-full max-w-3xl break-after-page p-6 print:max-w-none print:border-0 print:bg-white print:p-0 print:shadow-none sm:p-8">
      <title>{`Payslip ${slip.slipNo} · SchoolERP`}</title>
      <header className="flex flex-col items-center gap-1 border-b border-border/70 pb-4 text-center">
        <h1 className="text-xl font-semibold">{school?.name}</h1>
        <p className="text-xs text-muted-foreground">{school?.address}</p>
        <p className="mt-2 text-sm font-semibold tracking-wide uppercase">Payslip for {monthName(slip.month)}</p>
      </header>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 py-4 text-sm sm:grid-cols-3">
        <Item label="Payslip No" value={slip.slipNo} mono />
        <Item label="Status" value={<AutoStatusBadge value={slip.status} />} />
        <Item label="Session" value={slip.session ?? '—'} />
        <Item label="Employee" value={s?.name ?? '—'} />
        <Item label="Employee ID" value={s?.empCode ?? '—'} mono />
        <Item label="Designation" value={[s?.designation, s?.department].filter(Boolean).join(' · ') || '—'} />
        <Item label="Date of joining" value={formatDate(s?.joiningDate)} />
        <Item label="PAN" value={s?.pan ?? '—'} mono />
        <Item label="Bank account" value={s?.bank?.accountNo ? `${s.bank.bankName ?? ''} ••••${String(s.bank.accountNo).slice(-4)}` : '—'} />
        <Item label="Days in month" value={slip.daysInMonth} />
        <Item label="Unpaid days" value={slip.unpaidDays} />
        <Item label="Paid days" value={slip.payDays} />
      </dl>

      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-border/70 text-xs text-muted-foreground">
            <th className="py-2 text-left font-medium">Earnings</th>
            <th className="py-2 pr-6 text-right font-medium">Amount</th>
            <th className="py-2 pl-6 text-left font-medium">Deductions</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i} className="border-b border-border/40">
              <td className="py-2">{earnings[i]?.name ?? ''}</td>
              <td className="py-2 pr-6 text-right tabular-nums">
                {earnings[i] ? formatINR(earnings[i].amount) : ''}
                {earnings[i] && earnings[i].full !== earnings[i].amount ? <span className="block text-xs text-muted-foreground">of {formatINR(earnings[i].full)}</span> : null}
              </td>
              <td className="py-2 pl-6">{deductions[i]?.name ?? ''}</td>
              <td className="py-2 text-right tabular-nums">{deductions[i] ? formatINR(deductions[i].amount) : ''}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <td className="pt-3">Total earnings</td>
            <td className="pt-3 pr-6 text-right tabular-nums">{formatINR(slip.earnings)}</td>
            <td className="pt-3 pl-6">Total deductions</td>
            <td className="pt-3 text-right tabular-nums">{formatINR(slip.deductions)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-border/70 px-4 py-3">
        <span className="font-semibold">Net pay</span>
        <span className="text-xl font-semibold tabular-nums">{formatINR(slip.net)}</span>
      </div>
      <p className="mt-2 text-sm">
        <span className="text-muted-foreground">In words: </span>
        {rupeesInWords(slip.net)}
      </p>
      {slip.payments.length ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Paid: {slip.payments.map((p) => `${formatINR(p.amount)} on ${formatDate(p.paidOn)} by ${p.mode}${p.reference ? ` (${p.reference})` : ''}`).join('; ')}
        </p>
      ) : null}
      {slip.remarks ? <p className="mt-2 text-sm text-muted-foreground">{slip.remarks}</p> : null}
      {slip.rejectReason ? <p className="mt-2 text-sm text-destructive">Rejected: {slip.rejectReason}</p> : null}
      <footer className="mt-12 flex justify-between text-xs text-muted-foreground">
        <span>Computer-generated payslip</span>
        <span className="border-t border-border pt-1">Authorised signatory</span>
      </footer>
    </GlassPanel>
  )
}

function Item({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? 'font-mono font-medium' : 'font-medium'}>{value}</dd>
    </div>
  )
}
