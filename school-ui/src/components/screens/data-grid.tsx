'use client'

import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Download,
  Filter,
  Maximize2,
  Minimize2,
  Rows3,
  Rows4,
  Search,
  X,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { NativeSelect } from '@/components/shared/native-select'
import { Cell, cellText, rowLink, SAMPLE_ROW_NOTE } from '@/components/screens/cells'
import { errorMessage } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import type { ColumnSpec, FilterSpec, Row, RowSource } from '@/lib/screens/types'
import { cn } from '@/lib/utils'

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' } as const

function defaultAlign(col: ColumnSpec) {
  if (col.align) return col.align
  if (col.kind === 'money' || col.kind === 'number') return 'right'
  return 'left'
}

function pageWindow(current: number, count: number): number[] {
  const start = Math.max(0, Math.min(current - 2, count - 5))
  return Array.from({ length: Math.min(5, count) }, (_, i) => start + i)
}

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Filter labels → the API values a RowSource expects (class name → class id). */
function toServerFilters(applied: Record<string, string>, filters: FilterSpec[]) {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(applied)) {
    if (!v) continue
    const spec = filters.find((f) => f.key === k)
    const i = spec?.options.indexOf(v) ?? -1
    out[k] = spec?.values && i >= 0 ? spec.values[i]! : v
  }
  return out
}

function toCsv(columns: ColumnSpec[], rows: Row[]) {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const head = columns.map((c) => esc(c.header)).join(',')
  const body = rows.map((r) => columns.map((c) => esc(cellText(r[c.key], c))).join(','))
  return [head, ...body].join('\n')
}

/**
 * The list pattern from feature-notes §2: search, Filter, Export, density,
 * Full view, Column options, row actions, numbered pagination with page size.
 */
