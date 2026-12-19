'use client'

import Link from 'next/link'
import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toneClasses, toneForStatus, type Tone } from '@/components/shared/status-badge'
import { formatINR } from '@/lib/format'
import { cn } from '@/lib/utils'

/* Small pieces every SchoolERP table uses, so money, status words and action buttons look the same everywhere. */

const inr2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₹ with Indian grouping, right-aligned digits. `tone="due"` turns red above zero and grey at zero. */
export function MoneyCell({
  value,
  tone = 'plain',
  paise = false,
  className,
}: {
  value: number | string | null | undefined
  tone?: 'plain' | 'due' | 'credit'
  paise?: boolean
  className?: string
}) {
  const n = value === null || value === undefined || value === '' ? null : Number(value)
  const text = n === null || Number.isNaN(n) ? '—' : paise ? inr2.format(n) : formatINR(n)
  return (
    <span
      className={cn(
        'tabular-nums',
        tone === 'due' && (n && n > 0 ? 'font-medium text-destructive' : 'text-muted-foreground'),
        tone === 'credit' && n && n > 0 && 'font-medium text-success',
        className,
      )}
    >
      {text}
    </span>
  )
}

/** The short coloured word placed beside a value ("Partial return", "Draft"). Colour follows the word unless a tone is given. */
export function StatusTag({ children, tone, className }: { children: string; tone?: Tone; className?: string }) {
  const t = tone ?? toneForStatus(children)
  const text = toneClasses[t].split(' ').filter((c) => c.startsWith('text-') || c.startsWith('dark:text-')).join(' ')
  return <span className={cn('ml-1.5 text-xs font-medium whitespace-nowrap', text, className)}>{children}</span>
}

export interface RowAction {
  label: string
  onClick?: () => void
  href?: string
  icon?: LucideIcon
  /** The main action of the row: filled button (e.g. Pay, Collect). */
  primary?: boolean
  danger?: boolean
  disabled?: boolean
  hidden?: boolean
}

/** The ACTIONS cell: up to `max` pill buttons, the rest in a "⋯" menu. Clicks never open the row. */
export function RowActions({ actions, max = 3, className }: { actions: RowAction[]; max?: number; className?: string }) {
  const shown = actions.filter((a) => !a.hidden)
  const inline = shown.length > max ? shown.slice(0, max - 1) : shown
  const more = shown.length > max ? shown.slice(max - 1) : []
  return (
    <div className={cn('no-print flex items-center gap-1.5', className)} onClick={(e) => e.stopPropagation()}>
      {inline.map((a) => {
        const variant = a.primary ? 'default' : a.danger ? 'destructive' : 'outline'
        const body = (
          <>
            {a.icon ? <a.icon /> : null}
            {a.label}
          </>
        )
        return a.href && !a.disabled ? (
          <Button key={a.label} size="sm" variant={variant} className="rounded-full px-3" asChild>
            <Link href={a.href}>{body}</Link>
          </Button>
        ) : (
          <Button key={a.label} size="sm" variant={variant} className="rounded-full px-3" onClick={a.onClick} disabled={a.disabled}>
            {body}
          </Button>
        )
      })}
      {more.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="rounded-full" aria-label="More actions" />}>
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {more.map((a) => (
              <DropdownMenuItem
                key={a.label}
                disabled={a.disabled}
                variant={a.danger ? 'destructive' : 'default'}
                onClick={a.onClick}
                render={a.href ? <Link href={a.href} /> : undefined}
              >
                {a.icon ? <a.icon /> : null}
                {a.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}

/** A borderless input that fills a grid cell; the cell border is its box. Ring only on focus or error. */
export function GridInput({ className, invalid, ...props }: React.ComponentProps<'input'> & { invalid?: boolean }) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        '-my-1 h-8 w-full min-w-0 rounded-md bg-transparent px-1.5 text-sm outline-none placeholder:text-muted-foreground/60',
        'hover:bg-muted/40 focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring/50',
        'aria-invalid:bg-destructive/5 aria-invalid:ring-2 aria-invalid:ring-destructive/40',
        'disabled:cursor-not-allowed disabled:opacity-60',
        props.type === 'number' && 'text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none',
        className,
      )}
      {...props}
    />
  )
}

/** A titled "name · amount · share" table with a total row (fee report by fee / mode / day, ledger income and expense heads). */
export function AmountShareTable({ title, rows, total, label = 'Name' }: { title: string; rows: Array<{ key: string; amount: number }>; total?: number; label?: string }) {
  const sum = total ?? rows.reduce((a, r) => a + r.amount, 0)
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-sm font-medium">{title}</p>
      {!rows.length ? (
        <p className="rounded-xl border border-border bg-card/60 p-3 text-sm text-muted-foreground">Nothing in this period.</p>
      ) : (
        <Table density="compact">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{label}</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="w-20 text-right">Share</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell className="whitespace-normal">{r.key}</TableCell>
                <TableCell className="text-right">
                  <MoneyCell value={r.amount} />
                </TableCell>
                <TableCell className="text-right text-xs text-muted-foreground tabular-nums">{sum ? `${Math.round((r.amount / sum) * 100)}%` : ''}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="hover:bg-transparent">
              <TableCell>Total</TableCell>
              <TableCell className="text-right">
                <MoneyCell value={sum} />
              </TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      )}
    </div>
  )
}
