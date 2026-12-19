'use client'

import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { NativeSelect } from '@/components/shared/native-select'
import { cn } from '@/lib/utils'

/**
 * The one table for SchoolERP lists, registers and reports.
 * Columns are config; sorting, paging, loading / empty / error states, row selection
 * and the phone card layout come for free. Wide screens get the full grid; below `md`
 * each row becomes a card (unless `cards={false}`, then the grid scrolls sideways).
 */
export interface Column<T> {
  id: string
  header: React.ReactNode
  cell: (row: T, index: number) => React.ReactNode
  align?: 'left' | 'right' | 'center'
  /** Extra classes for the column's cells and header (e.g. a width: "w-32"). */
  className?: string
  /** Makes the header clickable: ascending, descending, off. */
  sortValue?: (row: T) => string | number | null | undefined
  /** Hide below this width (grid only); phones use `hideOnCard`. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  /** Keeps the column visible while the grid scrolls sideways (first column only). */
  sticky?: boolean
  /** Footer cell (totals row). */
  footer?: React.ReactNode
  hideOnCard?: boolean
  /** On cards: no label, full width (action buttons). */
  cardFull?: boolean
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[] | undefined
  getRowKey: (row: T) => string
  isLoading?: boolean
  isError?: boolean
  error?: string
  onRetry?: () => void
  onRowClick?: (row: T) => void
  /** Rows per page; 0 shows everything. */
  pageSize?: number
  pageSizes?: number[]
  density?: 'comfortable' | 'compact'
  empty?: React.ReactNode
  emptyTitle?: string
  emptyText?: string
  /** Phone layout: one card per row (default) or the grid scrolling sideways. */
  cards?: boolean
  cardTitle?: (row: T) => React.ReactNode
  selectable?: boolean
  selected?: string[]
  onSelectedChange?: (ids: string[]) => void
  /** Rendered beside the paging line (e.g. "₹1,20,000 due"). */
  summary?: React.ReactNode
  rowClassName?: (row: T) => string | undefined
  className?: string
  /** Draw the frame here (default) or leave it to the parent. */
  framed?: boolean
}

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' } as const
const hideClass = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell', '2xl': 'hidden 2xl:table-cell' } as const
const stickyClass = 'sticky left-0 z-[1] bg-card shadow-[1px_0_0_var(--border)]'

