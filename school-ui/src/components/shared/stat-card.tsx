import Link from 'next/link'
import { cn } from '@/lib/utils'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { LucideIcon } from 'lucide-react'

type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const iconToneClasses: Record<Tone, string> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-destructive/10 text-destructive',
  info: 'bg-info/10 text-info',
  neutral: 'bg-muted text-muted-foreground',
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'neutral',
  hint,
  loading,
  href,
}: {
  label: string
  value: string | number
  icon: LucideIcon
  tone?: Tone
  hint?: string
  loading?: boolean
  /** When set, the whole card navigates to this route (e.g. dashboard → list). */
  href?: string
}) {
  const card = (
    <Card
      className={cn(
        'glass h-full gap-0 border-0 bg-card/70 py-0 shadow-none ring-1 ring-border/40',
        href && 'transition-colors hover:bg-card hover:ring-primary/30',
      )}
    >
      <CardContent className="flex items-center justify-between gap-2 p-3 sm:gap-3 sm:p-4">
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground sm:text-sm">{label}</p>
          {loading ? (
            <Skeleton className="mt-2 h-6 w-16 sm:h-7 sm:w-24" />
          ) : (
            <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</p>
          )}
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <div
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10',
            iconToneClasses[tone],
          )}
        >
          <Icon className="size-4 sm:size-5" />
        </div>
      </CardContent>
    </Card>
  )

  if (!href) return card

  return (
    <Link href={href} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {card}
    </Link>
  )
}