export function DataGrid({
  columns,
  rows,
  filters = [],
  requireFilter = false,
  searchPlaceholder = 'Search',
  emptyTitle = 'Nothing here yet',
  emptyText,
  selectable = false,
  rowHref,
  exportName = 'export',
  toolbarExtra,
  source,
  onRowOpen,
  openId,
}: {
  columns: ColumnSpec[]
  rows: Row[]
  filters?: FilterSpec[]
  requireFilter?: boolean
  searchPlaceholder?: string
  emptyTitle?: string
  emptyText?: string
  selectable?: boolean
  rowHref?: string
  exportName?: string
  toolbarExtra?: React.ReactNode
  /** Server mode: the API searches, filters and pages; `rows` is ignored. */
  source?: RowSource
  /** Row click handled by the page (side panel) instead of following `rowHref`. */
  onRowOpen?: (row: Row) => void
  /** The row shown in the side panel: highlighted. */
  openId?: string | null
}) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [filterOpen, setFilterOpen] = useState(requireFilter)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [applied, setApplied] = useState<Record<string, string> | null>(requireFilter ? null : {})
  const [hidden, setHidden] = useState<string[]>(() => columns.filter((c) => c.hidden).map((c) => c.key))
  const [dense, setDense] = useState(false)
  const [full, setFull] = useState(false)
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null)
  /** Server lists sort through the API (only the columns it knows); sample lists sort any data column. */
  const canSort = (c: ColumnSpec) => c.kind !== 'actions' && (source ? !!source.sorts?.[c.key] : true)
  const toggleSort = (key: string) => {
    setSort((x) => (x?.key !== key ? { key, dir: 'asc' } : x.dir === 'asc' ? { key, dir: 'desc' } : null))
    setPage(0)
  }

  const visibleCols = columns.filter((c) => !hidden.includes(c.key))

  // ---- server mode ----
  const { scope, enabled } = useApiScope()
  const debouncedQ = useDebounced(q.trim())
  const serverFilters = useQuery({
    queryKey: [...scope, 'grid-filters', source?.key],
    queryFn: () => source!.filters!(),
    enabled: enabled && !!source?.filters,
    staleTime: 5 * 60_000,
  })
  const filterSpecs = source?.filters ? (serverFilters.data ?? []) : filters
  const serverQuery = {
    q: debouncedQ,
    page: page + 1,
    pageSize,
    filters: toServerFilters(applied ?? {}, filterSpecs),
    ...(sort && source?.sorts?.[sort.key] ? { sort: source.sorts[sort.key], order: sort.dir } : {}),
  }
  const server = useQuery({
    queryKey: [...scope, 'grid', source?.key, serverQuery],
    queryFn: () => source!.load(serverQuery),
    enabled: enabled && !!source && applied !== null,
    placeholderData: keepPreviousData,
  })

  const localFiltered = useMemo(() => {
    if (source || applied === null) return []
    const term = q.trim().toLowerCase()
    const list = rows.filter((r) => {
      for (const [k, v] of Object.entries(applied)) if (v && cellText(r[k]) !== v && !cellText(r[k]).startsWith(v)) return false
      if (!term) return true
      return columns.some((c) => cellText(r[c.key], c).toLowerCase().includes(term))
    })
    if (!sort) return list
    const col = columns.find((c) => c.key === sort.key)
    const dir = sort.dir === 'asc' ? 1 : -1
    const val = (r: Row) => {
      const v = r[sort.key]
      return typeof v === 'number' ? v : cellText(v, col)
    }
    return [...list].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir
      return String(x).localeCompare(String(y), 'en-IN', { numeric: true, sensitivity: 'base' }) * dir
    })
  }, [source, rows, q, applied, columns, sort])

  const total = source ? (server.data?.total ?? 0) : localFiltered.length
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(page, pageCount - 1)
  const pageRows = source ? (server.data?.rows ?? []) : localFiltered.slice(current * pageSize, current * pageSize + pageSize)
  const activeFilters = applied ? Object.values(applied).filter(Boolean).length : 0

  /** Everything matching the current search and filters (server mode fetches page by page, up to 2,000 rows). */
  async function allRows(): Promise<Row[]> {
    if (!source) return localFiltered
    const out: Row[] = []
    for (let p = 1; p <= 20; p++) {
      const res = await source.load({ ...serverQuery, page: p, pageSize: 100 })
      out.push(...res.rows)
      if (out.length >= res.total || !res.rows.length) break
    }
    return out
  }

  async function exportCsv() {
    let exportRows: Row[]
    try {
      exportRows = await allRows()
    } catch (err) {
      toast.error(errorMessage(err))
      return
    }
    if (!exportRows.length) {
      toast.info('Nothing to export')
      return
    }
    const filtered = exportRows
    const exportCols = visibleCols.filter((c) => c.kind !== 'actions')
    const blob = new Blob([toCsv(exportCols, filtered)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${exportName}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(`Exported ${filtered.length} rows`)
  }

  const grid = (
    <div className={cn('flex flex-col gap-3', full && 'fixed inset-0 z-50 overflow-auto bg-background p-4')}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(0)
            }}
            placeholder={searchPlaceholder}
            className="h-8 pl-8"
          />
        </div>
        {toolbarExtra}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {filterSpecs.length ? (
            <Button variant={filterOpen || activeFilters ? 'secondary' : 'outline'} size="sm" onClick={() => setFilterOpen((o) => !o)}>
              <Filter />
              Filter
              {activeFilters ? <span className="rounded bg-primary px-1 text-[10px] text-primary-foreground">{activeFilters}</span> : null}
            </Button>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => void exportCsv()}>
            <Download />
            Export
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => setDense((d) => !d)} aria-label="View density" title="View density">
            {dense ? <Rows3 /> : <Rows4 />}
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => setFull((f) => !f)} aria-label="Full view" title="Full view">
            {full ? <Minimize2 /> : <Maximize2 />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="icon-sm" aria-label="Column options" title="Column options" />}>
              <Columns3 />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {columns
                  .filter((c) => c.kind !== 'actions')
                  .map((c) => (
                    <DropdownMenuCheckboxItem
                      key={c.key}
                      checked={!hidden.includes(c.key)}
                      onCheckedChange={(on) => setHidden((h) => (on ? h.filter((k) => k !== c.key) : [...h, c.key]))}
                    >
                      {c.header}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {filterOpen && filterSpecs.length ? (
        <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-3">
          <p className="text-xs text-muted-foreground">Pick a search mode, fill its control, then hit Search.</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {filterSpecs.map((f) => (
              <label key={f.key} className="flex flex-col gap-1 text-xs font-medium text-foreground/80">
                {f.label}
                <NativeSelect
                  options={f.options}
                  placeholder="All"
                  value={draft[f.key] ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                setApplied({ ...draft })
                setPage(0)
              }}
            >
              <Search />
              Search
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft({})
                setApplied(requireFilter ? null : {})
              }}
            >
              <X />
              Reset
            </Button>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-card/80 backdrop-blur-sm">
        {applied === null ? (
          <EmptyState icon={Filter} title={emptyTitle} description={emptyText ?? 'Open Filter, pick a class or student, then Apply.'} />
        ) : source && server.isLoading ? (
          <div className="flex flex-col gap-2 p-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : source && server.isError ? (
          <ErrorState description={errorMessage(server.error)} onRetry={() => void server.refetch()} />
        ) : total === 0 ? (
          <EmptyState title={q || activeFilters ? 'No matches' : emptyTitle} description={q || activeFilters ? 'Try another search or clear the filters.' : (emptyText ?? 'There is nothing to show for this view yet.')} />
        ) : (
          <div className={cn('overflow-x-auto scrollbar-thin transition-opacity', source && server.isPlaceholderData && 'opacity-60')}>
            <Table framed={false} density={dense ? 'compact' : 'comfortable'}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {selectable ? (
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label="Select all"
                        checked={pageRows.length > 0 && pageRows.every((r) => selected.includes(r.id))}
                        onCheckedChange={(on) =>
                          setSelected((s) => (on ? [...new Set([...s, ...pageRows.map((r) => r.id)])] : s.filter((id) => !pageRows.some((r) => r.id === id))))
                        }
                      />
                    </TableHead>
                  ) : null}
                  {visibleCols.map((c) => (
                    <TableHead
                      key={c.key}
                      className={cn(alignClass[defaultAlign(c)], c.kind === 'actions' && 'no-print text-left', c.kind === 'avatar' && 'sticky left-0 z-[2] bg-muted')}
                      aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    >
                      {c.kind === 'actions' ? (
                        'Actions'
                      ) : canSort(c) ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(c.key)}
                          className={cn('inline-flex items-center gap-1 uppercase hover:text-foreground', defaultAlign(c) === 'right' && 'flex-row-reverse', sort?.key === c.key && 'text-foreground')}
                        >
                          {c.header}
                          {sort?.key === c.key ? sort.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
                        </button>
                      ) : (
                        c.header
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={selected.includes(row.id) || openId === row.id ? 'selected' : undefined}
                    aria-current={openId === row.id ? 'true' : undefined}
                    onClick={
                      onRowOpen
                        ? () => onRowOpen(row)
                        : rowHref
                          ? () => {
                              const link = rowLink(rowHref, row)
                              if (link) router.push(link)
                              else toast.info(SAMPLE_ROW_NOTE)
                            }
                          : undefined
                    }
                    className={cn((rowHref || onRowOpen) && 'cursor-pointer')}
                  >
                    {selectable ? (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          aria-label="Select row"
                          checked={selected.includes(row.id)}
                          onCheckedChange={(on) => setSelected((s) => (on ? [...s, row.id] : s.filter((id) => id !== row.id)))}
                        />
                      </TableCell>
                    ) : null}
                    {visibleCols.map((c) => (
                      <TableCell key={c.key} className={cn(alignClass[defaultAlign(c)], c.kind === 'actions' && 'no-print w-px', c.kind === 'avatar' && 'sticky left-0 z-[1] bg-card')}>
                        <Cell col={c} row={row} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {applied !== null && total > 0 ? (
        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>
              {current * pageSize + 1}–{Math.min((current + 1) * pageSize, total)} of {total}
              {selected.length ? ` · ${selected.length} selected` : ''}
            </span>
            <NativeSelect
              aria-label="Rows per page"
              className="w-20"
              options={['10', '25', '50', '100']}
              value={String(pageSize)}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(0)
              }}
            />
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon-sm" onClick={() => setPage(0)} disabled={current === 0} aria-label="First page">
              <ChevronsLeft />
            </Button>
            <Button variant="outline" size="icon-sm" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label="Previous page">
              <ChevronLeft />
            </Button>
            {pageWindow(current, pageCount).map((p) => (
              <Button key={p} variant={p === current ? 'default' : 'outline'} size="icon-sm" onClick={() => setPage(p)} aria-label={`Page ${p + 1}`}>
                {p + 1}
              </Button>
            ))}
            <Button variant="outline" size="icon-sm" onClick={() => setPage(current + 1)} disabled={current >= pageCount - 1} aria-label="Next page">
              <ChevronRight />
            </Button>
            <Button variant="outline" size="icon-sm" onClick={() => setPage(pageCount - 1)} disabled={current >= pageCount - 1} aria-label="Last page">
              <ChevronsRight />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )

  return grid
}
