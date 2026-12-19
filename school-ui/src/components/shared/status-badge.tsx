import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary'

export const toneClasses: Record<Tone, string> = {
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-warning-foreground dark:text-warning',
  danger: 'bg-destructive/10 text-destructive',
  info: 'bg-info/10 text-info',
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-primary/10 text-primary',
}

export function StatusBadge({
  tone,
  icon: Icon,
  children,
  className,
}: {
  tone: Tone
  icon?: LucideIcon
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        toneClasses[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3" /> : null}
      {children}
    </span>
  )
}

const DANGER = ['rejected', 'failed', 'deleted', 'cancelled', 'suspended', 'expired', 'absent', 'critical', 'high', 'overdue', 'unpaid', 'blocked']
const WARNING = ['pending', 'requested', 'draft', 'open', 'not verified', 'unverified', 'medium', 'partial', 'in progress', 'half day', 'late', 'leave', 'due', 'awaiting']
const NEUTRAL = ['inactive', 'in-active', 'not created', 'closed', 'hidden', 'low', 'not suspended', 'not deleted', 'off', 'no']
const SUCCESS = ['active', 'approved', 'paid', 'verified', 'live', 'completed', 'success', 'present', 'resolved', 'issued', 'delivered', 'published', 'yes', 'on', 'connected', 'in']

/** Picks a tone from the status text, so registry rows can stay plain strings. */
export function toneForStatus(value: string): Tone {
  const v = value.trim().toLowerCase()
  if (NEUTRAL.includes(v)) return 'neutral'
  if (DANGER.some((d) => v === d || v.startsWith(d))) return 'danger'
  if (WARNING.some((w) => v === w || v.startsWith(w))) return 'warning'
  if (SUCCESS.some((s) => v === s || v.startsWith(s))) return 'success'
  return 'info'
}

export function AutoStatusBadge({ value }: { value: string }) {
  return <StatusBadge tone={toneForStatus(value)}>{value}</StatusBadge>
}
