'use client'

import { useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { useApiScope } from '@/lib/api/scope'
import { BarChart3, CalendarDays, ExternalLink, X } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/shared/glass-panel'
import { useMediaQuery, WIDE_QUERY } from '@/lib/use-media-query'
import { rowLink } from '@/components/screens/cells'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { NotSpecified } from '@/components/shared/not-specified'
import { ActionButton } from '@/components/screens/form-dialog'
import { DataGrid } from '@/components/screens/data-grid'
import { TODAY } from '@/lib/mock/data'
import type { ColumnSpec, Row, ScreenConfig, StatSpec, TabSpec } from '@/lib/screens/types'
import { useAuth } from '@/lib/auth/auth-context'
import { cn } from '@/lib/utils'

function Stats({ stats }: { stats: StatSpec[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {stats.map((s) => (
        <StatCard key={s.label} label={s.label} value={s.value} icon={s.icon ?? BarChart3} tone={s.tone ?? 'neutral'} hint={s.hint} />
      ))}
    </div>
  )
}

function Segmented({ options, value, onChange }: { options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={cn('rounded-md px-2.5 py-1 transition-colors', value === o ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

function TabBody({ tab, exportName }: { tab: TabSpec; exportName: string }) {
  const rows = useMemo(() => (tab.source ? [] : (tab.rows?.() ?? [])), [tab])
  const localStats = useMemo(() => (tab.source ? [] : (tab.stats?.() ?? [])), [tab])
  const { scope, enabled } = useApiScope()
  const serverStats = useQuery({ queryKey: [...scope, 'grid-stats', tab.source?.key], queryFn: () => tab.source!.stats!(), enabled: enabled && !!tab.source?.stats })
  const stats = tab.source ? (serverStats.data ?? []) : localStats
  const [view, setView] = useState(tab.views?.[0] ?? '')

  // List + detail: from 1920 px a row opens beside the list; the open id lives in the URL.
  const wide = useMediaQuery(WIDE_QUERY)
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const detail = wide ? tab.detail : undefined
  const openId = detail ? params.get(detail.param) : null
  const setOpen = (id: string | null) => {
    if (!detail) return
    const next = new URLSearchParams(params.toString())
    if (id) next.set(detail.param, id)
    else next.delete(detail.param)
    const qs = next.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  // Actions that would go to the row's own page open the panel instead.
  const columns = useMemo<ColumnSpec[] | undefined>(
    () =>
      detail && tab.columns
        ? tab.columns.map((c) =>
            c.kind === 'actions' && c.actions ? { ...c, actions: c.actions.map((a) => (a.href && a.href === tab.rowHref ? { ...a, onClick: (row: Row) => setOpen(row.id) } : a)) } : c,
          )
        : tab.columns,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [detail, tab, params],
  )
  const fullPage = openId && tab.rowHref ? rowLink(tab.rowHref, { id: openId }) : null

  return (
    <div className="flex flex-col gap-4">
      {tab.actions?.length || tab.views?.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {tab.views?.length ? <Segmented options={tab.views} value={view} onChange={setView} /> : <span />}
          <div className="flex flex-wrap gap-2">
            {tab.actions?.map((a) => (
              <ActionButton key={a.label} action={a} />
            ))}
          </div>
        </div>
      ) : null}

      {stats.length ? <Stats stats={stats} /> : null}

      {tab.note ? <p className="rounded-xl border border-info/20 bg-info/5 px-3 py-2 text-xs text-muted-foreground">{tab.note}</p> : null}

      {tab.cards?.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tab.cards.map((c) => (
            <div key={c.title} className="glass-panel flex flex-col gap-3 p-4">
              <div className="flex items-start gap-3">
                {c.icon ? (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <c.icon className="size-5" />
                  </span>
                ) : null}
                <div className="min-w-0">
                  <p className="font-medium">{c.title}</p>
                  <p className="text-sm text-muted-foreground text-pretty">{c.description}</p>
                </div>
              </div>
              {c.meta ? <p className="text-xs text-muted-foreground">{c.meta}</p> : null}
              {c.action ? (
                <div className="mt-auto">
                  <ActionButton action={{ variant: 'outline', ...c.action }} size="sm" />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {tab.notSpecified ? <NotSpecified>{tab.notSpecified}</NotSpecified> : null}

      {columns ? (
        <div className={cn('grid min-w-0 items-start gap-4', openId ? 'grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : 'grid-cols-[minmax(0,1fr)]')}>
          <DataGrid
            key={view}
            columns={columns}
            rows={rows}
            filters={tab.filters}
            requireFilter={tab.requireFilter}
            searchPlaceholder={tab.searchPlaceholder}
            emptyTitle={tab.emptyTitle}
            emptyText={tab.emptyText}
            selectable={tab.selectable}
            rowHref={tab.rowHref}
            exportName={exportName}
            source={tab.source}
            onRowOpen={detail ? (row) => setOpen(row.id) : undefined}
            openId={openId}
          />
          {detail && openId ? (
            <GlassPanel className="sticky top-4 flex max-h-[calc(100vh-2rem)] min-w-0 flex-col overflow-hidden p-0">
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
                <p className="text-sm font-semibold">{detail.title}</p>
                <div className="flex items-center gap-1">
                  {fullPage ? (
                    <Button variant="ghost" size="sm" render={<Link href={fullPage} />} nativeButton={false}>
                      <ExternalLink /> Full page
                    </Button>
                  ) : null}
                  <Button variant="ghost" size="icon-sm" aria-label="Close panel" onClick={() => setOpen(null)}>
                    <X />
                  </Button>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <detail.component key={openId} id={openId} />
              </div>
            </GlassPanel>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function ListScreen({ screen }: { screen: ScreenConfig }) {
  const { session } = useAuth()
  const [scope, setScope] = useState('Active session')
  const [date, setDate] = useState(TODAY)
  const stats = useMemo(() => screen.stats?.() ?? [], [screen])
  const exportName = screen.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={screen.title} description={screen.description ?? `${screen.module} · session ${session}`}>
        {screen.dateFilter ? (
          <label className="flex items-center gap-1.5 text-sm">
            <CalendarDays className="size-4 text-muted-foreground" />
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-8 w-40" />
          </label>
        ) : null}
        {screen.sessionScope ? <Segmented options={['Active session', 'All sessions']} value={scope} onChange={setScope} /> : null}
        {screen.actions?.map((a) => (
          <ActionButton key={a.label} action={a} />
        ))}
      </PageHeader>

      {stats.length ? <Stats stats={stats} /> : null}

      {screen.tabs.length === 1 ? (
        <TabBody tab={screen.tabs[0]!} exportName={exportName} />
      ) : (
        <Tabs defaultValue={screen.tabs[0]!.id} className="gap-4">
          <div className="overflow-x-auto scrollbar-thin">
            <TabsList variant="line" className="h-9 min-w-max justify-start border-b border-border/70 pb-0">
              {screen.tabs.map((t) => (
                <TabsTrigger key={t.id} value={t.id} className="flex-none px-3">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {screen.tabs.map((t) => (
            <TabsContent key={t.id} value={t.id}>
              <TabBody tab={t} exportName={`${exportName}-${t.id}`} />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  )
}
