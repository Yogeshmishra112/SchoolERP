'use client'

import { useState } from 'react'
import { Ban, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { AttachmentLinks, AttachmentPicker } from '@/components/communication/attachments'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { DataTable } from '@/components/shared/data-table'
import { MoneyCell, RowActions, StatusTag } from '@/components/shared/table-parts'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { isoToday, useSessionDates } from '@/components/fees/range-picker'
import { PAY_MODES, useBooksMutations, useHeads, type EntryKind, type LedgerEntry } from '@/lib/api/accounts'
import { errorMessage } from '@/lib/api/client'
import type { AttachmentMeta } from '@/lib/api/communication'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'
import { ErrorState } from '@/components/shared/error-state'

/** Record an expense or other income. Saved entries are never edited: cancel and enter again. */
export function EntryDialog({ kind, onClose }: { kind: EntryKind; onClose: () => void }) {
  const heads = useHeads()
  const m = useBooksMutations()
  const { start } = useSessionDates()
  const today = isoToday()
  const [f, setF] = useState({ date: today, headId: '', amount: '', mode: 'Cash', party: '', reference: '', note: '' })
  const [files, setFiles] = useState<AttachmentMeta[]>([])
  const options = (heads.data ?? []).filter((h) => h.kind === kind && h.active).map((h) => ({ value: h.id, label: h.name }))
  const save = () =>
    m.addEntry.mutate(
      { kind, date: f.date, headId: f.headId, amount: Number(f.amount), mode: f.mode, party: f.party || null, reference: f.reference || null, note: f.note || null, attachmentIds: files.map((x) => x.id) },
      {
        onSuccess: (e) => {
          toast.success(`${e.entryNo} saved`)
          onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{kind === 'Expense' ? 'Add expense' : 'Add other income'}</DialogTitle>
          <DialogDescription>
            {kind === 'Expense' ? 'Money the school paid out (salaries and fee refunds are added on their own).' : 'Money received that is not a fee: donations, book sales, rent…'}
          </DialogDescription>
        </DialogHeader>
        {heads.data && !options.length ? (
          <p className="text-sm text-muted-foreground">There are no {kind.toLowerCase()} heads yet. Add them from the Heads tab on the Expenses page first.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="en-date">Date</Label>
              <Input id="en-date" type="date" min={start} max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="en-head">Head</Label>
              <NativeSelect id="en-head" placeholder="Pick a head" options={options} value={f.headId} onChange={(e) => setF({ ...f, headId: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="en-amt">Amount (₹)</Label>
              <Input id="en-amt" type="number" min={0} step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="en-mode">{kind === 'Expense' ? 'Paid by' : 'Received by'}</Label>
              <NativeSelect id="en-mode" options={PAY_MODES} value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="en-party">{kind === 'Expense' ? 'Paid to' : 'Received from'}</Label>
              <Input id="en-party" value={f.party} maxLength={120} onChange={(e) => setF({ ...f, party: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="en-ref">Bill / voucher / cheque no.</Label>
              <Input id="en-ref" value={f.reference} maxLength={60} onChange={(e) => setF({ ...f, reference: e.target.value })} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="en-note">Note</Label>
              <Textarea id="en-note" rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label>Bill (photo or PDF, optional)</Label>
              <AttachmentPicker value={files} onChange={setFiles} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!f.headId || !(Number(f.amount) > 0) || !f.date || m.addEntry.isPending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function EntriesTable({ rows, loading, empty, error, onRetry }: { rows: LedgerEntry[]; loading?: boolean; empty: string; error?: unknown; onRetry?: () => void }) {
  const { hasPermission } = useAuth()
  const [cancel, setCancel] = useState<LedgerEntry | null>(null)
  return (
    <>
      <DataTable
        data={rows}
        getRowKey={(e) => e.id}
        isLoading={loading}
        isError={!!error}
        error={error ? `Could not load the entries. ${errorMessage(error)}` : undefined}
        onRetry={onRetry}
        emptyTitle={empty}
        emptyText="Pick another period to look back."
        rowClassName={(e) => (e.status === 'Cancelled' ? 'opacity-60' : undefined)}
        cardTitle={(e) => e.head}
        columns={[
          {
            id: 'no',
            header: 'No. / date',
            sortValue: (e) => e.date + e.entryNo,
            cell: (e) => (
              <>
                <p className="font-medium">
                  {e.entryNo}
                  {e.status === 'Cancelled' ? <StatusTag tone="neutral">Cancelled</StatusTag> : null}
                </p>
                <p className="text-xs text-muted-foreground">{formatDate(e.date)}</p>
              </>
            ),
          },
          {
            id: 'head',
            header: 'Head',
            sortValue: (e) => e.head,
            hideOnCard: true,
            cell: (e) => (
              <>
                {e.head}
                {e.note ? <p className="max-w-56 truncate text-xs text-muted-foreground" title={e.note}>{e.note}</p> : null}
              </>
            ),
          },
          {
            id: 'party',
            header: 'Party',
            sortValue: (e) => e.party ?? '',
            cell: (e) => (
              <>
                {e.party ?? '—'}
                {e.reference ? <p className="text-xs text-muted-foreground">Ref {e.reference}</p> : null}
              </>
            ),
          },
          { id: 'mode', header: 'Mode', sortValue: (e) => e.mode, cell: (e) => e.mode },
          { id: 'amount', header: 'Amount', align: 'right', sortValue: (e) => e.amount, cell: (e) => <MoneyCell value={e.amount} className={e.status === 'Cancelled' ? 'line-through' : 'font-medium'} /> },
          { id: 'bill', header: 'Bill', cell: (e) => <AttachmentLinks files={e.attachments} /> },
          {
            id: 'actions',
            header: 'Actions',
            className: 'no-print',
            cardFull: true,
            cell: (e) =>
              e.status === 'Cancelled' ? (
                <span className="text-xs text-muted-foreground">{e.cancelReason}</span>
              ) : hasPermission('ledger.report') ? (
                <RowActions actions={[{ label: 'Cancel', icon: Ban, danger: true, onClick: () => setCancel(e) }]} />
              ) : null,
          },
        ]}
      />
      {cancel ? <CancelDialog row={cancel} onClose={() => setCancel(null)} /> : null}
    </>
  )
}

function CancelDialog({ row, onClose }: { row: LedgerEntry; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const m = useBooksMutations()
  const cancel = () =>
    m.cancelEntry.mutate(
      { id: row.id, reason },
      {
        onSuccess: () => {
          toast.success(`${row.entryNo} cancelled`)
          onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel {row.entryNo}?</DialogTitle>
          <DialogDescription>
            {row.head}, {formatINR(row.amount)} on {formatDate(row.date)}. It stays on record as cancelled and stops counting in the books. If the amount was wrong, cancel it and enter it again.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="ce-reason">Reason</Label>
          <Input id="ce-reason" autoFocus value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="destructive" disabled={reason.trim().length < 3 || m.cancelEntry.isPending} onClick={cancel}>
            Cancel entry
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Expense and income heads: add, switch off. */
export function HeadsPanel() {
  const { hasPermission } = useAuth()
  const heads = useHeads()
  const m = useBooksMutations()
  const [kind, setKind] = useState<EntryKind>('Expense')
  const [name, setName] = useState('')
  const can = hasPermission('ledger.report')
  const rows = heads.data ?? []
  const add = () => m.addHead.mutate({ kind, name }, { onSuccess: () => setName(''), onError: (e) => toast.error(errorMessage(e)) })
  return (
    <GlassPanel className="p-0">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b px-3 py-2">
        <p className="text-sm font-medium">Heads</p>
        {can ? (
          <div className="flex flex-wrap items-center gap-2">
            {!rows.length ? (
              <Button size="sm" variant="outline" onClick={() => m.defaultHeads.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) })} disabled={m.defaultHeads.isPending}>
                <Sparkles data-icon="inline-start" /> Add common heads
              </Button>
            ) : null}
            <NativeSelect className="w-32" options={['Expense', 'Income']} value={kind} onChange={(e) => setKind(e.target.value as EntryKind)} />
            <Input className="h-8 w-48" placeholder="New head name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <Button size="sm" onClick={add} disabled={name.trim().length < 2 || m.addHead.isPending}>
              <Plus data-icon="inline-start" /> Add
            </Button>
          </div>
        ) : null}
      </div>
      {heads.isLoading ? (
        <Skeleton className="m-4 h-24" />
      ) : heads.isError ? (
        <ErrorState description={errorMessage(heads.error)} onRetry={() => void heads.refetch()} />
      ) : !rows.length ? (
        <EmptyState title="No heads yet" description="Heads group spending (Electricity, Stationery…) and other income (Donation…). Start with the common ones." />
      ) : (
        <div className="grid gap-4 p-3 md:grid-cols-2">
          {(['Expense', 'Income'] as EntryKind[]).map((k) => (
            <div key={k}>
              <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">{k}</p>
              <ul className="divide-y rounded-lg border">
                {rows
                  .filter((h) => h.kind === k)
                  .map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                      <span className={h.active ? '' : 'text-muted-foreground line-through'}>
                        {h.name} <span className="text-xs text-muted-foreground">· {h.entries} entries</span>
                      </span>
                      {can ? <Switch checked={h.active} onCheckedChange={(v) => m.updateHead.mutate({ id: h.id, active: v }, { onSuccess: () => toast.success(`${h.name} ${v ? 'is in use again' : 'is no longer offered'}`), onError: (e) => toast.error(errorMessage(e)) })} aria-label={`${h.name} in use`} /> : null}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </GlassPanel>
  )
}
