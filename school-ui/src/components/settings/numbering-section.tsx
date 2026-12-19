'use client'

import { useState } from 'react'
import { AlertTriangle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GlassPanel } from '@/components/shared/glass-panel'
import { ErrorState } from '@/components/shared/error-state'
import { NativeSelect } from '@/components/shared/native-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { api, errorMessage } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import { cn } from '@/lib/utils'

type Kind = 'admission' | 'registration' | 'receipt'
interface Format {
  mode: 'auto' | 'manual'
  prefix: string
  digits: number
  perSession: boolean
}
interface KindState extends Format {
  next: number
  preview: string
  previewTaken: boolean
  saved: number
  detected: { prefix: string; next: number; digits: number; count: number; example: string } | null
}
type Numbering = { session: string } & Record<Kind, KindState>
interface Draft extends Format {
  next: string
  nextTouched: boolean
}

const KINDS: Array<{ kind: Kind; title: string; what: string }> = [
  { kind: 'admission', title: 'Admission number', what: 'Given to a child once, at admission. Stays for life.' },
  { kind: 'registration', title: 'Registration number', what: 'Your board or school registration number. Many schools type it by hand.' },
  { kind: 'receipt', title: 'Fee receipt number', what: 'Every fee receipt. Always given by the app, in order, never reused.' },
]

/** Same rules as the API (NumberingService): {YYYY}, {YY}, {SS} become the session's years. */
function expand(prefix: string, session: string) {
  const start = session.slice(0, 4)
  const end = session.replace(/^\d{4}\D*/, '').slice(-2) || String(Number(start) + 1).slice(-2)
  return prefix.replaceAll('{YYYY}', start).replaceAll('{YY}', start.slice(-2)).replaceAll('{SS}', `${start.slice(-2)}${end}`)
}
function render(f: Format, n: number, session: string) {
  return `${expand(f.prefix, session)}${f.digits ? String(n).padStart(f.digits, '0') : String(n)}`
}
const toDraft = (s: KindState): Draft => ({ mode: s.mode, prefix: s.prefix, digits: s.digits, perSession: s.perSession, next: String(s.next), nextTouched: false })

export function useNumbering() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'numbering'], queryFn: () => api.get<Numbering>('/school/numbering'), enabled, retry: false })
}

/** Settings › Numbering: the school's own formats, carrying on from numbers it already has. */
export function NumberingSection() {
  const { data, isLoading, isError, error, refetch } = useNumbering()
  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (isError || !data) return <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
  return <NumberingForm key={JSON.stringify(data)} data={data} />
}

