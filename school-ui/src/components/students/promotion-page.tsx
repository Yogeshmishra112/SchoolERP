'use client'

import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRightLeft, CalendarPlus, GraduationCap } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { MoneyCell } from '@/components/shared/table-parts'
import { NativeSelect } from '@/components/shared/native-select'
import { StatusBadge } from '@/components/shared/status-badge'
import { PageHeader } from '@/components/shared/page-header'
import { api, errorMessage, type Page } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import type { ApiStudent } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'
import { classLabel, fetchClasses, type ApiClass } from '@/lib/screens/sources'
import { ErrorState } from '@/components/shared/error-state'

interface SessionRow {
  id: string
  name: string
  startDate: string
  endDate: string
  active: boolean
}

type Target = { studentId: string; classId: string; classLabel: string; section: string }

function useClasses() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
}

function useSessions() {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'sessions'],
    queryFn: async () => {
      const r = await api.get<SessionRow[] | Page<SessionRow>>('/sessions')
      return Array.isArray(r) ? r : r.items
    },
    enabled,
  })
}

function useSection(classId: string, section: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'promotion-section', classId, section],
    queryFn: () => api.get<Page<ApiStudent>>('/students', { classId, section, status: 'Active', pageSize: 100 }),
    enabled: enabled && !!classId && !!section,
  })
}

function Picker({ label, classes, classId, section, onChange }: { label?: string; classes: ApiClass[]; classId: string; section: string; onChange: (c: string, s: string) => void }) {
  const cls = classes.find((c) => c.id === classId)
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1.5">
        <Label>{label ?? 'Class'}</Label>
        <NativeSelect
          className="w-44"
          options={classes.map(classLabel)}
          placeholder="Pick a class"
          value={cls ? classLabel(cls) : ''}
          onChange={(e) => {
            const c = classes.find((x) => classLabel(x) === e.target.value)
            onChange(c?.id ?? '', c?.sections.includes(section) ? section : (c?.sections[0] ?? ''))
          }}
        />
      </div>
      <div className="grid gap-1.5">
        <Label>Section</Label>
        <NativeSelect className="w-28" options={cls?.sections ?? []} value={section} disabled={!cls} onChange={(e) => onChange(classId, e.target.value)} />
      </div>
    </div>
  )
}

/** The session that follows `s`: 2026-2027 → 2027-2028, dates one year on. */
function nextSession(s: SessionRow) {
  const [a, b] = s.name.split('-').map(Number)
  const shift = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`
  return { name: `${(a ?? 0) + 1}-${(b ?? 0) + 1}`, startDate: shift(s.startDate), endDate: shift(s.endDate) }
}

function CreateSession({ current }: { current: SessionRow }) {
  const next = nextSession(current)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const { scope } = useApiScope()
  async function create() {
    setBusy(true)
    try {
      await api.post('/sessions', { ...next, summerFrom: '08:00', summerTo: '14:00', winterFrom: '09:00', winterTo: '15:00', activeTiming: 'Summer', studentLimit: 0 })
      toast.success(`Session ${next.name} created. It stays inactive until you switch to it.`)
      setAsking(false)
      await qc.invalidateQueries({ queryKey: scope })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <EmptyState
        icon={CalendarPlus}
        title={`No session after ${current.name} yet`}
        description={`Students are promoted into the next session. Create ${next.name} (${next.startDate} to ${next.endDate}) first. It is not made active: this year carries on as it is.`}
        action={
          <Button onClick={() => setAsking(true)}>
            <CalendarPlus /> Create {next.name}
          </Button>
        }
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Create session ${next.name}?`}
        description={`From ${next.startDate} to ${next.endDate}. ${current.name} stays the active session; switch later from the session menu at the top.`}
        confirmLabel="Create session"
        loading={busy}
        onConfirm={() => void create()}
      />
    </>
  )
}

// ---- Promote ------------------------------------------------------------------------------------

function ResultBadge({ r }: { r?: { result: string; percent: number | null } }) {
  if (!r || r.result === 'NotSet' || r.result === 'Pending') return <span className="text-xs text-muted-foreground">—</span>
  const tone = r.result === 'Pass' ? 'success' : r.result === 'Fail' ? 'danger' : 'warning'
  return (
    <StatusBadge tone={tone}>
      {r.result}
      {r.percent != null ? ` · ${r.percent}%` : ''}
    </StatusBadge>
  )
}

