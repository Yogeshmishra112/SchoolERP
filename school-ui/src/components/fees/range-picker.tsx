'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/lib/auth/auth-context'

export const isoToday = () => new Date().toLocaleDateString('en-CA')

/** The current session's first and last day (today's month as a fallback). */
export function useSessionDates() {
  const { sessions, sessionId } = useAuth()
  const s = sessions.find((x) => x.id === sessionId)
  const today = isoToday()
  return { start: s?.startDate ?? `${today.slice(0, 7)}-01`, end: s?.endDate ?? today }
}

/** From/To dates with quick picks: today, this month, the session so far. */
export function RangePicker({ from, to, onChange }: { from: string; to: string; onChange: (r: { from: string; to: string }) => void }) {
  const { start, end } = useSessionDates()
  const today = isoToday()
  const upto = today > end ? end : today
  const presets = [
    { label: 'Today', from: today, to: today },
    { label: 'This month', from: `${today.slice(0, 7)}-01`, to: today },
    { label: 'Session', from: start, to: upto },
  ]
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-xs text-muted-foreground">
        From
        <Input type="date" className="w-40" value={from} max={to} onChange={(e) => onChange({ from: e.target.value, to })} />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        To
        <Input type="date" className="w-40" value={to} min={from} onChange={(e) => onChange({ from, to: e.target.value })} />
      </label>
      {presets.map((p) => (
        <Button key={p.label} size="sm" variant={p.from === from && p.to === to ? 'secondary' : 'ghost'} onClick={() => onChange({ from: p.from, to: p.to })}>
          {p.label}
        </Button>
      ))}
    </div>
  )
}
