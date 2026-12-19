'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ArrowLeft, IndianRupee, Lock, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GridInput, MoneyCell, StatusTag } from '@/components/shared/table-parts'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { localToday } from '@/lib/api/dates'
import { errorMessage } from '@/lib/api/client'
import { monthLabel, useCollectFee, useStudentDues, useStudentSearch, type DueLine, type Dues } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR, initials } from '@/lib/format'
import { monthRange, round2, splitPayment, type Adjust, type SplitLine } from '@/lib/fees/split'
import { cn } from '@/lib/utils'

const MODES = ['Cash', 'UPI', 'NEFT', 'Cheque', 'Card']

/** Fee Management → Collect Fee → a student: pick the months, take the payment, print the receipt. */
export function CollectFee() {
  const params = useSearchParams()
  const { hasPermission } = useAuth()
  const studentId = params.get('student')
  if (!hasPermission('fees.collect')) {
    return <EmptyState icon={Lock} title="No access" description="Collecting fees needs the Fee Management › Collect permission." />
  }
  return studentId ? <StudentDues studentId={studentId} /> : <StudentPicker />
}

function StudentPicker() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const { data, isFetching } = useStudentSearch(q)
  return (
    <div className="flex flex-col gap-5">
      <title>Collect Fee · School AI</title>
      <PageHeader title="Collect Fee" description="Find the student by name, admission number or the parent's mobile." />
      <GlassPanel className="flex flex-col gap-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Start typing a name, ADM no. or mobile" className="h-11 pl-9 text-base" />
        </div>
        {q.trim().length < 2 ? (
          <p className="text-sm text-muted-foreground">
            Or browse the full list in{' '}
            <Link href="/fee-management/collect-fee" className="text-primary hover:underline">
              Collect Fee › Students
            </Link>
            .
          </p>
        ) : isFetching && !data ? (
          <Skeleton className="h-32 w-full" />
        ) : !data?.items.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No active student matches “{q}”.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {data.items.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => router.push(`/fee-management/collect?student=${s.id}`)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-muted/60">
                  <Avatar className="size-9">
                    <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{initials(s.name)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {s.classLabel} · {s.admissionNo} · {s.fatherName || '—'} · {s.mobile}
                    </span>
                  </span>
                  <span className={cn('text-sm font-semibold tabular-nums', s.dues > 0 ? 'text-destructive' : 'text-success')}>{s.dues > 0 ? formatINR(s.dues) : 'No dues'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  )
}

/** The dues and payment form of one student, for the side panel beside the Collect Fee list. */
export function CollectFeePanel({ id }: { id: string }) {
  return <StudentDues studentId={id} embedded />
}

function StudentDues({ studentId, embedded = false }: { studentId: string; embedded?: boolean }) {
  const { sessions, sessionId } = useAuth()
  const end = sessions.find((s) => s.id === sessionId)?.endDate?.slice(0, 7)
  const { data, isLoading, isError, error, refetch } = useStudentDues(studentId, end)
  if (isLoading || !end) return <Skeleton className="h-[60vh] w-full rounded-2xl" />
  if (isError || !data) {
    return (
      <GlassPanel>
        <ErrorState title="Could not load the dues" description={errorMessage(error)} onRetry={() => void refetch()} />
      </GlassPanel>
    )
  }
  return <CollectForm key={studentId} dues={data} embedded={embedded} />
}

function CollectForm({ dues, embedded = false }: { dues: Dues; embedded?: boolean }) {
  const router = useRouter()
  const { hasPermission } = useAuth()
  const canDiscount = hasPermission('fees.discount')
  const collect = useCollectFee()
  const today = localToday()
  const thisMonth = dues.thisMonth
  const lastMonth = dues.sessionMonths.at(-1) ?? thisMonth
  const open = useMemo(() => dues.lines.filter((l) => l.due > 0), [dues])
  const recurring = useMemo(() => new Set(dues.recurringStructureIds), [dues])
  const nowLines = open.filter((l) => !l.month || l.month <= thisMonth)
  const aheadMonths = [...new Set(open.filter((l) => l.month && l.month > thisMonth).map((l) => l.month!))].sort()

  const [till, setTill] = useState(thisMonth)
  const [receivedText, setReceivedText] = useState<string | null>(null)
  const [useCredit, setUseCredit] = useState(dues.credit > 0)
  const [adjust, setAdjust] = useState<Record<string, Adjust>>({})
  const [showAdjust, setShowAdjust] = useState(false)
  const [waiverReason, setWaiverReason] = useState('')
  const [mode, setMode] = useState('Cash')
  const [paidOn, setPaidOn] = useState(today)
  const [reference, setReference] = useState('')
  const [remarks, setRemarks] = useState('')

  const base = { lines: open, tillMonth: till, credit: dues.credit, useCredit, adjust, rule: dues.advanceDiscount, paidOn, lastSessionMonth: lastMonth, recurring: (id: string) => recurring.has(id) }
  // What the months chosen come to (after discounts), and what the parent should hand over by default.
  const full = splitPayment({ ...base, received: 1e12 })
  const suggested = round2(Math.max(0, full.toPay - (useCredit ? Math.min(dues.credit, full.toPay) : 0)))
  const received = receivedText === null ? suggested : round2(Number(receivedText) || 0)
  const plan = splitPayment({ ...base, received })
  const waived = plan.lines.some((l) => l.waived > 0)

  // Months fully cleared by this payment, and lines only partly paid.
  const byMonth = new Map<string, SplitLine[]>()
  for (const l of plan.lines) byMonth.set(l.line.month ?? '', [...(byMonth.get(l.line.month ?? '') ?? []), l])
  const cleared = [...byMonth.entries()].filter(([m, ls]) => m && ls.every((l) => l.paid >= l.net)).map(([m]) => m)
  const partial = plan.lines.filter((l) => l.paid > 0 && l.paid < l.net)
  const oneTimeCleared = (byMonth.get('') ?? []).filter((l) => l.paid >= l.net)
  // In a month only partly paid, the fees that are paid in full are still worth naming.
  const clearedInPartMonths = plan.lines.filter((l) => l.line.month && !cleared.includes(l.line.month) && l.net > 0 && l.paid >= l.net)

  const problem =
    received < 0
      ? 'The amount cannot be negative'
      : received === 0 && plan.allocated === 0
        ? 'Enter the amount received'
        : mode !== 'Cash' && !reference.trim()
          ? `Enter the ${mode === 'Cheque' ? 'cheque number' : 'transaction ID'}`
          : waived && !waiverReason.trim()
            ? 'Say why the fine is waived'
            : null

  async function submit() {
    try {
      const lines = plan.lines
        .filter((l) => l.paid > 0 || l.discount > 0 || l.waived > 0)
        .map((l) => ({ structureId: l.line.structureId, month: l.line.month, paid: l.paid, discount: l.discount, waiveFine: l.waived > 0 }))
      const receipt = await collect.mutateAsync({
        studentId: dues.student.id,
        paidOn,
        mode,
        reference: reference.trim() || undefined,
        remarks: remarks.trim() || undefined,
        lines,
        received,
        useCredit,
        waiverReason: waived ? waiverReason.trim() : undefined,
      })
      toast.success(`Receipt ${receipt.receiptNo} · ${formatINR(receipt.total)} received.`)
      router.push(`/fee-management/receipt?id=${receipt.id}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const setAdj = (key: string, patch: Partial<Adjust>) => setAdjust((a) => ({ ...a, [key]: { ...(a[key] ?? { discount: 0, waiveFine: false }), ...patch } }))
  const aheadTotal = (m: string) => round2(open.filter((l) => l.month && l.month > thisMonth && l.month <= m).reduce((a, l) => a + l.due, 0))
  const rule = dues.advanceDiscount

  const s = dues.student
  return (
    <div className="@container flex flex-col gap-4">
      {embedded ? null : (
        <>
          <title>{`Collect fee · ${s.name} · School AI`}</title>
          <div>
            <Button variant="ghost" size="sm" render={<Link href="/fee-management/collect" />} nativeButton={false} className="-ml-2">
              <ArrowLeft data-icon="inline-start" /> Find another student
            </Button>
          </div>
        </>
      )}

      <GlassPanel strong className="flex flex-col gap-3 p-4 @xl:flex-row @xl:items-center @xl:justify-between @xl:p-5">
        <div className="flex items-center gap-3">
          <Avatar className="size-12">
            <AvatarFallback className="bg-primary/10 font-semibold text-primary">{initials(s.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <Link href={`/student-management/students/${s.id}`} className="text-lg font-semibold hover:underline">
              {s.name}
            </Link>
            <p className="text-sm text-muted-foreground">
              {s.classLabel} · {s.admissionNo} · {s.relaxation}
            </p>
            <p className="text-xs text-muted-foreground">
              {s.fatherName || '—'} · {s.mobile}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <Figure label={`Due till ${monthLabel(thisMonth)}`} value={formatINR(dues.dueTillToday)} danger={dues.dueTillToday > 0} />
          <Figure label="Paid till" value={dues.paidTill ? monthLabel(dues.paidTill) : '—'} />
          <Figure label="Advance credit" value={formatINR(dues.credit)} />
        </div>
      </GlassPanel>

      {!open.length && dues.credit <= 0 ? (
        <GlassPanel>
          <EmptyState icon={IndianRupee} title="Nothing due" description="Every fee for this session is paid." />
        </GlassPanel>
      ) : (
        <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex flex-col gap-4">
            <GlassPanel className="flex flex-col gap-3 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">1. Due till today</h2>
                <span className="text-sm text-muted-foreground">up to {monthLabel(thisMonth)}</span>
              </div>
              {nowLines.length ? (
                <MonthList lines={nowLines} />
              ) : (
                <p className="text-sm text-muted-foreground">Nothing is due till today{dues.paidTill ? ` — paid till ${monthLabel(dues.paidTill)}` : ''}.</p>
              )}
              <div className="flex justify-between border-t border-border/60 pt-2 font-semibold">
                <span>Due till today</span>
                <span className="tabular-nums">{formatINR(dues.dueTillToday)}</span>
              </div>
            </GlassPanel>

            <GlassPanel className="flex flex-col gap-3 p-4">
              <h2 className="font-semibold">2. Pay ahead <span className="font-normal text-muted-foreground">(optional)</span></h2>
              {aheadMonths.length ? (
                <>
                  <div className="flex flex-col gap-1.5 sm:max-w-sm">
                    <Label htmlFor="till">Also pay for the months up to</Label>
                    <select
                      id="till"
                      value={till}
                      onChange={(e) => {
                        setTill(e.target.value)
                        setReceivedText(null)
                      }}
                      className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                    >
                      <option value={thisMonth}>No, only dues till today</option>
                      {aheadMonths.map((m) => (
                        <option key={m} value={m}>
                          {m === lastMonth ? `Full session, till ${monthLabel(m)}` : `Till ${monthLabel(m)}`} (+{formatINR(aheadTotal(m))})
                        </option>
                      ))}
                    </select>
                  </div>
                  {till > thisMonth ? <MonthList lines={open.filter((l) => l.month && l.month > thisMonth && l.month <= till)} /> : null}
                  {rule.enabled ? (
                    <p className={cn('rounded-lg px-3 py-2 text-sm', plan.autoDiscount > 0 ? 'bg-success/10 text-success' : 'bg-muted/50 text-muted-foreground')}>
                      {plan.autoDiscount > 0
                        ? `Advance discount: ${rule.percent}% off the advance months, −${formatINR(plan.autoDiscount)}.`
                        : `Pay the full session${rule.lastDate ? ` by ${formatDate(rule.lastDate)}` : ''} and get ${rule.percent}% off the advance months.`}
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Every later month of this session is already paid.</p>
              )}
            </GlassPanel>

            {canDiscount && plan.lines.length ? (
              <GlassPanel className="flex flex-col gap-3 p-4">
                <button type="button" onClick={() => setShowAdjust((v) => !v)} className="flex items-center justify-between text-left">
                  <span className="font-semibold">Discount or waive fine</span>
                  <span className="text-sm text-primary">{showAdjust ? 'Hide' : 'Show'}</span>
                </button>
                {showAdjust ? (
                  <>
                    <Table density="compact">
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Fee</TableHead>
                          <TableHead className="text-right">Due</TableHead>
                          <TableHead className="w-32 text-right">Discount (₹)</TableHead>
                          <TableHead className="text-right">Waive fine</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {plan.lines.map(({ line: l, key, discount }) => (
                          <TableRow key={key}>
                            <TableCell>
                              {l.label} <span className="text-xs text-muted-foreground">{monthLabel(l.month)}</span>
                            </TableCell>
                            <TableCell className="text-right">
                              <MoneyCell value={l.due} />
                            </TableCell>
                            <TableCell className="text-right">
                              <GridInput
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                value={discount || ''}
                                placeholder="0"
                                onChange={(e) => {
                                  setAdj(key, { discount: Number(e.target.value) || 0 })
                                  setReceivedText(null)
                                }}
                                                                aria-label={`Discount on ${l.label} ${monthLabel(l.month)}`}
                              />
                            </TableCell>
                            <TableCell className="text-right">
                              {l.fine > 0 ? (
                                <label className="inline-flex items-center gap-1.5 text-xs">
                                  <Checkbox
                                    checked={!!adjust[key]?.waiveFine}
                                    onCheckedChange={(v) => {
                                      setAdj(key, { waiveFine: !!v })
                                      setReceivedText(null)
                                    }}
                                    aria-label={`Waive the fine on ${l.label} ${monthLabel(l.month)}`}
                                  />
                                  {formatINR(l.fine)}
                                </label>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    {waived ? (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="waiver">
                          Why is the fine waived? <span className="text-destructive">*</span>
                        </Label>
                        <Input id="waiver" maxLength={200} value={waiverReason} onChange={(e) => setWaiverReason(e.target.value)} placeholder="e.g. Child was in hospital" />
                      </div>
                    ) : null}
                  </>
                ) : null}
              </GlassPanel>
            ) : null}
          </div>

          <GlassPanel className="flex h-fit flex-col gap-3 p-4 xl:sticky xl:top-20">
            <h2 className="font-semibold">3. Payment</h2>
            <dl className="flex flex-col gap-1 rounded-xl bg-muted/40 p-3 text-sm">
              <Row label={till > thisMonth ? `To pay till ${monthLabel(till)}` : 'To pay (due till today)'} value={formatINR(full.toPay)} strong />
              {full.autoDiscount > 0 ? <Row label="incl. advance discount" value={`−${formatINR(full.autoDiscount)}`} /> : null}
            </dl>
            {dues.credit > 0 ? (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={useCredit}
                  onCheckedChange={(v) => {
                    setUseCredit(!!v)
                    setReceivedText(null)
                  }}
                />
                Use advance credit ({formatINR(dues.credit)})
              </label>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="received">Amount received from parent</Label>
              <Input
                id="received"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={receivedText ?? String(suggested)}
                onChange={(e) => setReceivedText(e.target.value)}
                className="h-11 text-lg font-semibold tabular-nums"
              />
            </div>

            <div className="flex flex-col gap-1.5 rounded-xl border border-border/60 p-3 text-sm">
              <p className="font-medium">This payment is adjusted as:</p>
              {cleared.length || oneTimeCleared.length || clearedInPartMonths.length ? (
                <p>
                  <span className="text-success">✓ Paid in full:</span> {[
                    ...oneTimeCleared.map((l) => l.line.label),
                    ...(cleared.length ? [monthRange(cleared, monthLabel)] : []),
                    ...clearedInPartMonths.map((l) => `${l.line.label} ${monthLabel(l.line.month)}`),
                  ].join(', ')}
                </p>
              ) : null}
              {partial.map((l) => (
                <p key={l.key}>
                  <span className="text-warning">◐ Part:</span> {l.line.label} {monthLabel(l.line.month)} — {formatINR(l.paid)} of {formatINR(l.net)}
                </p>
              ))}
              {plan.creditUsed > 0 ? <p className="text-muted-foreground">{formatINR(plan.creditUsed)} taken from advance credit</p> : null}
              {plan.stillDue > 0 ? (
                <p className="font-medium text-destructive">Still due after this: {formatINR(plan.stillDue)}</p>
              ) : null}
              {plan.creditAdded > 0 ? <p className="font-medium text-success">{formatINR(plan.creditAdded)} extra kept as advance credit</p> : null}
              {!plan.allocated && !plan.creditAdded ? <p className="text-muted-foreground">Enter the amount the parent gives.</p> : null}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="mode">Mode</Label>
                <NativeSelect id="mode" options={MODES} value={mode} onChange={(e) => setMode(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="paid-on">Date</Label>
                <Input id="paid-on" type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
              </div>
            </div>
            {mode !== 'Cash' ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reference">
                  {mode === 'Cheque' ? 'Cheque no.' : 'Transaction ID'} <span className="text-destructive">*</span>
                </Label>
                <Input id="reference" value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} />
              </div>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="remarks">Remarks</Label>
              <Textarea id="remarks" rows={2} maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            {problem ? <p className="text-xs text-destructive">{problem}</p> : null}
            <Button size="lg" onClick={() => void submit()} disabled={!!problem || collect.isPending}>
              <IndianRupee data-icon="inline-start" />
              {collect.isPending ? 'Saving…' : `Collect ${formatINR(received)} & print receipt`}
            </Button>
          </GlassPanel>
        </div>
      )}
    </div>
  )
}

/** Dues grouped by month: "Apr 2026 · Tuition ₹1,000 + fine ₹50 · Annual ₹3,000 — ₹4,050". */
function MonthList({ lines }: { lines: DueLine[] }) {
  const groups = new Map<string, DueLine[]>()
  for (const l of [...lines].sort((a, b) => (a.month ?? '').localeCompare(b.month ?? ''))) groups.set(l.month ?? '', [...(groups.get(l.month ?? '') ?? []), l])
  return (
    <Table density="compact">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Month</TableHead>
          <TableHead>Fees</TableHead>
          <TableHead className="text-right">Fine</TableHead>
          <TableHead className="text-right">Due</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...groups.entries()].map(([m, ls]) => {
          const fine = round2(ls.reduce((a, l) => a + l.fine, 0))
          return (
            <TableRow key={m}>
              <TableCell className="font-medium">
                {m ? monthLabel(m) : 'Other charges'}
                {ls.some((l) => l.paid > 0) ? <StatusTag tone="warning">Part paid</StatusTag> : null}
              </TableCell>
              <TableCell className="text-xs whitespace-normal text-muted-foreground">{ls.map((l) => `${l.label} ${formatINR(l.due - l.fine)}`).join(' · ')}</TableCell>
              <TableCell className="text-right">{fine > 0 ? <MoneyCell value={fine} className="text-destructive" /> : '—'}</TableCell>
              <TableCell className="text-right">
                <MoneyCell value={round2(ls.reduce((a, l) => a + l.due, 0))} className="font-medium" />
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between', strong && 'text-base font-semibold')}>
      <dt className={strong ? undefined : 'text-muted-foreground'}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

function Figure({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="rounded-xl bg-background/60 px-3 py-2">
      <p className="text-muted-foreground">{label}</p>
      <p className={cn('text-sm font-semibold tabular-nums', danger && 'text-destructive')}>{value}</p>
    </div>
  )
}
