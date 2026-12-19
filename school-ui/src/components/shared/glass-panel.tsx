import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

export function GlassPanel({
  children,
  className,
  strong,
}: {
  children: ReactNode
  className?: string
  strong?: boolean
}) {
  return (
    <div className={cn(strong ? 'glass-strong' : 'glass', 'rounded-2xl', className)}>
      {children}
    </div>
  )
}
