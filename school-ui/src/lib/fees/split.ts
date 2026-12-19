/**
 * How the money a parent hands over is spread across dues, as shown on Collect Fee before saving.
 * The server re-checks everything and works out the advance discount itself; this is the preview.
 */
import type { AdvanceDiscountRule, DueLine } from '@/lib/api/students'

export const lineKey = (l: Pick<DueLine, 'structureId' | 'month'>) => `${l.structureId}|${l.month ?? ''}`
export const round2 = (n: number) => Math.round(n * 100) / 100

export interface Adjust {
  discount: number
  waiveFine: boolean
}

export interface SplitLine {
  line: DueLine
  key: string
  /** What is left to pay on this line after discount, waiver and advance discount. */
  net: number
  discount: number
  autoDiscount: number
  waived: number
  paid: number
}

export interface Split {
  lines: SplitLine[]
  /** Everything due up to the chosen month (after discounts). */
  toPay: number
  allocated: number
  creditUsed: number
  creditAdded: number
  /** Still unpaid, up to the chosen month, after this payment. */
  stillDue: number
  autoDiscount: number
}

/** Oldest first: one-off charges, then months in order; within a month, by fee name. */
function order(a: DueLine, b: DueLine) {
  return (a.month ?? '0000-00').localeCompare(b.month ?? '0000-00') || a.label.localeCompare(b.label)
}

/** Same rule as the server: % off advance months of the listed fees, when the rest of the session for that fee is cleared. */
function advanceOff(rule: AdvanceDiscountRule, lines: DueLine[], tillMonth: string, paidOn: string, lastSessionMonth: string, recurring: (structureId: string) => boolean) {
  const out = new Map<string, number>()
  if (!rule.enabled || rule.percent <= 0 || (rule.lastDate && paidOn > rule.lastDate) || tillMonth < lastSessionMonth) return out
  const paidMonth = paidOn.slice(0, 7)
  for (const l of lines) {
    if (!l.month || l.month <= paidMonth || l.due <= 0 || !rule.feeTypeIds.includes(l.feeTypeId) || !recurring(l.structureId)) continue
    out.set(lineKey(l), round2(((l.due - l.fine) * rule.percent) / 100))
  }
  return out
}

export function splitPayment(opts: {
  lines: DueLine[]
  tillMonth: string
  received: number
  credit: number
  useCredit: boolean
  adjust: Record<string, Adjust>
  rule: AdvanceDiscountRule
  paidOn: string
  lastSessionMonth: string
  recurring: (structureId: string) => boolean
}): Split {
  const target = opts.lines.filter((l) => l.due > 0 && (!l.month || l.month <= opts.tillMonth)).sort(order)
  const run = (auto: Map<string, number>): Split => {
    const pool0 = round2(opts.received + (opts.useCredit ? opts.credit : 0))
    let pool = pool0
    const out: SplitLine[] = target.map((line) => {
      const key = lineKey(line)
      const adj = opts.adjust[key] ?? { discount: 0, waiveFine: false }
      const waived = adj.waiveFine ? line.fine : 0
      const autoDiscount = auto.get(key) ?? 0
      const discount = round2(Math.max(0, adj.discount))
      const net = Math.max(0, round2(line.due - waived - discount - autoDiscount))
      const paid = round2(Math.min(net, pool))
      pool = round2(pool - paid)
      return { line, key, net, discount, autoDiscount, waived, paid }
    })
    const toPay = round2(out.reduce((a, l) => a + l.net, 0))
    const allocated = round2(out.reduce((a, l) => a + l.paid, 0))
    const creditUsed = opts.useCredit ? round2(Math.min(opts.credit, Math.max(0, allocated - opts.received))) : 0
    return {
      lines: out,
      toPay,
      allocated,
      creditUsed,
      creditAdded: Math.max(0, round2(opts.received + creditUsed - allocated)),
      stillDue: round2(toPay - allocated),
      autoDiscount: round2(out.reduce((a, l) => a + l.autoDiscount, 0)),
    }
  }
  const auto = advanceOff(opts.rule, opts.lines, opts.tillMonth, opts.paidOn, opts.lastSessionMonth, opts.recurring)
  const withDiscount = run(auto)
  // The discount only holds when the discounted fees are paid in full; otherwise show the plain split.
  const discounted = withDiscount.lines.filter((l) => l.autoDiscount > 0)
  if (discounted.length && withDiscount.stillDue > 0) return run(new Map())
  return withDiscount
}

const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number) as [number, number]
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`
}

/** "Apr 2026, Dec 2026 – Mar 2027": consecutive months joined as a range, gaps kept visible. */
export function monthRange(months: string[], label: (m: string) => string) {
  const sorted = [...new Set(months)].sort()
  const runs: string[][] = []
  for (const m of sorted) {
    const run = runs.at(-1)
    if (run && nextMonth(run.at(-1)!) === m) run.push(m)
    else runs.push([m])
  }
  return runs.map((r) => (r.length === 1 ? label(r[0]!) : `${label(r[0]!)} – ${label(r.at(-1)!)}`)).join(', ')
}
