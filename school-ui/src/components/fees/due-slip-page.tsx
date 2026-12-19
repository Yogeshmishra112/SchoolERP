'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, IndianRupee, ListChecks, Printer, Send, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DataTable } from '@/components/shared/data-table'
import { MoneyCell } from '@/components/shared/table-parts'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { downloadCsv, useDueSlips, type DueSlip } from '@/lib/api/accounts'
import { useApiScope } from '@/lib/api/scope'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'
import { classLabel, fetchClasses } from '@/lib/screens/sources'
import { FeeReminderDialog } from './fee-reminder-dialog'

const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7)

/** Due slips to hand to students or send home, and fee reminders by SMS/WhatsApp. */
export function DueSlipPage() {
  const { school, hasPermission } = useAuth()
  const { scope, enabled } = useApiScope()
  const classes = useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
  const [f, setF] = useState({ classId: '', section: '', upto: thisMonth(), minDue: 1 })
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [remind, setRemind] = useState(false)
  const q = useDueSlips({ classId: f.classId || undefined, section: f.section || undefined, upto: f.upto || undefined, minDue: f.minDue || 1 })
  const cls = classes.data?.find((c) => c.id === f.classId)
  const slips = q.data?.slips ?? []
  const selected = picked ?? new Set(slips.map((s) => s.studentId))
  const chosen = slips.filter((s) => selected.has(s.studentId))
  const set = (patch: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...patch }))
    setPicked(null)
  }
  const canRemind = hasPermission('fees.report') && (hasPermission('communication.sms') || hasPermission('communication.whatsapp'))
  const csv = () =>
    downloadCsv(
      `due-list-${q.data?.upto ?? ''}.csv`,
      ['Admission No', 'Student', 'Class', 'Father', 'Mobile', 'Months', 'Fine', 'Total due', 'Advance held', 'Payable'],
      chosen.map((s) => [s.admissionNo, s.name, s.classLabel, s.fatherName, s.mobile, months(s), s.fine, s.total, s.credit, s.payable]),
    )

  return (
    <div className="flex flex-col gap-5">
      <div className="no-print flex flex-col gap-5">
        <PageHeader title="Due Slip" description="Print a slip for each student who owes fees, or send the families a reminder.">
          <Button variant="outline" onClick={csv} disabled={!chosen.length}>
            <Download data-icon="inline-start" /> Excel
          </Button>
          {canRemind ? (
            <Button variant="outline" onClick={() => setRemind(true)} disabled={!chosen.length}>
              <Send data-icon="inline-start" /> Send reminder
            </Button>
          ) : null}
          <Button onClick={() => window.print()} disabled={!chosen.length}>
            <Printer data-icon="inline-start" /> Print {chosen.length || ''} slips
          </Button>
        </PageHeader>

        <GlassPanel className="grid gap-3 p-4 sm:grid-cols-4">
          <div className="grid gap-1.5">
            <Label htmlFor="ds-class">Class</Label>
            <NativeSelect id="ds-class" placeholder="All classes" options={(classes.data ?? []).map((c) => ({ value: c.id, label: classLabel(c) }))} value={f.classId} onChange={(e) => set({ classId: e.target.value, section: '' })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ds-sec">Section</Label>
            <NativeSelect id="ds-sec" placeholder="All sections" options={cls?.sections ?? []} value={f.section} disabled={!cls} onChange={(e) => set({ section: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ds-upto">Dues up to</Label>
            <Input id="ds-upto" type="month" value={f.upto} onChange={(e) => set({ upto: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ds-min">Owing at least (₹)</Label>
            <Input id="ds-min" type="number" min={1} value={f.minDue} onChange={(e) => set({ minDue: Number(e.target.value) })} />
          </div>
        </GlassPanel>

        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Students owing" value={String(q.data?.count ?? 0)} icon={Users} tone="warning" loading={q.isLoading} />
          <StatCard label="Total due" value={formatINR(q.data?.total ?? 0)} icon={IndianRupee} tone="danger" loading={q.isLoading} />
          <StatCard label="Selected" value={String(chosen.length)} hint={formatINR(chosen.reduce((a, s) => a + s.total, 0))} icon={ListChecks} tone="primary" loading={q.isLoading} />
        </div>

        <DataTable
          data={slips}
          getRowKey={(s) => s.studentId}
          isLoading={q.isLoading}
          isError={q.isError}
          error="Could not load the dues."
          onRetry={() => void q.refetch()}
          emptyTitle="Nobody owes fees here"
          emptyText="Change the class or the month to see other dues."
          selectable
          selected={[...selected]}
          onSelectedChange={(ids) => setPicked(new Set(ids))}
          pageSize={50}
          summary={chosen.length ? <>Selected due <MoneyCell value={chosen.reduce((a, s) => a + s.total, 0)} className="font-medium" /></> : null}
          cardTitle={(s) => s.name}
          columns={[
            {
              id: 'student',
              header: 'Student',
              sortValue: (s) => s.name,
              hideOnCard: true,
              cell: (s) => (
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.admissionNo} · {s.fatherName ?? '—'} · {s.mobile ?? '—'}
                  </p>
                </div>
              ),
            },
            { id: 'class', header: 'Class', sortValue: (s) => s.classLabel, cell: (s) => s.classLabel },
            { id: 'months', header: 'Months', cell: (s) => <span className="text-xs">{months(s)}</span> },
            { id: 'fine', header: 'Fine', align: 'right', sortValue: (s) => s.fine, cell: (s) => (s.fine ? <MoneyCell value={s.fine} /> : '—') },
            { id: 'due', header: 'Due', align: 'right', sortValue: (s) => s.total, cell: (s) => <MoneyCell value={s.total} tone="due" /> },
            { id: 'credit', header: 'Advance held', align: 'right', sortValue: (s) => s.credit, cell: (s) => (s.credit ? <MoneyCell value={s.credit} tone="credit" /> : '—') },
          ]}
        />
      </div>

      {/* Printed slips: two to an A4 page. */}
      <div className="hidden print:block">
        {chosen.map((s, i) => (
          <Slip key={s.studentId} slip={s} school={school?.name ?? ''} address={school?.address ?? ''} upto={q.data?.uptoLabel ?? ''} issued={q.data?.issuedOn ?? ''} breakAfter={i % 2 === 1} />
        ))}
      </div>

      {remind ? (
        <FeeReminderDialog
          classIds={f.classId ? [f.classId] : []}
          studentIds={chosen.length === slips.length ? [] : chosen.map((s) => s.studentId)}
          minDue={f.minDue || 1}
          label={chosen.length === slips.length ? `${slips.length} students owing${cls ? ` in ${classLabel(cls)}` : ''}` : `${chosen.length} selected students`}
          onClose={() => setRemind(false)}
        />
      ) : null}
    </div>
  )
}

function months(s: DueSlip) {
  const list = [...new Set(s.lines.map((l) => l.monthLabel).filter(Boolean))]
  if (!list.length) return 'One-time fees'
  return list.length > 2 ? `${list[0]} – ${list.at(-1)} (${list.length} months)` : list.join(', ')
}

function Slip({ slip, school, address, upto, issued, breakAfter }: { slip: DueSlip; school: string; address: string; upto: string; issued: string; breakAfter: boolean }) {
  // Many months of the same fee fold into one row so a slip fits half a page.
  const rows = useMemo(() => {
    const m = new Map<string, { label: string; months: string[]; amount: number; fine: number; due: number }>()
    for (const l of slip.lines) {
      const r = m.get(l.label) ?? { label: l.label, months: [], amount: 0, fine: 0, due: 0 }
      if (l.monthLabel) r.months.push(l.monthLabel)
      r.amount += l.amount - l.paid - l.discount
      r.fine += l.fine
      r.due += l.due
      m.set(l.label, r)
    }
    return [...m.values()]
  }, [slip])
  return (
    <section className="flex h-[138mm] flex-col border-b border-dashed border-black/40 px-2 py-4 text-[11px] text-black break-inside-avoid" style={breakAfter ? { breakAfter: 'page' } : undefined}>
      <div className="text-center">
        <p className="text-base font-bold">{school}</p>
        <p>{address}</p>
        <p className="mt-1 font-semibold tracking-wide uppercase">Fee Due Slip · dues up to {upto}</p>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5">
        <p>
          <b>Student:</b> {slip.name}
        </p>
        <p>
          <b>Adm. No:</b> {slip.admissionNo}
        </p>
        <p>
          <b>Class:</b> {slip.classLabel}
          {slip.rollNo ? ` · Roll ${slip.rollNo}` : ''}
        </p>
        <p>
          <b>Father:</b> {slip.fatherName ?? '—'}
        </p>
      </div>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-y border-black/60 text-left">
            <th className="py-0.5">Fee</th>
            <th className="py-0.5">Months</th>
            <th className="py-0.5 text-right">Fee</th>
            <th className="py-0.5 text-right">Fine</th>
            <th className="py-0.5 text-right">Due</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-black/20 align-top">
              <td className="py-0.5 pr-2">{r.label}</td>
              <td className="py-0.5 pr-2">{r.months.length > 3 ? `${r.months[0]} – ${r.months.at(-1)} (${r.months.length})` : r.months.join(', ') || '—'}</td>
              <td className="py-0.5 text-right">{formatINR(r.amount)}</td>
              <td className="py-0.5 text-right">{r.fine ? formatINR(r.fine) : '—'}</td>
              <td className="py-0.5 text-right">{formatINR(r.due)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 ml-auto grid w-56 gap-0.5">
        <p className="flex justify-between font-semibold">
          <span>Total due</span> <span>{formatINR(slip.total)}</span>
        </p>
        {slip.credit ? (
          <>
            <p className="flex justify-between">
              <span>Advance with school</span> <span>− {formatINR(slip.credit)}</span>
            </p>
            <p className="flex justify-between font-semibold">
              <span>To pay</span> <span>{formatINR(slip.payable)}</span>
            </p>
          </>
        ) : null}
      </div>
      <p className="mt-auto">Please pay at the school office at the earliest. Late fine may apply after the due date. Ignore this slip if already paid.</p>
      <div className="mt-3 flex justify-between">
        <span>Issued on {formatDate(issued)}</span>
        <span>Accountant</span>
      </div>
    </section>
  )
}
