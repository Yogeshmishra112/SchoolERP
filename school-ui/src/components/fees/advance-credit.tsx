'use client'

import { useState } from 'react'
import { Undo2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { errorMessage } from '@/lib/api/client'
import { localToday } from '@/lib/api/dates'
import { useRefundCredit, useStudentCredit } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'

const KIND: Record<string, string> = { advance: 'Kept as advance', used: 'Used on fees', refund: 'Refunded', reversal: 'Receipt reversed' }

/** The student's advance credit on the profile's Fee tab: balance, history, refund. Hidden when there never was any. */
export function AdvanceCredit({ studentId }: { studentId: string }) {
  const { hasPermission } = useAuth()
  const credit = useStudentCredit(studentId)
  const [open, setOpen] = useState(false)
  if (!credit.data || (!credit.data.balance && !credit.data.entries.length)) return null
  const canRefund = hasPermission('fees.collect') && hasPermission('fees.discount')
  return (
    <GlassPanel className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="size-4 text-primary" />
          <h3 className="font-semibold">Advance credit</h3>
          <span className="text-lg font-semibold tabular-nums">{formatINR(credit.data.balance)}</span>
        </div>
        {canRefund && credit.data.balance > 0 ? (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            <Undo2 data-icon="inline-start" /> Refund
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">Money paid beyond the dues. It is used on the next fees (Collect Fee offers it) and carries into the next session.</p>
      <ul className="divide-y divide-border/40 text-sm">
        {credit.data.entries.slice(0, 8).map((e) => (
          <li key={e.id} className="flex justify-between gap-3 py-1.5">
            <span>
              {KIND[e.kind] ?? e.kind}
              <span className="block text-xs text-muted-foreground">
                {formatDate(e.onDate)}
                {e.receiptNo ? ` · ${e.receiptNo}` : ''}
                {e.kind === 'refund' && e.note ? ` · ${e.note}` : ''}
              </span>
            </span>
            <span className={e.amount > 0 ? 'font-medium text-success tabular-nums' : 'tabular-nums'}>{e.amount > 0 ? `+${formatINR(e.amount)}` : `−${formatINR(-e.amount)}`}</span>
          </li>
        ))}
      </ul>
      {open ? <RefundDialog studentId={studentId} balance={credit.data.balance} onClose={() => setOpen(false)} /> : null}
    </GlassPanel>
  )
}

function RefundDialog({ studentId, balance, onClose }: { studentId: string; balance: number; onClose: () => void }) {
  const refund = useRefundCredit(studentId)
  const [amount, setAmount] = useState(String(balance))
  const [mode, setMode] = useState('Cash')
  const [reason, setReason] = useState('')
  const n = Number(amount) || 0
  const bad = n <= 0 || n > balance || reason.trim().length < 3

  async function submit() {
    try {
      const res = await refund.mutateAsync({ amount: n, mode, onDate: localToday(), reason: reason.trim() })
      toast.success(`${formatINR(n)} refunded. ${formatINR(res.balance)} credit left.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund advance credit</DialogTitle>
          <DialogDescription>Pays money back to the parent out of the {formatINR(balance)} credit. It is recorded with your name and cannot be undone.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ref-amount">Amount</Label>
            <Input id="ref-amount" type="number" min={0} max={balance} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ref-mode">Paid back by</Label>
            <NativeSelect id="ref-mode" options={['Cash', 'UPI', 'NEFT', 'Cheque']} value={mode} onChange={(e) => setMode(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ref-reason">
            Reason <span className="text-destructive">*</span>
          </Label>
          <Input id="ref-reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Student left the school" />
        </div>
        {n > balance ? <p className="text-xs text-destructive">Up to {formatINR(balance)}.</p> : null}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => void submit()} disabled={bad || refund.isPending}>
            Refund {formatINR(n)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
