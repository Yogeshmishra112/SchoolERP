'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { ArrowLeft, Ban, IndianRupee, Printer, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { monthLabel, useBounceReceipt, useCancelReceipt, useReceipt } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function below1000(n: number): string {
  const h = Math.floor(n / 100)
  const r = n % 100
  const rest = r < 20 ? ONES[r]! : `${TENS[Math.floor(r / 10)]}${r % 10 ? ` ${ONES[r % 10]}` : ''}`
  return [h ? `${ONES[h]} Hundred` : '', rest].filter(Boolean).join(' ')
}

/** Rupees in words, Indian grouping (lakh, crore), as printed on receipts. */
export function rupeesInWords(amount: number): string {
  const rupees = Math.floor(amount)
  const paise = Math.round((amount - rupees) * 100)
  if (!rupees && !paise) return 'Zero Rupees Only'
  const parts: string[] = []
  const crore = Math.floor(rupees / 1_00_00_000)
  const lakh = Math.floor((rupees % 1_00_00_000) / 1_00_000)
  const thousand = Math.floor((rupees % 1_00_000) / 1000)
  const rest = rupees % 1000
  if (crore) parts.push(`${below1000(crore)} Crore`)
  if (lakh) parts.push(`${below1000(lakh)} Lakh`)
  if (thousand) parts.push(`${below1000(thousand)} Thousand`)
  if (rest) parts.push(below1000(rest))
  return `${parts.join(' ')} Rupees${paise ? ` and ${below1000(paise)} Paise` : ''} Only`
}

