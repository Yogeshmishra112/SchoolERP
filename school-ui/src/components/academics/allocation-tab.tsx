'use client'

import { useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Plus, Save, Search, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { GridInput } from '@/components/shared/table-parts'
import { ClassSelect, useClassList } from '@/components/exams/exams-page'
import { useAcademicsMutations, useAllocation, useStaffOptions, type AllocationKey, type AllocationRow } from '@/lib/api/academics'
import { errorMessage } from '@/lib/api/client'
import { useBell } from '@/lib/api/timetable'
import { cn } from '@/lib/utils'
import { ErrorState } from '@/components/shared/error-state'

const keyOf = (r: AllocationKey) => `${r.classId}|${r.section}|${r.subjectId}`
const sectionOf = (r: { classLabel: string; section: string }) => `${r.classLabel} ${r.section}`
/** Teachers first (by name): a principal or coordinator may also take a subject. */
const isTeacher = (d: string) => /teacher|principal|coordinator|lecturer|pgt|tgt|prt/i.test(d)
const toPeriods = (v: string) => (v.trim() === '' ? null : Math.max(1, Math.min(30, Math.round(Number(v)) || 1)))

/**
 * Subject allocation: who teaches which subject in which section, and how many periods a week.
 * The class timetable takes the teacher and the periods to place from here; the teacher sees it on
 * their dashboard and My timetable.
 */
export function AllocationTab() {
  const router = useRouter()
  const params = useSearchParams()
  const view = params.get('view') === 'class' ? 'class' : 'teacher'
  const alloc = useAllocation()
  const bell = useBell()
  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params)
    p.set('tab', 'allocation')
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    router.replace(`?${p}`)
  }
  const rows = alloc.data?.rows ?? []
  const withTeacher = rows.filter((r) => r.staffId).length
  const weekly = bell.data ? (bell.data.teachingPeriods?.[bell.data.timing] ?? bell.data.now.filter((p) => !p.isBreak).length) * bell.data.days.length : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg bg-muted p-0.5 text-sm" role="group" aria-label="View">
          {(
            [
              ['teacher', 'By teacher'],
              ['class', 'By class'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => go({ view: v === 'teacher' ? '' : v })}
              className={cn('rounded-md px-3 py-1 transition-colors', view === v ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
            >
              {label}
            </button>
          ))}
        </div>
        {alloc.data ? (
          <span className="text-xs text-muted-foreground">
            {withTeacher} of {rows.length} class subjects have a teacher
            {weekly ? ` · a section has ${weekly} periods a week (${bell.data!.timing.toLowerCase()})` : ''}
          </span>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        Decide once who teaches what. The class timetable then fills in the teacher when you pick a subject, shows how many periods are still to place, and can suggest the whole week.
      </p>
      {alloc.isLoading || !alloc.data ? (
        <Skeleton className="h-72" />
      ) : alloc.isError ? (
        <ErrorState description={errorMessage(alloc.error)} onRetry={() => void alloc.refetch()} />
      ) : view === 'teacher' ? (
        <ByTeacher rows={rows} manage={alloc.data.canManage} staffId={params.get('staff') ?? ''} onPick={(id) => go({ staff: id })} />
      ) : (
        <ByClass rows={rows} manage={alloc.data.canManage} weekly={weekly} />
      )}
    </div>
  )
}

// ---- by teacher ---------------------------------------------------------------------------------

function ByTeacher({ rows, manage, staffId, onPick }: { rows: AllocationRow[]; manage: boolean; staffId: string; onPick: (id: string) => void }) {
  const staff = useStaffOptions()
  const [q, setQ] = useState('')
  const load = useMemo(() => {
    const m = new Map<string, { sections: Set<string>; periods: number; subjects: Set<string> }>()
    for (const r of rows) {
      if (!r.staffId) continue
      const x = m.get(r.staffId) ?? { sections: new Set(), periods: 0, subjects: new Set() }
      x.sections.add(sectionOf(r))
      x.subjects.add(r.subjectName)
      x.periods += r.periodsPerWeek ?? 0
      m.set(r.staffId, x)
    }
    return m
  }, [rows])
  const list = [...(staff.data ?? [])]
    .filter((s) => !q || `${s.name} ${s.empCode} ${s.designation}`.toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => Number(isTeacher(y.designation)) - Number(isTeacher(x.designation)) || x.name.localeCompare(y.name))
  const picked = (staff.data ?? []).find((s) => s.id === staffId)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <GlassPanel className="min-w-0 p-0">
        <div className="relative p-3">
          <Search className="absolute top-1/2 left-5.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search teachers" placeholder="Search teacher" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {staff.isLoading ? (
          <Skeleton className="m-3 h-48" />
        ) : staff.isError ? (
          <ErrorState description={errorMessage(staff.error)} onRetry={() => void staff.refetch()} />
        ) : (
          <div className="max-h-[36rem] overflow-y-auto">
            <Table framed={false}>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow className="hover:bg-transparent">
                  <TableHead>Teacher</TableHead>
                  <TableHead>Teaches</TableHead>
                  <TableHead className="text-right">Periods a week</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((s) => {
                  const l = load.get(s.id)
                  return (
                    <TableRow key={s.id} data-state={s.id === staffId ? 'selected' : undefined} className="cursor-pointer" onClick={() => onPick(s.id)}>
                      <TableCell>
                        <button type="button" className="text-left font-medium hover:underline" onClick={() => onPick(s.id)}>
                          {s.name}
                        </button>
                        <div className="text-xs text-muted-foreground">{s.designation || s.empCode}</div>
                      </TableCell>
                      <TableCell className="min-w-40 text-xs whitespace-normal">{l ? `${[...l.subjects].join(', ')} · ${l.sections.size} ${l.sections.size === 1 ? 'section' : 'sections'}` : <span className="text-muted-foreground">Nothing yet</span>}</TableCell>
                      <TableCell className="text-right tabular-nums">{l?.periods || '—'}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </GlassPanel>
      {picked ? (
        <TeacherAllocation key={picked.id} teacher={picked} rows={rows} manage={manage} />
      ) : (
        <GlassPanel className="p-4">
          <EmptyState icon={Users} title="Pick a teacher" description="See what they teach, change periods a week, or assign them classes: pick a subject, tick the sections (e.g. 5th A, 6th A, 7th B) and set periods a week." />
        </GlassPanel>
      )}
    </div>
  )
}

function TeacherAllocation({ teacher, rows, manage }: { teacher: { id: string; name: string; designation: string }; rows: AllocationRow[]; manage: boolean }) {
  const { saveAllocation } = useAcademicsMutations()
  const mine = rows.filter((r) => r.staffId === teacher.id)
  const [periods, setPeriods] = useState<Record<string, string>>({})
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [assigning, setAssigning] = useState(false)
  const value = (r: AllocationRow) => (keyOf(r) in periods ? periods[keyOf(r)]! : (r.periodsPerWeek?.toString() ?? ''))
  const changed = mine.filter((r) => !removed.has(keyOf(r)) && toPeriods(value(r)) !== r.periodsPerWeek)
  const dirty = changed.length > 0 || removed.size > 0
  const total = mine.filter((r) => !removed.has(keyOf(r))).reduce((n, r) => n + (toPeriods(value(r)) ?? 0), 0)

  async function save() {
    try {
      await saveAllocation.mutateAsync({
        staffId: teacher.id,
        assign: changed.map((r) => ({ classId: r.classId, section: r.section, subjectId: r.subjectId, periodsPerWeek: toPeriods(value(r)) })),
        unassign: mine.filter((r) => removed.has(keyOf(r))).map(({ classId, section, subjectId }) => ({ classId, section, subjectId })),
      })
      setPeriods({})
      setRemoved(new Set())
      toast.success(`Saved ${teacher.name}'s classes`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="min-w-0 p-4 lg:sticky lg:top-20">
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <div>
          <h3 className="font-semibold">{teacher.name}</h3>
          <p className="text-xs text-muted-foreground">
            {teacher.designation ? `${teacher.designation} · ` : ''}
            {mine.length} {mine.length === 1 ? 'class subject' : 'class subjects'} · {total} periods a week
          </p>
        </div>
        {manage ? (
          <div className="ml-auto flex gap-2">
            {dirty ? (
              <Button variant="outline" onClick={() => (setPeriods({}), setRemoved(new Set()))}>
                Undo
              </Button>
            ) : null}
            {dirty ? (
              <Button onClick={() => void save()} disabled={saveAllocation.isPending}>
                <Save /> Save
              </Button>
            ) : (
              <Button onClick={() => setAssigning(true)}>
                <Plus /> Assign classes
              </Button>
            )}
          </div>
        ) : null}
      </div>
      {!mine.length ? (
        <EmptyState title="No classes yet" description={manage ? 'Use Assign classes to give this teacher a subject in one or more sections.' : 'This teacher has no subject allocated.'} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Class</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead className="w-32">Periods a week</TableHead>
              {manage ? <TableHead className="w-12" aria-label="Remove" /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {mine.map((r) => {
              const gone = removed.has(keyOf(r))
              return (
                <TableRow key={keyOf(r)} className={cn(gone && 'opacity-50 line-through')}>
                  <TableCell className="font-medium">{sectionOf(r)}</TableCell>
                  <TableCell>{r.subjectName}</TableCell>
                  <TableCell>
                    {manage ? (
                      <GridInput type="number" min={1} max={30} inputMode="numeric" placeholder="Not set" aria-label={`Periods a week of ${r.subjectName} in ${sectionOf(r)}`} disabled={gone} value={value(r)} onChange={(e) => setPeriods((p) => ({ ...p, [keyOf(r)]: e.target.value }))} />
                    ) : (
                      (r.periodsPerWeek ?? '—')
                    )}
                  </TableCell>
                  {manage ? (
                    <TableCell>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={gone ? `Keep ${r.subjectName} in ${sectionOf(r)}` : `Remove ${r.subjectName} in ${sectionOf(r)}`}
                        onClick={() =>
                          setRemoved((s) => {
                            const n = new Set(s)
                            if (n.has(keyOf(r))) n.delete(keyOf(r))
                            else n.add(keyOf(r))
                            return n
                          })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
      {assigning ? <AssignDialog teacher={teacher} rows={rows} onClose={() => setAssigning(false)} /> : null}
    </GlassPanel>
  )
}

/** Pick a subject, tick sections, set periods a week. */
function AssignDialog({ teacher, rows, onClose }: { teacher: { id: string; name: string }; rows: AllocationRow[]; onClose: () => void }) {
  const { saveAllocation } = useAcademicsMutations()
  const subjects = [...new Map(rows.map((r) => [r.subjectId, r.subjectName])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const [subjectId, setSubjectId] = useState('')
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [periods, setPeriods] = useState('')
  const options = rows.filter((r) => r.subjectId === subjectId)
  const replacing = options.filter((r) => ticked.has(keyOf(r)) && r.staffId && r.staffId !== teacher.id)

  async function save() {
    try {
      await saveAllocation.mutateAsync({
        staffId: teacher.id,
        assign: options.filter((r) => ticked.has(keyOf(r))).map((r) => ({ classId: r.classId, section: r.section, subjectId: r.subjectId, periodsPerWeek: toPeriods(periods) })),
        unassign: [],
      })
      toast.success(`${teacher.name} now teaches ${subjects.find(([id]) => id === subjectId)?.[1]} in ${ticked.size} ${ticked.size === 1 ? 'section' : 'sections'}`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Assign classes to {teacher.name}</DialogTitle>
          <DialogDescription>Pick the subject, tick every section they take it in, and how many periods a week each section has it.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
            <div className="grid gap-1.5">
              <Label htmlFor="assign-subject">Subject</Label>
              <NativeSelect id="assign-subject" options={subjects.map(([value, label]) => ({ value, label }))} placeholder="Pick a subject" value={subjectId} onChange={(e) => (setSubjectId(e.target.value), setTicked(new Set()))} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="assign-periods">Periods a week</Label>
              <Input id="assign-periods" type="number" min={1} max={30} inputMode="numeric" placeholder="e.g. 6" value={periods} onChange={(e) => setPeriods(e.target.value)} />
            </div>
          </div>
          {subjectId ? (
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between">
                <Label>Sections</Label>
                <button
                  type="button"
                  className="text-xs text-primary hover:underline"
                  onClick={() => setTicked(new Set(options.filter((r) => !r.staffId).map(keyOf)))}
                >
                  Tick all without a teacher
                </button>
              </div>
              <div className="grid max-h-72 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                {options.map((r) => {
                  const own = r.staffId === teacher.id
                  const on = own || ticked.has(keyOf(r))
                  return (
                    <label key={keyOf(r)} className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm', on && 'border-primary/50 bg-primary/5', own && 'cursor-default opacity-70')}>
                      <Checkbox
                        checked={on}
                        disabled={own}
                        onCheckedChange={(c) =>
                          setTicked((s) => {
                            const n = new Set(s)
                            if (c) n.add(keyOf(r))
                            else n.delete(keyOf(r))
                            return n
                          })
                        }
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">{sectionOf(r)}</span>
                        <span className={cn('block truncate text-xs', r.staffId && !own ? 'text-warning' : 'text-muted-foreground')}>{own ? 'Already theirs' : r.staffId ? `Now: ${r.staffName}` : 'No teacher'}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
          ) : null}
          {replacing.length ? (
            <p className="rounded-lg bg-warning/10 p-2.5 text-sm">
              {teacher.name} will take over from {[...new Set(replacing.map((r) => r.staffName))].join(', ')} in {replacing.map(sectionOf).join(', ')}.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!ticked.size || saveAllocation.isPending} onClick={() => void save()}>
            <Save /> Assign {ticked.size ? `${ticked.size} ${ticked.size === 1 ? 'section' : 'sections'}` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---- by class -----------------------------------------------------------------------------------

function ByClass({ rows, manage, weekly }: { rows: AllocationRow[]; manage: boolean; weekly: number | null }) {
  const classes = useClassList()
  const staff = useStaffOptions()
  const { saveTeachers } = useAcademicsMutations()
  const [classId, setClassId] = useState('')
  const cls = (classes.data ?? []).find((c) => c.id === classId)
  const [section, setSection] = useState('')
  const [draft, setDraft] = useState<Record<string, { staffId: string | null; periods: string }>>({})
  const list = rows.filter((r) => r.classId === classId && r.section === section)
  const current = (r: AllocationRow) => draft[r.subjectId] ?? { staffId: r.staffId, periods: r.periodsPerWeek?.toString() ?? '' }
  const changed = list.filter((r) => {
    const c = current(r)
    return c.staffId !== r.staffId || (!!c.staffId && toPeriods(c.periods) !== r.periodsPerWeek)
  })
  const planned = list.reduce((n, r) => n + (current(r).staffId ? (toPeriods(current(r).periods) ?? 0) : 0), 0)
  const teachersFirst = [...(staff.data ?? [])].sort((x, y) => Number(isTeacher(y.designation)) - Number(isTeacher(x.designation)) || x.name.localeCompare(y.name))
  const set = (r: AllocationRow, v: Partial<{ staffId: string | null; periods: string }>) => setDraft((d) => ({ ...d, [r.subjectId]: { ...current(r), ...v } }))

  async function save() {
    try {
      await saveTeachers.mutateAsync({
        classId,
        section,
        items: changed.map((r) => {
          const c = current(r)
          return { subjectId: r.subjectId, staffId: c.staffId, periodsPerWeek: c.staffId ? toPeriods(c.periods) : null }
        }),
      })
      setDraft({})
      toast.success(`Saved ${cls ? sectionOf({ classLabel: `${cls.name}-${cls.stream}`, section }) : ''}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="min-w-0 p-4">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <ClassSelect classes={classes.data ?? []} value={classId} onChange={(id) => (setClassId(id), setSection((classes.data ?? []).find((c) => c.id === id)?.sections[0] ?? ''), setDraft({}))} />
        {cls ? <NativeSelect aria-label="Section" className="w-24" options={cls.sections} value={section} onChange={(e) => (setSection(e.target.value), setDraft({}))} /> : null}
        {section && list.length ? (
          <span className={cn('text-sm', weekly && planned > weekly ? 'text-destructive' : 'text-muted-foreground')}>
            {planned}
            {weekly ? ` of ${weekly}` : ''} periods a week planned{weekly && planned > weekly ? ' (more than the week has)' : ''}
          </span>
        ) : null}
        {manage && changed.length ? (
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={() => setDraft({})}>
              Undo
            </Button>
            <Button onClick={() => void save()} disabled={saveTeachers.isPending}>
              <Save /> Save ({changed.length})
            </Button>
          </div>
        ) : null}
      </div>
      {!section ? (
        <EmptyState icon={Users} title="Pick a class" description="See each subject of a section with its teacher and periods a week." />
      ) : !list.length ? (
        <EmptyState title="This class has no subjects" description="Add subjects for it under Academics › Syllabus › Subjects." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Subject</TableHead>
              <TableHead>Teacher</TableHead>
              <TableHead className="w-36">Periods a week</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((r) => {
              const c = current(r)
              return (
                <TableRow key={r.subjectId}>
                  <TableCell className="font-medium">{r.subjectName}</TableCell>
                  <TableCell>
                    {manage ? (
                      <NativeSelect
                        bare
                        className="w-72"
                        aria-label={`Teacher for ${r.subjectName}`}
                        options={teachersFirst.map((s) => ({ value: s.id, label: `${s.name}${s.designation ? ` (${s.designation})` : ''}` }))}
                        placeholder="Not assigned"
                        value={c.staffId ?? ''}
                        onChange={(e) => set(r, { staffId: e.target.value || null })}
                      />
                    ) : (
                      (r.staffName ?? <span className="text-muted-foreground">Not assigned</span>)
                    )}
                  </TableCell>
                  <TableCell>
                    {manage ? (
                      <GridInput
                        type="number"
                        min={1}
                        max={30}
                        inputMode="numeric"
                        placeholder={c.staffId ? 'Not set' : 'Pick a teacher'}
                        disabled={!c.staffId}
                        aria-label={`Periods a week of ${r.subjectName}`}
                        value={c.staffId ? c.periods : ''}
                        onChange={(e) => set(r, { periods: e.target.value })}
                      />
                    ) : (
                      (r.periodsPerWeek ?? '—')
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </GlassPanel>
  )
}
