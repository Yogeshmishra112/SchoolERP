import { ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Takes the school switcher's place in the super admin sidebar. */
export function PlatformBadge({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5 rounded-xl p-2', collapsed && 'justify-center')}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <ShieldCheck className="size-5" />
      </span>
      {collapsed ? null : (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-semibold">Super Admin</span>
          <span className="block truncate text-[11px] text-muted-foreground">SchoolERP platform · all schools</span>
        </span>
      )}
    </div>
  )
}