export function ReceiptView() {
  const params = useSearchParams()
  const id = params.get('id')
  const { school, hasPermission } = useAuth()
  const { data: r, isLoading, isError, error, refetch } = useReceipt(id)
  const cancel = useCancelReceipt(id ?? '')
  const bounce = useBounceReceipt(id ?? '')
  const [cancelOpen, setCancelOpen] = useState<'cancel' | 'bounce' | null>(null)
  const [reason, setReason] = useState('')
  const [charge, setCharge] = useState('')

  if (!id) return <EmptyState icon={IndianRupee} title="No receipt picked" description="Open a receipt from Fee Invoice / Receipt." />
  if (isLoading) return <Skeleton className="h-[70vh] w-full rounded-2xl" />
  if (isError || !r) return <ErrorState title="Receipt not found" description={errorMessage(error)} onRetry={() => void refetch()} />

  async function doCancel() {
    try {
      if (cancelOpen === 'bounce') {
        await bounce.mutateAsync({ reason: reason.trim(), charge: Number(charge) || 0 })
        toast.success(`Cheque on ${r!.receiptNo} marked bounced. The fees are due again${Number(charge) > 0 ? `, with a ${formatINR(Number(charge))} bounce charge` : ''}.`)
      } else {
        await cancel.mutateAsync(reason.trim())
        toast.success(`Receipt ${r!.receiptNo} cancelled. The amounts are due again.`)
      }
      setCancelOpen(null)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const cancelled = r.status !== 'Paid'
  const sm = r.summary ?? {}
  const hasSummary = sm.dueBefore !== undefined
  return (
    <div className="flex flex-col gap-4">
      <title>{`Receipt ${r.receiptNo} · School AI`}</title>
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" render={<Link href="/fee-management/fee-invoice" />} nativeButton={false} className="-ml-2">
          <ArrowLeft data-icon="inline-start" /> Fee Invoice / Receipt
        </Button>
        <div className="flex flex-wrap gap-2">
          {!cancelled && hasPermission('fees.collect') && r.mode === 'Cheque' ? (
            <Button variant="outline" onClick={() => setCancelOpen('bounce')}>
              <Undo2 data-icon="inline-start" /> Cheque bounced
            </Button>
          ) : null}
          {!cancelled && hasPermission('fees.collect') ? (
            <Button variant="outline" onClick={() => setCancelOpen('cancel')}>
              <Ban data-icon="inline-start" /> Cancel receipt
            </Button>
          ) : null}
          {hasPermission('fees.collect') ? (
            <Button variant="outline" render={<Link href={`/fee-management/collect?student=${r.studentId}`} />} nativeButton={false}>
              <IndianRupee data-icon="inline-start" /> Collect again
            </Button>
          ) : null}
          <Button onClick={() => window.print()}>
            <Printer data-icon="inline-start" /> Print
          </Button>
        </div>
      </div>

      <GlassPanel strong className="relative mx-auto w-full max-w-3xl overflow-hidden p-6 print:max-w-none print:border-0 print:bg-white print:p-0 print:shadow-none sm:p-8">
        {cancelled ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-7xl font-black tracking-widest text-destructive/15 -rotate-12 select-none">{r.status.toUpperCase()}</span>
        ) : null}
        <header className="flex flex-col items-center gap-1 border-b border-border/70 pb-4 text-center">
          <h1 className="text-xl font-semibold">{school?.name}</h1>
          <p className="text-xs text-muted-foreground">{school?.address}</p>
          <p className="mt-2 text-sm font-semibold tracking-wide uppercase">Fee Receipt</p>
        </header>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 py-4 text-sm sm:grid-cols-3">
          <Item label="Receipt No" value={r.receiptNo} mono />
          <Item label="Date" value={formatDate(r.paidOn)} />
          <Item label="Status" value={<StatusBadge tone={cancelled ? 'danger' : 'success'}>{r.status}</StatusBadge>} />
          <Item label="Student" value={r.studentName ?? '—'} />
          <Item label="Admission No" value={r.admissionNo ?? '—'} />
          <Item label="Class" value={r.classLabel ?? '—'} />
          <Item label="Mode" value={r.mode} />
          <Item label="Reference" value={r.reference ?? '—'} />
        </dl>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-border/70 text-xs text-muted-foreground">
              <th className="py-2 text-left font-medium">Fee</th>
              <th className="py-2 text-left font-medium">Month</th>
              <th className="py-2 text-right font-medium">Discount</th>
              <th className="py-2 text-right font-medium">Fine</th>
              <th className="py-2 text-right font-medium">Paid</th>
            </tr>
          </thead>
          <tbody>
            {r.lines.map((l) => (
              <tr key={`${l.structureId}|${l.month ?? ''}`} className="border-b border-border/40">
                <td className="py-2">{l.label}</td>
                <td className="py-2">{monthLabel(l.month)}</td>
                <td className="py-2 text-right tabular-nums">{l.discount ? formatINR(l.discount) : '—'}</td>
                <td className="py-2 text-right tabular-nums">{l.fine ? formatINR(l.fine) : '—'}</td>
                <td className="py-2 text-right font-medium tabular-nums">{formatINR(l.paid)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="pt-3 text-right font-semibold">
                Total received
              </td>
              <td className="pt-3 text-right text-base font-semibold tabular-nums">{formatINR(r.total)}</td>
            </tr>
            {r.creditUsed ? (
              <tr>
                <td colSpan={4} className="pt-1 text-right text-muted-foreground">
                  Taken from advance credit
                </td>
                <td className="pt-1 text-right tabular-nums">{formatINR(r.creditUsed)}</td>
              </tr>
            ) : null}
            {r.creditAdded ? (
              <tr>
                <td colSpan={4} className="pt-1 text-right text-muted-foreground">
                  Kept as advance credit
                </td>
                <td className="pt-1 text-right tabular-nums">{formatINR(r.creditAdded)}</td>
              </tr>
            ) : null}
          </tfoot>
        </table>
        {hasSummary ? (
          <section className="mt-4 grid gap-x-6 gap-y-1.5 rounded-xl border border-border/70 p-3 text-sm sm:grid-cols-2 print:break-inside-avoid">
            <p className="col-span-full text-xs font-semibold tracking-wide text-muted-foreground uppercase">Your fee position</p>
            <Line label="Due before this payment" value={formatINR(sm.dueBefore ?? 0)} />
            <Line label="Due after this payment" value={formatINR(sm.dueAfter ?? 0)} strong />
            <Line label="Fees paid till" value={sm.paidTill ? monthLabel(sm.paidTill) : '—'} strong />
            <Line label="Next due" value={sm.nextDueMonth ? `${monthLabel(sm.nextDueMonth)} · ${formatINR(sm.nextDueAmount ?? 0)}` : 'Nothing more this session'} />
            {sm.creditAfter ? <Line label="Advance credit with school" value={formatINR(sm.creditAfter)} /> : null}
            {sm.autoDiscount ? <Line label="Advance-payment discount" value={formatINR(sm.autoDiscount)} /> : null}
            {sm.fineWaived ? <Line label={`Fine waived${sm.waiverReason ? ` (${sm.waiverReason})` : ''}`} value={formatINR(sm.fineWaived)} /> : null}
          </section>
        ) : null}
        <p className="mt-3 text-sm">
          <span className="text-muted-foreground">In words: </span>
          {rupeesInWords(r.total)}
        </p>
        {r.remarks ? <p className="mt-2 text-sm text-muted-foreground">{r.remarks}</p> : null}
        <footer className="mt-12 flex justify-between text-xs text-muted-foreground">
          <span>Computer-generated receipt</span>
          <span className="border-t border-border pt-1">Authorised signatory</span>
        </footer>
      </GlassPanel>

      <Dialog open={!!cancelOpen} onOpenChange={(o) => !o && setCancelOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{cancelOpen === 'bounce' ? `Cheque on ${r.receiptNo} bounced?` : `Cancel receipt ${r.receiptNo}?`}</DialogTitle>
            <DialogDescription>
              The receipt stays on record, marked {cancelOpen === 'bounce' ? 'bounced' : 'cancelled'}, and the fees it paid become due again
              {r.creditAdded ? `; the ${formatINR(r.creditAdded)} advance credit it added is taken back` : ''}
              {r.creditUsed ? `; the ${formatINR(r.creditUsed)} credit it used is returned` : ''}. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          {cancelOpen === 'bounce' ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="charge">Bounce charge (optional)</Label>
              <Input id="charge" type="number" min={0} step="1" inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} placeholder="0" />
              <p className="text-xs text-muted-foreground">Added to the student&apos;s dues as &ldquo;Cheque bounce charge&rdquo;.</p>
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reason">
              Reason <span className="text-destructive">*</span>
            </Label>
            <Textarea id="reason" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={cancelOpen === 'bounce' ? 'e.g. Insufficient funds' : 'e.g. Wrong student picked'} />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCancelOpen(null)}>
              Keep receipt
            </Button>
            <Button variant="destructive" onClick={() => void doCancel()} disabled={reason.trim().length < 3 || cancel.isPending || bounce.isPending}>
              {cancelOpen === 'bounce' ? 'Mark bounced' : 'Cancel receipt'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? 'font-semibold tabular-nums' : 'tabular-nums'}>{value}</span>
    </div>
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
