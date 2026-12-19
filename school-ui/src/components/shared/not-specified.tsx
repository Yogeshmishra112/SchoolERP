import { FileQuestion } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Shown where the reference walk did not open a screen (CONTEXT.md "What the
 * notes do not specify"). We do not invent fields; this marks the gap.
 */
export function NotSpecified({
  title = 'Not specified yet',
  children,
  className,
}: {
  title?: string
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center',
        className,
      )}
    >
      <div className="flex size-10 items-center justify-center rounded-xl bg-warning/15 text-warning-foreground dark:text-warning">
        <FileQuestion className="size-5" />
      </div>
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground text-pretty">
        {children ??
          'This screen was not opened during the reference study, so its fields are not designed yet. It will be built once the flow is decided.'}
      </p>
    </div>
  )
}