function Promote({ classes, sessions, current }: { classes: ApiClass[]; sessions: SessionRow[]; current: SessionRow }) {
  const later = sessions.filter((s) => s.startDate > current.startDate).sort((a, b) => a.startDate.localeCompare(b.startDate))
  const [from, setFrom] = useState({ classId: '', section: '' })
  const [pickedSession, setToSessionId] = useState('')
  const toSessionId = pickedSession || later[0]?.id || ''
  const [to, setTo] = useState({ classId: '', section: '' })
  const [perRow, setPerRow] = useState<Record<string, string>>({})
  const [left, setLeft] = useState<string[]>([])
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const { scope, enabled } = useApiScope()
  const list = useSection(from.classId, from.section)
  const targets = useQuery({
    queryKey: [...scope, 'promotion-targets', toSessionId, from.classId, from.section],
    queryFn: () => api.get<Target[]>('/students/promotion-targets', { toSessionId, classId: from.classId, section: from.section }),
    enabled: enabled && !!toSessionId && !!from.classId && !!from.section,
  })
  // The session's final result (Published exams only), so failed students can be kept back.
  const results = useQuery({
    queryKey: [...scope, 'final-results', from.classId],
    queryFn: () => api.get<Array<{ studentId: string; result: string; percent: number | null; grade: string | null }>>('/exams/final-results', { classId: from.classId }),
    enabled: enabled && !!from.classId,
  })
  if (!later.length) return <CreateSession current={current} />
  const students = list.data?.items ?? []
  const already = new Map((targets.data ?? []).map((t) => [t.studentId, t]))
  const resultOf = new Map((results.data ?? []).map((r) => [r.studentId, r]))
  const failed = students.filter((s) => resultOf.get(s.id)?.result === 'Fail')
  const compartment = students.filter((s) => resultOf.get(s.id)?.result === 'Compartment')
  const noResult = students.filter((s) => { const r = resultOf.get(s.id)?.result; return !r || r === 'Pending' || r === 'NotSet' }).length
  const chosen = students.filter((s) => !left.includes(s.id))
  const withDues = students.filter((s) => s.dues > 0)
  const session = later.find((s) => s.id === toSessionId)
  const classOf = (id: string) => classes.find((c) => c.id === id)
  const rowClass = (s: ApiStudent) => perRow[s.id] ?? to.classId
  const sectionFor = (classId: string) => (classOf(classId)?.sections.includes(to.section) ? to.section : (classOf(classId)?.sections[0] ?? 'A'))

  function pickFrom(classId: string, section: string) {
    setFrom({ classId, section })
    setPerRow({})
    setLeft([])
    const i = classes.findIndex((c) => c.id === classId)
    const next = classes[i + 1]
    setTo(next ? { classId: next.id, section: next.sections.includes(section) ? section : next.sections[0]! } : { classId: '', section: '' })
  }

  async function promote() {
    setBusy(true)
    try {
      const moves = chosen.map((s) => ({ studentId: s.id, classId: rowClass(s), section: sectionFor(rowClass(s)) }))
      const r = await api.post<{ moved: number }>('/students/promote', { toSessionId, moves })
      toast.success(`${r.moved} student${r.moved === 1 ? '' : 's'} placed in ${session?.name}.`)
      setAsking(false)
      await qc.invalidateQueries({ queryKey: scope })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const lastClass = from.classId && !to.classId
  return (
    <GlassPanel className="grid gap-4 p-4">
      <div className="flex flex-wrap items-end gap-6">
        <Picker label={`From (${current.name})`} classes={classes} {...from} onChange={pickFrom} />
        <div className="grid gap-1.5">
          <Label>Into session</Label>
          <NativeSelect className="w-36" options={later.map((s) => s.name)} value={session?.name ?? ''} onChange={(e) => setToSessionId(later.find((s) => s.name === e.target.value)?.id ?? '')} />
        </div>
        <Picker label="Promote to class" classes={classes} {...to} onChange={(classId, section) => setTo({ classId, section })} />
      </div>
      {lastClass ? (
        <p className="text-sm text-muted-foreground">This is the last class. Students who pass out leave with a Transfer Certificate (Student Management › Transfer Certificate) instead of a promotion.</p>
      ) : null}
      {!from.section ? (
        <EmptyState icon={GraduationCap} title="Pick the class to promote" description="Its active students are listed with their dues. Untick anyone who stays back, or set a different class for a row." />
      ) : list.isLoading ? (
        <Skeleton className="h-48" />
      ) : list.isError ? (
        <ErrorState description={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !students.length ? (
        <EmptyState title="No active students in this section" />
      ) : (
        <>
          {failed.length || compartment.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
              <span>
                Final result: {failed.length} failed{compartment.length ? `, ${compartment.length} compartment (promote them only after they pass the supplementary exam)` : ''}.
              </span>
              {failed.length ? (
                <Button variant="outline" size="sm" onClick={() => setPerRow((p) => ({ ...p, ...Object.fromEntries(failed.map((s) => [s.id, from.classId])) }))}>
                  Keep failed students in this class
                </Button>
              ) : null}
            </div>
          ) : noResult === students.length ? (
            <p className="text-sm text-muted-foreground">No published final result for this class yet (Examinations › Report Card). You can still promote; results show here once the annual exam is published.</p>
          ) : null}
          {withDues.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
              <span>
                {withDues.length} student{withDues.length === 1 ? ' has' : 's have'} {formatINR(withDues.reduce((a, s) => a + s.dues, 0))} due for {current.name}. Promotion does not clear it: the dues stay on{' '}
                {current.name} and are collected from that session.
              </span>
              <Button variant="outline" size="sm" onClick={() => setLeft((l) => [...new Set([...l, ...withDues.map((s) => s.id)])])}>
                Leave out students with dues
              </Button>
            </div>
          ) : null}
          <Table density="compact">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-8">
                    <Checkbox aria-label="Select all" checked={!left.length} onCheckedChange={(on) => setLeft(on ? [] : students.map((s) => s.id))} />
                  </TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead className="text-right">Dues</TableHead>
                  <TableHead>New class</TableHead>
                  <TableHead>In {session?.name}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => {
                  const t = already.get(s.id)
                  const cls = classOf(rowClass(s))
                  return (
                    <TableRow key={s.id} data-state={!left.includes(s.id) ? 'selected' : undefined}>
                      <TableCell>
                        <Checkbox aria-label={`Promote ${s.name}`} checked={!left.includes(s.id)} onCheckedChange={(on) => setLeft((l) => (on ? l.filter((i) => i !== s.id) : [...l, s.id]))} />
                      </TableCell>
                      <TableCell>
                        <span className="font-medium">{s.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          Roll {s.rollNo ?? '—'} · {s.admissionNo}
                        </span>
                      </TableCell>
                      <TableCell>
                        <ResultBadge r={resultOf.get(s.id)} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyCell value={s.dues} tone="due" />
                      </TableCell>
                      <TableCell>
                        <NativeSelect
                          className="w-40"
                          aria-label="New class"
                          options={classes.map(classLabel)}
                          placeholder="Pick"
                          value={cls ? classLabel(cls) : ''}
                          onChange={(e) => setPerRow((p) => ({ ...p, [s.id]: classes.find((c) => classLabel(c) === e.target.value)?.id ?? '' }))}
                        />
                        {rowClass(s) === from.classId ? <span className="text-xs text-muted-foreground">Repeats the class</span> : null}
                      </TableCell>
                      <TableCell className="text-xs">{t ? `${t.classLabel} ${t.section}` : <span className="text-muted-foreground">Not yet</span>}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          <div className="flex justify-end">
            <Button disabled={!chosen.length || chosen.some((s) => !rowClass(s)) || busy} onClick={() => setAsking(true)}>
              <GraduationCap /> Promote {chosen.length} student{chosen.length === 1 ? '' : 's'}
            </Button>
          </div>
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            title={`Promote ${chosen.length} student${chosen.length === 1 ? '' : 's'} into ${session?.name}?`}
            description={`They join their new class in ${session?.name}; ${current.name} records, receipts and dues stay as they are. Students already placed in ${session?.name} are moved to the class picked here. Roll numbers are set later in Bulk Edit.`}
            confirmLabel="Promote"
            loading={busy}
            onConfirm={() => void promote()}
          />
        </>
      )}
    </GlassPanel>
  )
}

// ---- Migrate (change class or section within this session) --------------------------------------

function Migrate({ classes, current }: { classes: ApiClass[]; current: SessionRow }) {
  const [from, setFrom] = useState({ classId: '', section: '' })
  const [to, setTo] = useState({ classId: '', section: '' })
  const [picked, setPicked] = useState<string[]>([])
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const list = useSection(from.classId, from.section)
  const students = list.data?.items ?? []
  const toCls = classes.find((c) => c.id === to.classId)
  const sameClass = to.classId === from.classId

  async function move() {
    setBusy(true)
    try {
      await api.post('/students/bulk-update', { items: picked.map((id) => (sameClass ? { id, section: to.section } : { id, classId: to.classId, section: to.section })) })
      toast.success(`${picked.length} student${picked.length === 1 ? '' : 's'} moved to ${toCls ? classLabel(toCls) : ''} ${to.section}.`)
      setPicked([])
      setAsking(false)
      await qc.invalidateQueries({ queryKey: scope })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassPanel className="grid gap-4 p-4">
      <p className="text-sm text-muted-foreground">
        Moves students to another class or section within {current.name}, for example a section change or a wrong class at admission. A class change bills the new class&apos;s fees for the
        months not yet paid.
      </p>
      <div className="flex flex-wrap items-end gap-6">
        <Picker label="From class" classes={classes} {...from} onChange={(classId, section) => (setFrom({ classId, section }), setPicked([]), setTo({ classId, section: '' }))} />
        <Picker label="Move to class" classes={classes} {...to} onChange={(classId, section) => setTo({ classId, section })} />
      </div>
      {!from.section ? (
        <EmptyState icon={ArrowRightLeft} title="Pick a class and section" description="Tick the students to move, pick where they go, then Move." />
      ) : list.isLoading ? (
        <Skeleton className="h-48" />
      ) : list.isError ? (
        <ErrorState description={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !students.length ? (
        <EmptyState title="No active students in this section" />
      ) : (
        <>
          <Table density="compact">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-8">
                    <Checkbox aria-label="Select all" checked={picked.length === students.length} onCheckedChange={(on) => setPicked(on ? students.map((s) => s.id) : [])} />
                  </TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Father</TableHead>
                  <TableHead className="text-right">Dues</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => (
                  <TableRow key={s.id} data-state={picked.includes(s.id) ? 'selected' : undefined}>
                    <TableCell>
                      <Checkbox aria-label={`Move ${s.name}`} checked={picked.includes(s.id)} onCheckedChange={(on) => setPicked((p) => (on ? [...p, s.id] : p.filter((i) => i !== s.id)))} />
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{s.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        Roll {s.rollNo ?? '—'} · {s.admissionNo}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{s.fatherName || '—'}</TableCell>
                    <TableCell className="text-right">
                      <MoneyCell value={s.dues} tone="due" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          <div className="flex justify-end">
            <Button disabled={!picked.length || !to.section || (sameClass && to.section === from.section) || busy} onClick={() => setAsking(true)}>
              <ArrowRightLeft /> Move {picked.length || ''} student{picked.length === 1 ? '' : 's'}
            </Button>
          </div>
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            title={`Move ${picked.length} student${picked.length === 1 ? '' : 's'} to ${toCls ? classLabel(toCls) : ''} ${to.section}?`}
            description={sameClass ? 'Only the section changes; fees stay the same.' : 'Receipts already made stay as they are. Months not yet paid are billed at the new class fees.'}
            confirmLabel="Move"
            loading={busy}
            onConfirm={() => void move()}
          />
        </>
      )}
    </GlassPanel>
  )
}

export function PromotionPage() {
  const router = useRouter()
  const params = useSearchParams()
  const tab = params.get('tab') ?? 'promote'
  const classes = useClasses()
  const sessions = useSessions()
  const { sessionId } = useAuth()
  const current = sessions.data?.find((s) => s.id === sessionId)
  return (
    <div className="grid gap-5">
      <PageHeader title="Promotion & Migration" description="Promote a class into next session, or move students to another class or section this session. Dues are shown before anyone moves." />
      <Tabs value={tab} onValueChange={(v) => router.replace(`?tab=${v}`, { scroll: false })}>
        <TabsList>
          <TabsTrigger value="promote">
            <GraduationCap /> Promotion
          </TabsTrigger>
          <TabsTrigger value="migrate">
            <ArrowRightLeft /> Migration
          </TabsTrigger>
        </TabsList>
        {classes.isError || sessions.isError ? (
          <ErrorState description={errorMessage(classes.error ?? sessions.error)} onRetry={() => void (classes.isError ? classes.refetch() : sessions.refetch())} />
        ) : classes.isLoading || sessions.isLoading || !current ? (
          <Skeleton className="mt-4 h-64" />
        ) : (
          <>
            <TabsContent value="promote" className="mt-4">
              <Promote classes={classes.data ?? []} sessions={sessions.data ?? []} current={current} />
            </TabsContent>
            <TabsContent value="migrate" className="mt-4">
              <Migrate classes={classes.data ?? []} current={current} />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
