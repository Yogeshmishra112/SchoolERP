'use client'

import { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarClock, DoorOpen, Eraser, Plus, Save, Sparkles, Trash2, UserRoundX } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { GridInput } from '@/components/shared/table-parts'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { useStaffOptions } from '@/lib/api/academics'
import { ApiError, errorMessage } from '@/lib/api/client'
import { AllocationTab } from '@/components/academics/allocation-tab'
import {
  DAY_LONG,
  DAY_SHORT,
  fetchSuggestion,
  useBell,
  useClassGrid,
  useOverview,
  useRooms,
  useAway,
  useSubPlan,
  useSubstitutions,
  useTeacherView,
  useTimetableMutations,
  type BellPeriod,
  type ClassGrid,
  type PeriodNow,
  type SlotCell,
  type TeacherView,
} from '@/lib/api/timetable'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { classLabel } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'
import { ClassSelect, useClassList } from '@/components/exams/exams-page'
import { ErrorState } from '@/components/shared/error-state'

const todayIso = () => new Date().toLocaleDateString('en-CA')
const cellKey = (d: number, p: number) => `${d}|${p}`

// ---- class timetable ----------------------------------------------------------------------------

function CellDialog({
  grid,
  cell,
  day,
  period,
  onSave,
  onClose,
}: {
  grid: ClassGrid
  cell: SlotCell | undefined
  day: number
  period: PeriodNow
  onSave: (c: SlotCell | null) => void
  onClose: () => void
}) {
  const staff = useStaffOptions()
  const rooms = useRooms()
  const [subjectId, setSubject] = useState(cell?.subjectId ?? '')
  const [staffId, setStaff] = useState(cell?.staffId ?? '')
  const [roomId, setRoom] = useState(cell?.roomId ?? '')
  const subject = grid.subjects.find((s) => s.id === subjectId)
  const pickSubject = (id: string) => {
    setSubject(id)
    // The section's subject teacher comes with the subject.
    setStaff(grid.subjects.find((s) => s.id === id)?.teacherId ?? '')
  }
  const staffList = staff.data ?? []
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {DAY_LONG[day]}, {period.name}
          </DialogTitle>
          <DialogDescription>
            {period.start}–{period.end}. The teacher comes from the subject allocation; change it for a combined or games period.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="cell-subject">Subject</Label>
            <NativeSelect
              id="cell-subject"
              options={grid.subjects.map((s) => s.name)}
              placeholder="Pick a subject"
              value={subject?.name ?? ''}
              onChange={(e) => pickSubject(grid.subjects.find((s) => s.name === e.target.value)?.id ?? '')}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cell-teacher">Teacher</Label>
            <NativeSelect
              id="cell-teacher"
              options={[...staffList]
                .sort((a, b) => Number(b.id === subject?.teacherId) - Number(a.id === subject?.teacherId))
                .map((s) => ({ value: s.id, label: `${s.name} (${s.empCode})${s.id === subject?.teacherId ? ' · allocated' : ''}` }))}
              placeholder="No teacher"
              value={staffId}
              onChange={(e) => setStaff(e.target.value)}
            />
            {subject && !subject.teacherId ? <p className="text-xs text-warning">No teacher allocated for {subject.name} in this section (Time Table › Subject allocation).</p> : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cell-room">Room (optional)</Label>
            <NativeSelect
              id="cell-room"
              options={(rooms.data ?? []).map((r) => r.name)}
              placeholder="Own classroom"
              value={(rooms.data ?? []).find((r) => r.id === roomId)?.name ?? ''}
              onChange={(e) => setRoom((rooms.data ?? []).find((r) => r.name === e.target.value)?.id ?? '')}
            />
          </div>
        </div>
        <DialogFooter className="sm:justify-between">
          {cell ? (
            <Button variant="ghost" onClick={() => onSave(null)}>
              <Eraser /> Clear
            </Button>
          ) : (
            <span />
          )}
          <Button
            disabled={!subjectId}
            onClick={() =>
              onSave({
                day,
                period: period.no,
                subjectId,
                subjectName: subject?.name,
                staffId: staffId || null,
                staffName: staffList.find((s) => s.id === staffId)?.name ?? null,
                roomId: roomId || null,
                roomName: (rooms.data ?? []).find((r) => r.id === roomId)?.name ?? null,
              })
            }
          >
            Set
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ClassTimetable() {
  const router = useRouter()
  const params = useSearchParams()
  const classes = useClassList()
  const classId = params.get('classId') ?? ''
  const cls = (classes.data ?? []).find((c) => c.id === classId)
  const section = params.get('section') ?? cls?.sections[0] ?? ''
  const timingParam = params.get('timing')
  const timing = timingParam === 'Summer' || timingParam === 'Winter' ? timingParam : undefined
  const grid = useClassGrid(classId, section, timing)
  const { saveGrid } = useTimetableMutations()
  // Local edits belong to the grid they were made on: a fresh grid (another section, or after saving) drops them.
  const [edits, setEdits] = useState<{ base: ClassGrid; cells: Map<string, SlotCell> | null; clash: Set<string> } | null>(null)
  const [editing, setEditing] = useState<{ day: number; period: PeriodNow } | null>(null)
  const mine = edits && edits.base === grid.data ? edits : null
  const cells = mine?.cells ?? null
  const clashCells = mine?.clash ?? new Set<string>()
  const setCells = (c: Map<string, SlotCell> | null) => grid.data && setEdits({ base: grid.data, cells: c, clash: new Set() })
  const setClashCells = (clash: Set<string>) => grid.data && setEdits({ base: grid.data, cells, clash })

  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params)
    p.set('tab', 'class')
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    router.replace(`?${p}`)
  }

  const data = grid.data
  const current = useMemo(() => cells ?? new Map((data?.slots ?? []).map((s) => [cellKey(s.day, s.period), s])), [cells, data])
  const dirty = cells !== null
  const perWeek = useMemo(() => {
    const m = new Map<string, number>()
    // Count only the periods of the timing shown (summer-only periods do not run in winter).
    const shown = new Set((data?.periods ?? []).map((p) => p.no))
    for (const c of current.values()) if (shown.has(c.period)) m.set(c.subjectId, (m.get(c.subjectId) ?? 0) + 1)
    return m
  }, [current, data])

  const setCell = (day: number, period: number, c: SlotCell | null) => {
    const next = new Map(current)
    if (c) next.set(cellKey(day, period), c)
    else next.delete(cellKey(day, period))
    setCells(next)
    setEditing(null)
  }

  const save = () =>
    saveGrid.mutate(
      { classId, section, timing: data?.timing, slots: [...current.values()].map(({ day, period, subjectId, staffId, roomId }) => ({ day, period, subjectId, staffId, roomId })) },
      {
        onSuccess: () => toast.success(`Timetable of ${cls ? classLabel(cls) : ''} ${section} saved`),
        onError: (e) => {
          toast.error(errorMessage(e))
          if (e instanceof ApiError) setClashCells(new Set((e.details as Array<{ day?: number; period?: number }>).filter((d) => d.day && d.period).map((d) => cellKey(d.day!, d.period!))))
        },
      },
    )

  const [suggesting, setSuggesting] = useState(false)
  const suggest = async () => {
    if (!data) return
    setSuggesting(true)
    try {
      const s = await fetchSuggestion(classId, section, data.timing)
      if (!s.allocated) {
        toast.info('Nothing to suggest yet: set periods a week for this section in Subject allocation first.')
        return
      }
      if (!s.cells.length && !s.short.length) {
        toast.info('Every allocated period is already in the week.')
        return
      }
      const next = new Map(current)
      for (const c of s.cells) next.set(cellKey(c.day, c.period), c)
      setCells(next)
      const short = s.short.map((x) => `${x.subjectName} ×${x.count} (${x.reason})`).join('; ')
      if (s.short.length) toast.warning(`Filled ${s.cells.length} periods. Not placed: ${short}.`, { duration: 12000 })
      else toast.success(`Filled ${s.cells.length} periods. Check the week, change any cell, then save.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSuggesting(false)
    }
  }

  const manage = !!data?.canManage
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ClassSelect classes={classes.data ?? []} value={classId} onChange={(id) => go({ classId: id, section: '' })} />
        {cls ? <NativeSelect aria-label="Section" className="w-24" options={cls.sections} value={section} onChange={(e) => go({ section: e.target.value })} /> : null}
        {data ? (
          <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs" role="group" aria-label="Timing shown">
            {(['Summer', 'Winter'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={data.timing === t}
                disabled={dirty && data.timing !== t}
                title={dirty && data.timing !== t ? 'Save or undo your changes first' : undefined}
                onClick={() => go({ timing: t === data.activeTiming ? '' : t })}
                className={cn('rounded-md px-2.5 py-1 transition-colors disabled:opacity-50', data.timing === t ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
              >
                {t}
                {t === data.activeTiming ? ' (now)' : ''}
              </button>
            ))}
          </div>
        ) : null}
        {data ? (
          <span className="text-xs text-muted-foreground">
            {data.periods.filter((p) => !p.isBreak).length} periods a day in {data.timing.toLowerCase()} · {[...current.values()].filter((c) => data.periods.some((p) => p.no === c.period)).length} cells set
          </span>
        ) : null}
        {manage && data ? (
          <div className="ml-auto flex gap-2">
            {dirty ? (
              <Button variant="outline" onClick={() => setCells(null)}>
                Undo changes
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void suggest()} disabled={suggesting} title="Fill the empty periods from the subject allocation (nothing is saved until you save)">
                <Sparkles /> Suggest week
              </Button>
            )}
            <Button onClick={save} disabled={!dirty || saveGrid.isPending}>
              <Save /> Save timetable
            </Button>
          </div>
        ) : null}
      </div>
      {!classId ? (
        <EmptyState icon={CalendarClock} title="Pick a class" description="Each section has its own week: days down the side, periods across." />
      ) : grid.isLoading || !data ? (
        <Skeleton className="h-64" />
      ) : grid.isError ? (
        <ErrorState description={errorMessage(grid.error)} onRetry={() => void grid.refetch()} />
      ) : (
        <>
          {!data.bellSaved ? <p className="rounded-lg bg-warning/10 p-2.5 text-sm">These are suggested periods. Set your school&apos;s periods and times in the Bell &amp; rooms tab first.</p> : null}
          <GlassPanel className="min-w-0 overflow-x-auto p-0">
            <Table framed={false} className="min-w-[60rem] table-fixed text-xs [&_td]:p-1">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-16">Day</TableHead>
                  {data.periods.map((p) => (
                    <TableHead key={p.no} className={cn(p.isBreak && 'w-14 px-1 text-[10px] leading-tight whitespace-normal')}>
                      <div>{p.name}</div>
                      <div className="font-normal tabular-nums">
                        {p.start}–{p.end}
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.days.map((d) => (
                  <TableRow key={d}>
                    <TableHead>{DAY_SHORT[d]}</TableHead>
                    {data.periods.map((p) => {
                      if (p.isBreak) return <TableCell key={p.no} className="bg-muted/40" aria-label={`${p.name}`} />
                      const c = current.get(cellKey(d, p.no))
                      const clash = clashCells.has(cellKey(d, p.no))
                      return (
                        <TableCell key={p.no}>
                          <button
                            type="button"
                            disabled={!manage}
                            aria-label={`${DAY_LONG[d]} ${p.name}: ${c ? `${c.subjectName}, ${c.staffName ?? 'no teacher'}` : 'empty'}`}
                            onClick={() => setEditing({ day: d, period: p })}
                            className={cn(
                              'flex h-14 w-full flex-col items-start justify-center rounded-md border px-1.5 text-left transition-colors',
                              c ? 'border-primary/30 bg-primary/10' : 'border-dashed text-muted-foreground',
                              manage && 'hover:border-primary',
                              clash && 'border-destructive bg-destructive/10',
                            )}
                          >
                            {c ? (
                              <>
                                <span className="w-full truncate font-medium text-foreground">{c.subjectName}</span>
                                <span className={cn('w-full truncate', !c.staffId && 'text-warning')}>{c.staffName ?? 'No teacher'}</span>
                                {c.roomName ? <span className="w-full truncate text-muted-foreground">{c.roomName}</span> : null}
                              </>
                            ) : manage ? (
                              <Plus className="mx-auto size-3.5" />
                            ) : null}
                          </button>
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </GlassPanel>
          <GlassPanel className="p-3">
            <p className="mb-2 text-sm font-medium">
              Periods per week <span className="font-normal text-muted-foreground">· placed / allocated (set in Subject allocation)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {data.subjects.map((s) => {
                const placed = perWeek.get(s.id) ?? 0
                const tone = s.needed == null ? '' : placed === s.needed ? 'border-success/40 bg-success/10' : placed < s.needed ? 'border-warning/50 bg-warning/10' : 'border-destructive/50 bg-destructive/10'
                return (
                  <span key={s.id} className={cn('rounded-lg border px-2 py-1 text-xs', tone)} title={s.needed == null ? 'No periods a week allocated' : placed < s.needed ? `${s.needed - placed} still to place` : placed > s.needed ? `${placed - s.needed} more than allocated` : 'All placed'}>
                    {s.name}{' '}
                    <span className="font-semibold tabular-nums">
                      {placed}
                      {s.needed != null ? ` / ${s.needed}` : ''}
                    </span>
                    <span className="text-muted-foreground"> · {s.teacherName ?? 'no teacher'}</span>
                  </span>
                )
              })}
            </div>
          </GlassPanel>
          {editing ? <CellDialog grid={data} cell={current.get(cellKey(editing.day, editing.period.no))} day={editing.day} period={editing.period} onSave={(c) => setCell(editing.day, editing.period.no, c)} onClose={() => setEditing(null)} /> : null}
        </>
      )}
    </div>
  )
}

// ---- a teacher's week and day ---------------------------------------------------------------------

function TeacherTimetable({ view }: { view: TeacherView }) {
  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="min-w-0 p-4">
        <div className="mb-3 flex flex-wrap items-baseline gap-2">
          <h3 className="font-semibold">
            {view.name} · {view.weekday} {formatDate(view.date)}
          </h3>
          <span className="text-xs text-muted-foreground">{view.perWeek} {view.perWeek === 1 ? "period" : "periods"} a week</span>
          {view.absent ? <StatusBadge tone="warning">Marked absent</StatusBadge> : null}
        </div>
        {!view.schoolDay ? (
          <p className="text-sm text-muted-foreground">Not a school day.</p>
        ) : (
          <ol className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
            {view.today.map((p) => (
              <li key={p.no} className={cn('rounded-lg border p-2 text-sm', p.isBreak && 'bg-muted/40', p.substitution && 'border-primary bg-primary/10', p.away && 'opacity-60')}>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{p.name}</span>
                  <span className="tabular-nums">
                    {p.start}–{p.end}
                  </span>
                </div>
                {p.isBreak ? null : p.substitution ? (
                  <div className="font-medium">
                    {p.substitution.classLabel} <span className="text-xs font-normal">substituting for {p.substitution.for}</span>
                  </div>
                ) : p.own ? (
                  <div className="font-medium">
                    {p.own.classLabel} · {p.own.subject}
                    {p.own.room ? <span className="text-xs font-normal text-muted-foreground"> · {p.own.room}</span> : null}
                    {p.away ? <div className="text-xs font-normal">Taken by {p.away.substitute ?? 'nobody (free period)'}</div> : null}
                  </div>
                ) : (
                  <div className="text-success">Free</div>
                )}
              </li>
            ))}
          </ol>
        )}
      </GlassPanel>
      {view.teaches?.length ? (
        <GlassPanel className="min-w-0 p-4">
          <h3 className="mb-2 font-semibold">Classes and subjects <span className="text-xs font-normal text-muted-foreground">(from Subject allocation)</span></h3>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Class</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead className="text-right">Periods a week</TableHead>
                <TableHead className="text-right">In the timetable</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {view.teaches.map((t) => (
                <TableRow key={`${t.classLabel}|${t.subject}`}>
                  <TableCell className="font-medium">{t.classLabel}</TableCell>
                  <TableCell>{t.subject}</TableCell>
                  <TableCell className="text-right tabular-nums">{t.periodsPerWeek ?? '—'}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', t.periodsPerWeek != null && t.placed < t.periodsPerWeek && 'text-warning')}>{t.placed}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </GlassPanel>
      ) : null}
      <GlassPanel className="min-w-0 overflow-x-auto p-0">
        <Table framed={false} className="min-w-[48rem] table-fixed text-xs [&_td]:p-1">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-16">Day</TableHead>
              {view.periods.map((p) => (
                <TableHead key={p.no} className={cn(p.isBreak && 'w-12 px-1 text-[10px] leading-tight whitespace-normal')}>
                  {p.name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.days.map((d) => (
              <TableRow key={d}>
                <TableHead>{DAY_SHORT[d]}</TableHead>
                {view.periods.map((p) => {
                  const c = view.week.find((w) => w.day === d && w.period === p.no)
                  return (
                    <TableCell key={p.no} className={cn('h-11', p.isBreak && 'bg-muted/40')}>
                      {c ? (
                        <>
                          <div className="truncate font-medium">{c.classLabel}</div>
                          <div className="truncate text-muted-foreground">{c.subject}</div>
                        </>
                      ) : null}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </GlassPanel>
    </div>
  )
}

function TeachersTab() {
  const overview = useOverview()
  const [staffId, setStaffId] = useState('')
  const [date, setDate] = useState(todayIso())
  const view = useTeacherView(staffId, date, !!staffId)
  const o = overview.data
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <GlassPanel className="min-w-0 overflow-x-auto p-0">
          <Table framed={false}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Section</TableHead>
                <TableHead>Periods set</TableHead>
                <TableHead>Without teacher</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(o?.sections ?? []).map((s) => (
                <TableRow key={`${s.classId}${s.section}`}>
                  <TableCell className="font-medium">
                    {s.classLabel} {s.section}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {s.filled} / {s.total}
                  </TableCell>
                  <TableCell>{s.noTeacher ? <StatusBadge tone="warning">{s.noTeacher}</StatusBadge> : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </GlassPanel>
        <GlassPanel className="min-w-0 p-0">
          <p className="border-b px-3 py-2 text-sm font-medium">Teacher load (periods a week)</p>
          {o?.teachers.length ? (
            <ul className="max-h-96 overflow-auto text-sm">
              {o.teachers.map((t) => (
                <li key={t.staffId}>
                  <button type="button" className={cn('flex w-full justify-between px-3 py-1.5 text-left hover:bg-muted/50', staffId === t.staffId && 'bg-primary/10')} onClick={() => setStaffId(t.staffId)}>
                    <span>{t.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {t.periods} · {t.perDay}/day
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-3 text-sm text-muted-foreground">No timetable saved yet.</p>
          )}
        </GlassPanel>
      </div>
      {staffId ? (
        <>
          <div className="flex items-center gap-2">
            <Label htmlFor="tv-date">Day</Label>
            <Input id="tv-date" type="date" className="w-44" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          {view.data ? <TeacherTimetable view={view.data} /> : view.error ? <ErrorState description={errorMessage(view.error)} onRetry={() => void view.refetch()} /> : <Skeleton className="h-40" />}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Click a teacher to see their week and day.</p>
      )}
    </div>
  )
}

function MyTimetable() {
  const [date, setDate] = useState(todayIso())
  const view = useTeacherView('', date)
  if (view.error) return <EmptyState icon={CalendarClock} title="No timetable of your own" description="Your login is not linked to a staff member who teaches." />
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Label htmlFor="my-date">Day</Label>
        <Input id="my-date" type="date" className="w-44" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      {view.data ? <TeacherTimetable view={view.data} /> : <Skeleton className="h-40" />}
    </div>
  )
}

// ---- substitutes ----------------------------------------------------------------------------------

function SubstitutePlanner({ date, absentStaffId, onDone }: { date: string; absentStaffId: string; onDone: () => void }) {
  const plan = useSubPlan(date, absentStaffId)
  const { saveSubs } = useTimetableMutations()
  const [chosen, setChosen] = useState<Record<number, string>>({})
  const p = plan.data
  // What is saved, else the best suggestion, unless picked here.
  const pick: Record<number, string> = Object.fromEntries((p?.periods ?? []).map((x) => [x.period, chosen[x.period] ?? (x.saved ? (x.substituteId ?? '') : (x.candidates[0]?.staffId ?? ''))]))
  const setPick = (f: (v: Record<number, string>) => Record<number, string>) => setChosen(f)
  if (plan.error) return <p className="text-sm text-destructive">{errorMessage(plan.error)}</p>
  if (!p) return <Skeleton className="h-32" />
  const save = (items: typeof p.periods) =>
    saveSubs.mutate(
      { date, absentStaffId, items: items.map((x) => ({ classId: x.classId, section: x.section, period: x.period, staffId: pick[x.period] || null, note: '' })) },
      { onSuccess: () => (toast.success(items.length ? `Substitutes saved for ${p.name}` : `${p.name} is no longer marked absent`), onDone()), onError: (e) => toast.error(errorMessage(e)) },
    )
  return (
    <GlassPanel className="min-w-0 p-4">
      <h3 className="font-semibold">
        {p.name} is away on {p.weekday} {formatDate(p.date)}
      </h3>
      {!p.periods.length ? (
        <p className="mt-2 text-sm text-muted-foreground">They have no periods in the timetable that day.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Period</TableHead>
              <TableHead>Class</TableHead>
              <TableHead>Substitute (free teachers, best first)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {p.periods.map((x) => {
              const options = x.candidates.map((c) => `${c.name}${c.knowsClass ? ' · teaches this class' : ''} · ${c.load} periods today`)
              const sel = x.candidates.find((c) => c.staffId === pick[x.period])
              return (
                <TableRow key={x.period}>
                  <TableCell>
                    {x.periodName}
                    <div className="text-xs text-muted-foreground tabular-nums">{x.time}</div>
                  </TableCell>
                  <TableCell>
                    {x.classLabel} · {x.subject}
                  </TableCell>
                  <TableCell>
                    <NativeSelect bare
                      aria-label={`Substitute for ${x.periodName}`}
                      className="w-80"
                      options={options}
                      placeholder="Leave it a free period"
                      value={sel ? options[x.candidates.indexOf(sel)] : ''}
                      onChange={(e) => setPick((v) => ({ ...v, [x.period]: x.candidates[options.indexOf(e.target.value)]?.staffId ?? '' }))}
                    />
                    {!x.candidates.length ? <p className="text-xs text-warning">No teacher is free in this period.</p> : null}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
      <div className="mt-3 flex justify-between gap-2">
        <Button variant="ghost" onClick={() => save([])} disabled={saveSubs.isPending}>
          Not absent after all
        </Button>
        <Button onClick={() => save(p.periods)} disabled={saveSubs.isPending || !p.periods.length}>
          <Save /> Save substitutes
        </Button>
      </div>
    </GlassPanel>
  )
}

function SubstitutesTab({ manage }: { manage: boolean }) {
  const [date, setDate] = useState(todayIso())
  const [absent, setAbsent] = useState('')
  const staff = useStaffOptions()
  const list = useSubstitutions(date)
  const away = useAway(date, manage)
  const staffList = staff.data ?? []
  const covered = new Set((list.data ?? []).map((t) => t.absentStaffId))
  const toCover = (away.data ?? []).filter((a) => a.periods > 0 && !covered.has(a.staffId))
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="sub-date">Date</Label>
          <Input id="sub-date" type="date" className="w-44" value={date} onChange={(e) => (setDate(e.target.value), setAbsent(''))} />
        </div>
        {manage ? (
          <div className="grid gap-1.5">
            <Label htmlFor="sub-absent">Mark a teacher absent</Label>
            <NativeSelect
              id="sub-absent"
              className="w-72"
              options={staffList.map((s) => `${s.name} (${s.empCode})`)}
              placeholder="Pick a teacher"
              value={(() => {
                const s = staffList.find((x) => x.id === absent)
                return s ? `${s.name} (${s.empCode})` : ''
              })()}
              onChange={(e) => setAbsent(staffList.find((s) => `${s.name} (${s.empCode})` === e.target.value)?.id ?? '')}
            />
          </div>
        ) : null}
      </div>
      {manage && toCover.length ? (
        <GlassPanel className="min-w-0 border-amber-500/40 p-3">
          <p className="mb-2 text-sm font-medium">From Staff Leave and Staff Attendance: periods to cover on {formatDate(date)}</p>
          <ul className="flex flex-wrap gap-2">
            {toCover.map((a) => (
              <li key={a.staffId}>
                <Button size="sm" variant={absent === a.staffId ? 'default' : 'outline'} onClick={() => setAbsent(a.staffId)}>
                  <UserRoundX /> {a.name} · {a.why} · {a.periods} {a.periods === 1 ? 'period' : 'periods'}
                </Button>
              </li>
            ))}
          </ul>
        </GlassPanel>
      ) : null}
      {absent ? <SubstitutePlanner key={`${date}|${absent}`} date={date} absentStaffId={absent} onDone={() => setAbsent('')} /> : null}
      <GlassPanel className="min-w-0 p-0">
        <p className="border-b px-3 py-2 text-sm font-medium">Away on {formatDate(date)}</p>
        {!list.data?.length ? (
          <p className="p-3 text-sm text-muted-foreground">Nobody is marked absent.</p>
        ) : (
          <ul className="divide-y">
            {list.data.map((t) => (
              <li key={t.absentStaffId} className="flex flex-wrap items-start gap-3 px-3 py-2 text-sm">
                <span className="w-48 font-medium">{t.name}</span>
                <span className="flex flex-1 flex-wrap gap-1.5">
                  {t.periods.map((p) => (
                    <StatusBadge key={p.period} tone={p.substitute ? 'success' : 'warning'}>
                      {p.periodName} · {p.classLabel} → {p.substitute ?? 'free'}
                    </StatusBadge>
                  ))}
                </span>
                {manage ? (
                  <Button size="sm" variant="ghost" onClick={() => setAbsent(t.absentStaffId)}>
                    Change
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  )
}

// ---- bell schedule and rooms -----------------------------------------------------------------------

function BellTab() {
  const bell = useBell()
  const rooms = useRooms()
  const { saveBell, saveRoom, removeRoom } = useTimetableMutations()
  const [periods, setPeriods] = useState<BellPeriod[] | null>(null)
  const [days, setDays] = useState<number[] | null>(null)
  const [room, setRoom] = useState<{ id?: string; name: string; capacity: number; note: string } | null>(null)
  const b = bell.data
  const list = periods ?? b?.periods ?? []
  const dayList = days ?? b?.days ?? []
  const manage = !!b?.canManage
  const set = (i: number, k: keyof BellPeriod, v: string | boolean) => setPeriods(list.map((p, j) => (j === i ? { ...p, [k]: v } : p)))
  const held = (p: BellPeriod, t: 'summer' | 'winter') => (t === 'summer' ? p.inSummer : p.inWinter) !== false
  const teachingIn = (t: 'summer' | 'winter') => list.filter((p) => !p.isBreak && held(p, t)).length
  const add = () => {
    const last = list.at(-1)
    setPeriods([...list, { name: `Period ${list.filter((p) => !p.isBreak).length + 1}`, isBreak: false, summerStart: last?.summerEnd ?? '08:00', summerEnd: last?.summerEnd ?? '08:40', winterStart: last?.winterEnd ?? '09:00', winterEnd: last?.winterEnd ?? '09:40' }])
  }
  if (bell.error && !b) return <ErrorState description={errorMessage(bell.error)} onRetry={() => void bell.refetch()} />
  if (!b) return <Skeleton className="h-64" />
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <GlassPanel className="min-w-0 p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">Periods and bell times</h3>
          {!b.saved ? <StatusBadge tone="warning">Suggested, not saved</StatusBadge> : null}
          <span className="text-xs text-muted-foreground">School is on {b.timing} timing (Session Setting)</span>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          Summer: <b className="text-foreground">{teachingIn('summer')} periods</b> a day · Winter: <b className="text-foreground">{teachingIn('winter')} periods</b> a day. Untick a season
          to drop a period in that season (e.g. only 6 periods in winter); its timetable cells come back when that season does.
        </p>
        <div className="mb-3 flex flex-wrap gap-3 text-sm">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <label key={d} className="flex items-center gap-1.5">
              <input type="checkbox" disabled={!manage} checked={dayList.includes(d)} onChange={(e) => setDays(e.target.checked ? [...dayList, d].sort() : dayList.filter((x) => x !== d))} />
              {DAY_SHORT[d]}
            </label>
          ))}
        </div>
        <Table className="min-w-[40rem]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="min-w-36">Name</TableHead>
              <TableHead>Break</TableHead>
              <TableHead>Summer</TableHead>
              <TableHead>Winter</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((p, i) => (
              <TableRow key={i}>
                <TableCell>
                  <GridInput aria-label={`Name of period ${i + 1}`} disabled={!manage} value={p.name} onChange={(e) => set(i, 'name', e.target.value)} />
                </TableCell>
                <TableCell>
                  <input type="checkbox" aria-label={`${p.name} is a break`} disabled={!manage} checked={p.isBreak} onChange={(e) => set(i, 'isBreak', e.target.checked)} />
                </TableCell>
                {(['summer', 'winter'] as const).map((t) => {
                  const on = held(p, t)
                  const Season = t === 'summer' ? 'Summer' : 'Winter'
                  return (
                    <TableCell key={t} className={cn(!on && 'bg-muted/40')}>
                      <span className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          aria-label={`${p.name} is held in ${t}`}
                          title={on ? `Held in ${t}: untick to drop it in ${t}` : `Not held in ${t}`}
                          disabled={!manage}
                          checked={on}
                          onChange={(e) => set(i, t === 'summer' ? 'inSummer' : 'inWinter', e.target.checked)}
                        />
                        {on ? (
                          <>
                            <GridInput type="time" aria-label={`${p.name} ${t} start`} disabled={!manage} className="w-28" value={p[`${t}Start`]} onChange={(e) => set(i, `${t}Start`, e.target.value)} />–
                            <GridInput type="time" aria-label={`${p.name} ${t} end`} disabled={!manage} className="w-28" value={p[`${t}End`]} onChange={(e) => set(i, `${t}End`, e.target.value)} />
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not held in {Season.toLowerCase()}</span>
                        )}
                      </span>
                    </TableCell>
                  )
                })}
                <TableCell>
                  {manage ? (
                    <Button size="sm" variant="ghost" aria-label={`Remove ${p.name}`} onClick={() => setPeriods(list.filter((_, j) => j !== i))}>
                      <Trash2 />
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {manage ? (
          <div className="mt-3 flex justify-between">
            <Button variant="outline" onClick={add}>
              <Plus /> Add period
            </Button>
            <Button
              disabled={saveBell.isPending || (b.saved && !periods && !days)}
              onClick={() =>
                saveBell.mutate(
                  { days: dayList, periods: list },
                  { onSuccess: () => (toast.success('Bell schedule saved'), setPeriods(null), setDays(null)), onError: (e) => toast.error(errorMessage(e)) },
                )
              }
            >
              <Save /> Save bell schedule
            </Button>
          </div>
        ) : null}
      </GlassPanel>
      <GlassPanel className="min-w-0 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-medium">Rooms and labs</p>
          {manage ? (
            <Button size="sm" variant="outline" onClick={() => setRoom({ name: '', capacity: 40, note: '' })}>
              <DoorOpen /> Add room
            </Button>
          ) : null}
        </div>
        {!rooms.data?.length ? (
          <p className="p-3 text-sm text-muted-foreground">No rooms yet. Add labs and halls to book them in the timetable and for exam invigilation; a class in its own room needs none.</p>
        ) : (
          <ul className="divide-y text-sm">
            {rooms.data.map((r) => (
              <li key={r.id} className="flex items-center gap-2 px-3 py-1.5">
                <span className="flex-1">
                  <span className="font-medium">{r.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {' '}
                    · {r.capacity} seats{r.periodsUsed ? ` · ${r.periodsUsed} periods a week` : ''}
                  </span>
                </span>
                {manage ? (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setRoom({ id: r.id, name: r.name, capacity: r.capacity, note: r.note ?? '' })}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Delete ${r.name}`} onClick={() => removeRoom.mutate(r.id, { onSuccess: () => toast.success(`${r.name} deleted`), onError: (e) => toast.error(errorMessage(e)) })}>
                      <Trash2 />
                    </Button>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
      {room ? (
        <Dialog open onOpenChange={(o) => !o && setRoom(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>{room.id ? 'Edit room' : 'Add room'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="room-name">Name</Label>
                <Input id="room-name" value={room.name} onChange={(e) => setRoom({ ...room, name: e.target.value })} placeholder="Science Lab" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="room-cap">Seats</Label>
                <Input id="room-cap" type="number" min={0} value={room.capacity} onChange={(e) => setRoom({ ...room, capacity: Number(e.target.value) })} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="room-note">Note</Label>
                <Input id="room-note" value={room.note} onChange={(e) => setRoom({ ...room, note: e.target.value })} placeholder="First floor" />
              </div>
            </div>
            <DialogFooter>
              <Button
                disabled={!room.name.trim() || saveRoom.isPending}
                onClick={() => saveRoom.mutate(room, { onSuccess: () => (toast.success(`${room.name} saved`), setRoom(null)), onError: (e) => toast.error(errorMessage(e)) })}
              >
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}

// ---- page -----------------------------------------------------------------------------------------

export function TimetablePage() {
  const router = useRouter()
  const params = useSearchParams()
  const { hasPermission } = useAuth()
  const manage = hasPermission('academics.manage')
  const tab = params.get('tab') ?? (manage ? 'class' : 'mine')
  const setTab = (t: string) => {
    const p = new URLSearchParams(params)
    p.set('tab', t)
    router.replace(`?${p}`)
  }
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Time Table" description="Periods and bell times, each section's week, every teacher's day, and substitutes when someone is away. A teacher or room cannot be in two places in the same period." />
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList>
          <TabsTrigger value="mine">My timetable</TabsTrigger>
          {manage ? <TabsTrigger value="allocation">Subject allocation</TabsTrigger> : null}
          <TabsTrigger value="class">Class timetable</TabsTrigger>
          {manage ? <TabsTrigger value="teachers">Teachers</TabsTrigger> : null}
          <TabsTrigger value="subs">
            <UserRoundX /> Substitutes
          </TabsTrigger>
          <TabsTrigger value="bell">Bell &amp; rooms</TabsTrigger>
        </TabsList>
        <TabsContent value="mine" className="pt-4">
          <MyTimetable />
        </TabsContent>
        {manage ? (
          <TabsContent value="allocation" className="pt-4">
            <AllocationTab />
          </TabsContent>
        ) : null}
        <TabsContent value="class" className="pt-4">
          <ClassTimetable />
        </TabsContent>
        {manage ? (
          <TabsContent value="teachers" className="pt-4">
            <TeachersTab />
          </TabsContent>
        ) : null}
        <TabsContent value="subs" className="pt-4">
          <SubstitutesTab manage={manage} />
        </TabsContent>
        <TabsContent value="bell" className="pt-4">
          <BellTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

