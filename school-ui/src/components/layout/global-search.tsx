'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, GraduationCap, Search, UserRound } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useQuery } from '@tanstack/react-query'
import { api, type Page } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import { useAuth } from '@/lib/auth/auth-context'
import { useDebounced } from '@/lib/hooks/use-debounced'
import { allPages } from '@/lib/navigation'
import { cn } from '@/lib/utils'

type SearchTab = 'students' | 'staff' | 'pages'
type Hit = { id: string; title: string; sub: string; href: string; icon: typeof FileText }
interface StudentHit { id: string; name: string; classLabel: string; admissionNo: string; srNo: string | null; fatherName: string | null; status: string }
interface StaffHit { id: string; name: string; empCode: string; primaryRole: string; department: string; active: boolean }

/** Ctrl+K search across students, staff and pages (feature-notes §2 top bar). */
export function GlobalSearch() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<SearchTab>('students')
  const [scope, setScope] = useState<'active' | 'all'>('active')
  const [q, setQ] = useState('')
  const term = useDebounced(q.trim(), 250)
  const { hasPermission } = useAuth()
  const { scope: apiScope, enabled } = useApiScope()
  const canStudents = hasPermission('students.view')
  const canStaff = hasPermission('hr.view')
  const remote = useQuery({
    queryKey: [...apiScope, 'global-search', tab, scope, term],
    queryFn: async (): Promise<Hit[]> => {
      if (tab === 'students') {
        const page = await api.get<Page<StudentHit>>('/students', { q: term || undefined, pageSize: 8, withFees: false, status: scope === 'active' ? 'Active' : undefined })
        return page.items.map((s) => ({
          id: s.id,
          title: s.name,
          sub: [s.classLabel, s.admissionNo, s.srNo ? `SR ${s.srNo}` : '', s.fatherName, s.status !== 'Active' ? s.status : ''].filter(Boolean).join(' · '),
          href: `/student-management/students/${s.id}`,
          icon: GraduationCap,
        }))
      }
      const page = await api.get<Page<StaffHit>>('/staff', { q: term || undefined, pageSize: 8 })
      return page.items.map((s) => ({
        id: s.id,
        title: s.name,
        sub: [s.empCode, s.primaryRole, s.department, s.active ? '' : 'De-active'].filter(Boolean).join(' · '),
        href: `/hr/staff/${s.id}`,
        icon: UserRound,
      }))
    },
    enabled: open && enabled && ((tab === 'students' && canStudents) || (tab === 'staff' && canStaff)),
    placeholderData: (prev) => prev,
    staleTime: 30_000,
  })
  const blocked = (tab === 'students' && !canStudents) || (tab === 'staff' && !canStaff)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const results: Hit[] = useMemo(() => {
    if (tab !== 'pages') return remote.data ?? []
    const term = q.trim().toLowerCase()
    const list = term ? allPages.filter((p) => p.title.toLowerCase().includes(term) || p.group.toLowerCase().includes(term)) : allPages
    return list.slice(0, 10).map((p) => ({ id: p.href, title: p.title, sub: p.group, href: p.href, icon: FileText }))
  }, [q, tab, remote.data])

  function go(href: string) {
    setOpen(false)
    setQ('')
    router.push(href)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search students, staff and pages"
        className="flex h-9 w-full max-w-md items-center gap-2 rounded-xl border border-border/70 bg-background/60 px-3 text-sm text-muted-foreground transition-colors hover:bg-background"
      >
        <Search className="size-4" />
        <span className="flex-1 truncate text-left">Search students, staff and pages</span>
        <kbd className="hidden rounded-md border bg-muted px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[12%] translate-y-0 gap-3 sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Search</DialogTitle>
            <DialogDescription>Search students, staff, and pages across the workspace.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs value={tab} onValueChange={(v) => setTab(v as SearchTab)}>
              <TabsList>
                {canStudents ? <TabsTrigger value="students">Students</TabsTrigger> : null}
                {canStaff ? <TabsTrigger value="staff">Staff</TabsTrigger> : null}
                <TabsTrigger value="pages">Pages</TabsTrigger>
              </TabsList>
            </Tabs>
            {tab === 'students' ? (
              <div className="flex rounded-lg bg-muted p-0.5 text-xs">
                {(['active', 'all'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={cn('rounded-md px-2 py-1', scope === s ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground')}
                  >
                    {s === 'active' ? 'Active' : 'All statuses'}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              tab === 'students'
                ? 'Type to search students by student name, SR no or mobile'
                : tab === 'staff'
                  ? 'Type to search staff by name or employee code'
                  : 'Type to search pages'
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) go(results[0].href)
            }}
          />
          <div className="max-h-80 overflow-y-auto scrollbar-thin">
            {blocked ? (
              <p className="py-8 text-center text-sm text-muted-foreground">You do not have access to this list.</p>
            ) : tab !== 'pages' && remote.isLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Searching…</p>
            ) : tab !== 'pages' && remote.isError ? (
              <p className="py-8 text-center text-sm text-destructive">Search failed. Try again.</p>
            ) : results.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No matches.</p>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {results.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => go(r.href)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
                    >
                      <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <r.icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{r.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{r.sub}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
