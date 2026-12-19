import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export type SelectOption = string | { value: string; label: string }

/** A styled native <select>; light, accessible and form-friendly. Options are labels, or value/label pairs. */
export function NativeSelect({
  className,
  options,
  placeholder,
  bare,
  ...props
}: React.ComponentProps<'select'> & {
  options: readonly SelectOption[]
  placeholder?: string
  /** Borderless, for a select inside a table cell (the cell border is its box). */
  bare?: boolean
}) {
  return (
    <div className={cn('relative', className)}>
      <select
        className={cn(
          'h-8 w-full min-w-0 appearance-none rounded-lg border bg-transparent py-1 pr-8 pl-2.5 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&>option]:bg-popover [&>option]:text-popover-foreground',
          bare ? '-my-1 border-transparent pl-1.5 hover:bg-muted/40 focus-visible:bg-background' : 'border-input dark:bg-input/30',
        )}
        {...props}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => {
          const { value, label } = typeof o === 'string' ? { value: o, label: o } : o
          return (
            <option key={value} value={value}>
              {label}
            </option>
          )
        })}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
    </div>
  )
}
