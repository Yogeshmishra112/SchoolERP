'use client'

import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/shared/native-select'
import { formatDate, formatINR } from '@/lib/format'
import { addDays } from '@/lib/mock/random'
import { addMonths, quote, type Plan } from '@/lib/platform/store'

export interface SubscriptionDraft {
  planId: string
  studentLimit: string
  start: string
  months: string
  amount: string
  mode: string
  reference: string
}

export const PAYMENT_MODES = ['UPI', 'NEFT', 'Cheque', 'Cash', 'Complimentary'] as const
const DURATIONS = ['3 months', '6 months', '12 months', '24 months'] as const

export function draftFor(plan: Plan | undefined, start: string, limit?: number): SubscriptionDraft {
  const l = limit ?? plan?.defaultLimit ?? 0
  return { planId: plan?.id ?? '', studentLimit: String(l), start, months: '12', amount: String(quote(plan, l, 12)), mode: 'UPI', reference: '' }
}

/** Plan, limit, period and payment — shared by Register School and Renew. */
export function SubscriptionFields({
  plans,
  value,
  onChange,
  invalid = [],
}: {
  plans: Plan[]
  value: SubscriptionDraft
  onChange: (next: SubscriptionDraft) => void
  invalid?: string[]
}) {
  const plan = plans.find((p) => p.id === value.planId)
  const months = Number(value.months) || 12
  const limit = Number(value.studentLimit) || 0
  const suggested = quote(plan, limit, months)
  const end = value.start ? addDays(addMonths(value.start, months), -1) : ''

  // Changing plan, limit or period re-quotes the amount; the amount itself stays editable (discounts).
  function set(patch: Partial<SubscriptionDraft>) {
    const next = { ...value, ...patch }
    if ('planId' in patch || 'studentLimit' in patch || 'months' in patch) {
      const p = plans.find((x) => x.id === next.planId)
      if ('planId' in patch && p) next.studentLimit = String(p.defaultLimit)
      next.amount = next.mode === 'Complimentary' ? '0' : String(quote(p, Number(next.studentLimit) || 0, Number(next.months) || 12))
    }
    if (patch.mode === 'Complimentary') next.amount = '0'
    onChange(next)
  }

  const err = (k: string) => invalid.includes(k)

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Plan" required>
        <select
          aria-invalid={err('planId')}
          value={value.planId}
          onChange={(e) => set({ planId: e.target.value })}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30 [&>option]:bg-popover"
        >
          <option value="">Select plan</option>
          {plans
            .filter((p) => p.active)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatINR(p.pricePerStudent)}/student/year
              </option>
            ))}
        </select>
      </Field>
      <Field label="Student limit" required hint="Students the school may enrol in a session.">
        <Input aria-invalid={err('studentLimit')} type="number" min={1} value={value.studentLimit} onChange={(e) => set({ studentLimit: e.target.value })} />
      </Field>
      <Field label="Duration" required>
        <NativeSelect options={DURATIONS} value={`${value.months} months`} onChange={(e) => set({ months: e.target.value.split(' ')[0]! })} />
      </Field>
      <Field label="Start date" required>
        <Input aria-invalid={err('start')} type="date" value={value.start} onChange={(e) => set({ start: e.target.value })} />
      </Field>
      <Field label="Valid till">
        <Input readOnly value={end ? formatDate(end) : '—'} className="bg-muted/40" />
      </Field>
      <Field label="Amount (₹)" required hint={`Suggested ${formatINR(suggested)} = ${formatINR(plan?.pricePerStudent ?? 0)} × ${limit} × ${months}/12`}>
        <Input aria-invalid={err('amount')} type="number" min={0} step="0.01" value={value.amount} onChange={(e) => set({ amount: e.target.value })} />
      </Field>
      <Field label="Payment mode" required>
        <NativeSelect options={PAYMENT_MODES} value={value.mode} onChange={(e) => set({ mode: e.target.value })} />
      </Field>
      <Field label="Reference / UTR" hint="Optional for cash and complimentary." span>
        <Input value={value.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="UTR, cheque number…" />
      </Field>
    </div>
  )
}

export function validateDraft(d: SubscriptionDraft): string[] {
  const bad: string[] = []
  if (!d.planId) bad.push('planId')
  if (!(Number(d.studentLimit) > 0)) bad.push('studentLimit')
  if (!d.start) bad.push('start')
  if (d.amount === '' || Number(d.amount) < 0) bad.push('amount')
  return bad
}

export function Field({ label, required, hint, span, children }: { label: string; required?: boolean; hint?: string; span?: boolean; children: React.ReactNode }) {
  return (
    // A wrapping <label> ties the caption to its input without ids.
    <label className={span ? 'flex flex-col gap-1.5 sm:col-span-2' : 'flex flex-col gap-1.5'}>
      <span className="text-xs font-medium">
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null}
    </label>
  )
}