function NumberingForm({ data }: { data: Numbering }) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const [draft, setDraft] = useState<Record<Kind, Draft>>({ admission: toDraft(data.admission), registration: toDraft(data.registration), receipt: toDraft(data.receipt) })
  const set = (k: Kind, patch: Partial<Draft>) => setDraft((d) => ({ ...d, [k]: { ...d[k], ...patch } }))

  const save = useMutation({
    mutationFn: () => {
      const body = Object.fromEntries(
        KINDS.map(({ kind }) => {
          const d = draft[kind]
          const keyChanged = d.perSession !== data[kind].perSession
          return [kind, { mode: d.mode, prefix: d.prefix.trim(), digits: d.digits, perSession: d.perSession, ...(d.nextTouched || keyChanged ? { next: Number(d.next) } : {}) }]
        }),
      )
      return api.put<Numbering>('/school/numbering', body)
    },
    onSuccess: async () => {
      toast.success('Numbering saved. New numbers follow these formats; existing numbers are unchanged.')
      await qc.invalidateQueries({ queryKey: scope })
    },
    onError: (err) => toast.error(errorMessage(err)),
  })

  const invalid = KINDS.some(({ kind }) => {
    const n = Number(draft[kind].next)
    return draft[kind].mode === 'auto' && (!Number.isInteger(n) || n < 1)
  })

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="p-4 text-sm text-muted-foreground">
        Numbers you already have are kept exactly as they are: type them on the admission form or put them in the Bulk Admission sheet. Here you choose how the <b className="text-foreground">next</b>{' '}
        numbers look, so the app carries on from your old register. A number that is already used is skipped automatically. Session {data.session}.
      </GlassPanel>

      {KINDS.map(({ kind, title, what }) => {
        const d = draft[kind]
        const s = data[kind]
        const n = Number(d.next)
        const preview = Number.isInteger(n) && n > 0 ? render(d, n, data.session) : '—'
        const unchanged = d.prefix === s.prefix && d.digits === s.digits && d.perSession === s.perSession && n === s.next
        const det = s.detected
        const detMatches = det && det.prefix === d.prefix && det.next === n && det.digits === d.digits
        return (
          <GlassPanel key={kind} className="flex flex-col gap-4 p-4 sm:p-5">
            <div>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground">{what}</p>
            </div>

            {kind !== 'receipt' ? (
              <div role="radiogroup" aria-label={`${title}: how it is given`} className="flex flex-wrap gap-2">
                {(
                  [
                    ['auto', 'Automatic when left empty'],
                    ['manual', 'Always typed by hand'],
                  ] as const
                ).map(([m, text]) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={d.mode === m}
                    onClick={() => set(kind, { mode: m })}
                    className={cn('rounded-lg border px-3 py-1.5 text-sm', d.mode === m ? 'border-primary bg-primary/10 font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
                  >
                    {text}
                  </button>
                ))}
              </div>
            ) : null}

            {d.mode === 'manual' ? (
              <p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
                {kind === 'admission'
                  ? 'The admission form and the Bulk Admission sheet will ask for this number every time.'
                  : 'Saved as typed. Left empty, the student simply has no registration number.'}
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <Label htmlFor={`${kind}-prefix`}>Text before the number</Label>
                    <Input id={`${kind}-prefix`} value={d.prefix} onChange={(e) => set(kind, { prefix: e.target.value })} placeholder="e.g. KDCA or ADM/{YYYY}/" maxLength={20} />
                    <p className="text-xs text-muted-foreground">Can be empty. {'{YYYY}'} = 2026, {'{YY}'} = 26, {'{SS}'} = 2627 for this session.</p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${kind}-digits`}>Digits</Label>
                    <NativeSelect
                      id={`${kind}-digits`}
                      options={[
                        { value: '0', label: 'As is (7, 669, 1118)' },
                        ...[2, 3, 4, 5, 6, 7, 8].map((x) => ({ value: String(x), label: `${x} digits (${'0'.repeat(x - 1)}7)` })),
                      ]}
                      value={String(d.digits)}
                      onChange={(e) => set(kind, { digits: Number(e.target.value) })}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${kind}-next`}>Next number</Label>
                    <Input id={`${kind}-next`} inputMode="numeric" value={d.next} onChange={(e) => set(kind, { next: e.target.value.replace(/\D/g, ''), nextTouched: true })} />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={d.perSession} onCheckedChange={(v) => set(kind, { perSession: v, ...(v !== s.perSession ? { next: '1', nextTouched: true } : { next: String(s.next), nextTouched: false }) })} />
                  Start again from 1 every session
                </label>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted/40 px-3 py-2 text-sm">
                  <span>
                    Next {kind === 'receipt' ? 'receipt' : 'student'} gets: <span className="font-mono font-semibold">{preview}</span>
                  </span>
                  {unchanged && s.previewTaken ? (
                    <span className="flex items-center gap-1 text-xs text-amber-600">
                      <AlertTriangle className="size-3.5" /> already used; the app will skip to the next free number
                    </span>
                  ) : null}
                </div>
              </>
            )}

            {det && d.mode === 'auto' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed p-3 text-sm">
                <span className="text-muted-foreground">
                  Found in your saved {kind === 'receipt' ? 'receipts this session' : 'students'}: {det.count.toLocaleString('en-IN')} numbers like{' '}
                  <span className="font-mono text-foreground">{det.example}</span>. Carry on with{' '}
                  <span className="font-mono text-foreground">{render({ mode: 'auto', prefix: det.prefix, digits: det.digits, perSession: d.perSession }, det.next, data.session)}</span>?
                </span>
                <Button size="sm" variant="outline" disabled={!!detMatches} onClick={() => set(kind, { prefix: det.prefix, digits: det.digits, next: String(det.next), nextTouched: true })}>
                  <Sparkles data-icon="inline-start" /> {detMatches ? 'Using this pattern' : 'Use this pattern'}
                </Button>
              </div>
            ) : null}
          </GlassPanel>
        )
      })}

      <GlassPanel className="flex flex-col gap-1 p-4 sm:p-5">
        <h3 className="font-semibold">Roll number</h3>
        <p className="text-sm text-muted-foreground">
          Plain numbers within each section. A roll number you type (on the form or in the sheet) is kept; left empty, the student gets the next free number in the section. Renumber a whole section in
          Student Management › Bulk Edit, or for the new year in Session Setting › Year end.
        </p>
      </GlassPanel>

      <div className="flex justify-end">
        <Button onClick={() => save.mutate()} disabled={save.isPending || invalid}>
          Save numbering
        </Button>
      </div>
    </div>
  )
}