export function DataTable<T>({
  columns,
  data,
  getRowKey,
  isLoading,
  isError,
  error,
  onRetry,
  onRowClick,
  pageSize: initialPageSize = 25,
  pageSizes = [10, 25, 50, 100],
  density = 'comfortable',
  empty,
  emptyTitle = 'No records found',
  emptyText = 'There is nothing to show here yet.',
  cards = true,
  cardTitle,
  selectable,
  selected = [],
  onSelectedChange,
  summary,
  rowClassName,
  className,
  framed = true,
}: DataTableProps<T>) {
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const [sort, setSort] = useState<{ id: string; dir: 'asc' | 'desc' } | null>(null)

  const sorted = useMemo(() => {
    const rows = data ?? []
    const col = sort && columns.find((c) => c.id === sort.id)
    if (!sort || !col?.sortValue) return rows
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a)
      const vb = col.sortValue!(b)
      if (va === vb) return 0
      if (va === null || va === undefined) return 1
      if (vb === null || vb === undefined) return -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir
      return String(va).localeCompare(String(vb), 'en-IN', { numeric: true, sensitivity: 'base' }) * dir
    })
  }, [data, sort, columns])

  const all = pageSize <= 0
  const pageCount = all ? 1 : Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, pageCount - 1)
  const rows = all ? sorted : sorted.slice(current * pageSize, current * pageSize + pageSize)
  const hasFooter = columns.some((c) => c.footer !== undefined)

  const toggleSort = (id: string) => {
    setSort((s) => (s?.id !== id ? { id, dir: 'asc' } : s.dir === 'asc' ? { id, dir: 'desc' } : null))
    setPage(0)
  }
  const pageIds = rows.map(getRowKey)
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.includes(id))
  const setSel = (ids: string[]) => onSelectedChange?.(ids)

  const frame = cn(framed && 'overflow-hidden rounded-xl border border-border bg-card/60')

  if (isError) {
    return (
      <div className={cn(frame, className)}>
        <ErrorState description={error} onRetry={onRetry} />
      </div>
    )
  }

  const colClass = (c: Column<T>) => cn(alignClass[c.align ?? 'left'], c.hideBelow && hideClass[c.hideBelow], c.sticky && stickyClass, c.className)

  const head = (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        {selectable ? (
          <TableHead className="w-10">
            <Checkbox
              aria-label="Select all on this page"
              checked={allOnPage}
              onCheckedChange={(on) => setSel(on ? [...new Set([...selected, ...pageIds])] : selected.filter((id) => !pageIds.includes(id)))}
            />
          </TableHead>
        ) : null}
        {columns.map((c) => {
          const active = sort?.id === c.id
          const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
          return (
            <TableHead key={c.id} className={cn(colClass(c), c.sticky && 'bg-muted')} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
              {c.sortValue ? (
                <button
                  type="button"
                  onClick={() => toggleSort(c.id)}
                  className={cn('inline-flex items-center gap-1 uppercase hover:text-foreground', c.align === 'right' && 'flex-row-reverse', active && 'text-foreground')}
                >
                  {c.header}
                  <Icon className={cn('size-3', !active && 'opacity-40')} />
                </button>
              ) : (
                c.header
              )}
            </TableHead>
          )
        })}
      </TableRow>
    </TableHeader>
  )

  const grid = (
    <Table framed={false} density={density}>
      {head}
      <TableBody>
        {isLoading
          ? Array.from({ length: 6 }, (_, i) => (
              <TableRow key={i} className="hover:bg-transparent">
                {selectable ? <TableCell /> : null}
                {columns.map((c) => (
                  <TableCell key={c.id} className={colClass(c)}>
                    <Skeleton className={cn('h-4 w-full max-w-32', c.align === 'right' && 'ml-auto')} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          : rows.map((row, i) => {
              const key = getRowKey(row)
              return (
                <TableRow
                  key={key}
                  data-state={selected.includes(key) ? 'selected' : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && 'cursor-pointer', rowClassName?.(row))}
                >
                  {selectable ? (
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        aria-label="Select row"
                        checked={selected.includes(key)}
                        onCheckedChange={(on) => setSel(on ? [...selected, key] : selected.filter((id) => id !== key))}
                      />
                    </TableCell>
                  ) : null}
                  {columns.map((c) => (
                    <TableCell key={c.id} className={colClass(c)}>
                      {c.cell(row, current * (all ? 0 : pageSize) + i)}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}
      </TableBody>
      {hasFooter && !isLoading ? (
        <TableFooter>
          <TableRow className="hover:bg-transparent">
            {selectable ? <TableCell /> : null}
            {columns.map((c) => (
              <TableCell key={c.id} className={cn(colClass(c), c.sticky && 'bg-muted')}>
                {c.footer}
              </TableCell>
            ))}
          </TableRow>
        </TableFooter>
      ) : null}
    </Table>
  )

  const isEmpty = !isLoading && sorted.length === 0
  const cardCols = columns.filter((c) => !c.hideOnCard)

  return (
    <div className={cn('space-y-3', className)}>
      {isEmpty ? (
        <div className={frame}>{empty ?? <EmptyState title={emptyTitle} description={emptyText} />}</div>
      ) : (
        <>
          <div className={cn(frame, cards && 'hidden md:block')}>{grid}</div>
          {cards ? (
            <div className="flex flex-col gap-2.5 md:hidden">
              {isLoading
                ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)
                : rows.map((row, i) => {
                    const key = getRowKey(row)
                    return (
                      <div
                        key={key}
                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                        className={cn('rounded-xl border border-border bg-card/70 p-3.5', onRowClick && 'cursor-pointer active:bg-muted/50', selected.includes(key) && 'border-primary/50')}
                      >
                        {cardTitle || selectable ? (
                          <div className="mb-2 flex items-start gap-2.5">
                            {selectable ? (
                              <span onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  aria-label="Select row"
                                  checked={selected.includes(key)}
                                  onCheckedChange={(on) => setSel(on ? [...selected, key] : selected.filter((id) => id !== key))}
                                />
                              </span>
                            ) : null}
                            {cardTitle ? <div className="min-w-0 flex-1 font-medium">{cardTitle(row)}</div> : null}
                          </div>
                        ) : null}
                        <dl className="flex flex-col gap-1.5 text-sm">
                          {cardCols.map((c) =>
                            c.cardFull ? (
                              <div key={c.id} className="flex flex-wrap gap-2 pt-1.5 [&_a]:min-h-10 [&_button]:min-h-10">
                                {c.cell(row, i)}
                              </div>
                            ) : (
                              <div key={c.id} className="flex items-start justify-between gap-3">
                                <dt className="shrink-0 text-xs text-muted-foreground">{c.header}</dt>
                                <dd className="min-w-0 text-right">{c.cell(row, i)}</dd>
                              </div>
                            ),
                          )}
                        </dl>
                      </div>
                    )
                  })}
            </div>
          ) : null}
        </>
      )}

      {!isLoading && sorted.length > 0 && (sorted.length > Math.min(...pageSizes) || summary) ? (
        <div className="no-print flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <span>
              Showing {all ? 1 : current * pageSize + 1}–{all ? sorted.length : Math.min((current + 1) * pageSize, sorted.length)} of {sorted.length}
              {selected.length ? ` · ${selected.length} selected` : ''}
            </span>
            {sorted.length > Math.min(...pageSizes) ? (
              <NativeSelect
                aria-label="Rows per page"
                className="w-20"
                options={pageSizes.map(String)}
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setPage(0)
                }}
              />
            ) : null}
            {summary ? <span className="text-foreground">{summary}</span> : null}
          </div>
          {pageCount > 1 ? (
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => setPage(current - 1)} disabled={current === 0}>
                <ChevronLeft />
                Previous
              </Button>
              <span className="px-1 text-muted-foreground tabular-nums">
                {current + 1} / {pageCount}
              </span>
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => setPage(current + 1)} disabled={current >= pageCount - 1}>
                Next
                <ChevronRight />
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
