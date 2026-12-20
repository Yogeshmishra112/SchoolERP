'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarRange, DoorOpen, Download, Eye, Pencil, Plus, Printer, Shuffle, Wand2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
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
import { errorMessage } from '@/lib/api/client'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/api/exams'
import { DAY_SHORT, useDateSheet, useDuties, useExamPlanMutations, useRooms, type DateSheet, type Duties, type GenerateReport } from '@/lib/api/timetable'
import { useStaffOptions } from '@/lib/api/academics'
import { useMyDay } from '@/lib/api/hr'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ErrorState } from '@/components/shared/error-state'

const weekdayOf = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`).getDay()
  return DAY_SHORT[d === 0 ? 7 : d]
}
const time = (a: string | null, b: string | null) => (a ? `${a}${b ? `–${b}` : ''}` : '')

// ---- generator ------------------------------------------------------------------------------------

function GenerateDialog({ sheet, onClose }: { sheet: DateSheet; onClose: () => void }) {
  const { generate } = useExamPlanMutations()
  const open = sheet.classes.filter((c) => c.status === 'Draft' || c.status === 'Open')
  const [ids, setIds] = useState<Set<string>>(new Set(open.map((c) => c.examId)))
  const [from, setFrom] = useState(sheet.dates[0] ?? '')
  const [to, setTo] = useState('')
  const [gap, setGap] = useState(0)
  const [sundays, setSundays] = useState(true)
  const [saturdays, setSaturdays] = useState(false)
  const [holidays, setHolidays] = useState('')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('12:00')
  const [report, setReport] = useState<GenerateReport | null>(null)
  const run = (dryRun: boolean) =>
    generate.mutate(
      {
        examIds: [...ids],
        from,
        to: to || null,
        gapDays: gap,
        offDays: [...(saturdays ? [6] : []), ...(sundays ? [7] : [])],
        holidays: holidays.split(/[\s,]+/).filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h)),
        startTime: start,
        endTime: end,
        dryRun,
      },
      {
        onSuccess: (r) => {
          setReport(r)
          if (!r.preview) {
            toast.success(`Date sheet set: ${formatDate(r.from)} to ${formatDate(r.to)}`)
            onClose()
          }
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  const changed = () => setReport(null)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Make the date sheet: {sheet.name}</DialogTitle>
          <DialogDescription>Each class writes its papers in the order set on the exam, one paper a day. All classes run side by side, so paper 1 of every class is on the first day.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div>
            <p className="mb-1.5 text-sm font-medium">Classes</p>
            <div className="flex flex-wrap gap-2">
              {sheet.classes.map((c) => {
                const editable = c.status === 'Draft' || c.status === 'Open'
                return (
                  <label key={c.examId} className={cn('flex items-center gap-1.5 rounded-lg border px-2 py-1 text-sm', !editable && 'opacity-50')}>
                    <Checkbox
                      disabled={!editable}
                      checked={ids.has(c.examId)}
                      onCheckedChange={(v) => {
                        const next = new Set(ids)
                        if (v) next.add(c.examId)
                        else next.delete(c.examId)
                        setIds(next)
                        changed()
                      }}
                    />
                    {c.classLabel} <span className="text-xs text-muted-foreground">({c.papers.length})</span>
                    {!editable ? <span className="text-xs">{STATUS_LABEL[c.status as keyof typeof STATUS_LABEL] ?? c.status}</span> : null}
                  </label>
                )
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="grid gap-1.5">
              <Label htmlFor="g-from">First paper on</Label>
              <Input id="g-from" type="date" value={from} onChange={(e) => (setFrom(e.target.value), changed())} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="g-to">Must end by (optional)</Label>
              <Input id="g-to" type="date" value={to} onChange={(e) => (setTo(e.target.value), changed())} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="g-start">Starts</Label>
              <Input id="g-start" type="time" value={start} onChange={(e) => (setStart(e.target.value), changed())} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="g-end">Ends</Label>
              <Input id="g-end" type="time" value={end} onChange={(e) => (setEnd(e.target.value), changed())} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <div className="grid gap-1.5">
              <Label htmlFor="g-gap">Gap days between papers</Label>
              <NativeSelect id="g-gap" options={['0', '1', '2', '3']} value={String(gap)} onChange={(e) => (setGap(Number(e.target.value)), changed())} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="g-hol">Holidays (dates, comma separated)</Label>
              <Input id="g-hol" placeholder="2027-03-08, 2027-03-14" value={holidays} onChange={(e) => (setHolidays(e.target.value), changed())} />
            </div>
          </div>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <Checkbox checked={sundays} onCheckedChange={(v) => (setSundays(!!v), changed())} /> No paper on Sundays
            </label>
            <label className="flex items-center gap-2">
              <Checkbox checked={saturdays} onCheckedChange={(v) => (setSaturdays(!!v), changed())} /> No paper on Saturdays
            </label>
          </div>
          {report ? (
            <div className="rounded-lg bg-primary/10 p-2.5 text-sm">
              Preview: {report.days} exam days, {formatDate(report.from)} to {formatDate(report.to)}.
              <div className="mt-1 flex flex-wrap gap-1">
                {report.dates.map((d, i) => (
                  <span key={d} className="rounded border bg-background px-1.5 text-xs tabular-nums">
                    {i + 1}. {weekdayOf(d)} {formatDate(d)}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {report ? (
            <Button onClick={() => run(false)} disabled={generate.isPending}>
              Set these dates
            </Button>
          ) : (
            <Button onClick={() => run(true)} disabled={generate.isPending || !ids.size || !from}>
              <Eye /> Preview
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SheetTable({ sheet }: { sheet: DateSheet }) {
  const undated = sheet.classes.filter((c) => c.papers.some((p) => !p.examDate))
  return (
    <>
      <GlassPanel className="overflow-x-auto p-0 print:border-0 print:shadow-none">
        <Table framed={false} className="min-w-[40rem]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Date</TableHead>
              {sheet.classes.map((c) => (
                <TableHead key={c.examId}>
                  {c.classLabel}
                  <div className="font-normal print:hidden">
                    <StatusBadge tone={STATUS_TONE[c.status as keyof typeof STATUS_TONE] ?? 'neutral'}>{STATUS_LABEL[c.status as keyof typeof STATUS_LABEL] ?? c.status}</StatusBadge>
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sheet.dates.map((d) => (
              <TableRow key={d}>
                <TableCell className="whitespace-nowrap">
                  <span className="font-medium">{formatDate(d)}</span> <span className="text-xs text-muted-foreground">{weekdayOf(d)}</span>
                </TableCell>
                {sheet.classes.map((c) => {
                  const p = c.papers.find((x) => x.examDate === d)
                  return (
                    <TableCell key={c.examId}>
                      {p ? (
                        <>
                          <div className="font-medium">{p.subjectName}</div>
                          <div className="text-xs text-muted-foreground tabular-nums">{time(p.startTime, p.endTime)}</div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </GlassPanel>
      {undated.length ? (
        <p className="text-sm text-warning print:hidden">
          Without a date yet: {undated.map((c) => `${c.classLabel} (${c.papers.filter((p) => !p.examDate).map((p) => p.subjectName).join(', ')})`).join('; ')}.
        </p>
      ) : null}
    </>
  )
}

// ---- invigilation ---------------------------------------------------------------------------------

type Sitting = Duties['sittings'][number]

/** Who invigilates where in one sitting, set by hand: one row per room and teacher. */
function EditSittingDialog({ sitting, onClose }: { sitting: Sitting; onClose: () => void }) {
  const rooms = useRooms()
  const staff = useStaffOptions()
  const { saveDuties } = useExamPlanMutations()
  const [rows, setRows] = useState(() => (sitting.duties.length ? sitting.duties.map((d) => ({ roomId: d.roomId, staffId: d.staffId })) : [{ roomId: '', staffId: '' }]))
  const set = (i: number, patch: Partial<{ roomId: string; staffId: string }>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const filled = rows.filter((r) => r.roomId && r.staffId)
  const twice = new Set(filled.map((r) => r.staffId)).size !== filled.length
  const half = rows.some((r) => !!r.roomId !== !!r.staffId)
  const save = () =>
    saveDuties.mutate(
      { date: sitting.date, startTime: sitting.startTime, items: filled },
      {
        onSuccess: () => {
          toast.success(filled.length ? `${filled.length} invigilator${filled.length === 1 ? '' : 's'} saved` : 'Duties cleared')
          onClose()
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  const roomOptions = (rooms.data ?? []).map((r) => ({ value: r.id, label: r.name }))
  // Teachers first, then everyone else, each alphabetically: any staff member can invigilate.
  const staffOptions = [...(staff.data ?? [])]
    .sort((a, b) => Number(b.primaryRole === 'Teacher') - Number(a.primaryRole === 'Teacher') || a.name.localeCompare(b.name))
    .map((s) => ({ value: s.id, label: s.designation ? `${s.name} · ${s.designation}` : s.name }))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Invigilators · {weekdayOf(sitting.date)} {formatDate(sitting.date)}
          </DialogTitle>
          <DialogDescription>
            {time(sitting.startTime, sitting.endTime)} · {sitting.papers.join(' · ')}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <NativeSelect aria-label="Room" className="w-40 shrink-0" placeholder="Room…" options={roomOptions} value={r.roomId} onChange={(e) => set(i, { roomId: e.target.value })} />
              <NativeSelect aria-label="Teacher" className="min-w-0 flex-1" placeholder="Teacher…" options={staffOptions} value={r.staffId} onChange={(e) => set(i, { staffId: e.target.value })} />
              <Button size="icon-sm" variant="ghost" aria-label="Remove row" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
                <X />
              </Button>
            </div>
          ))}
          <Button size="sm" variant="outline" className="self-start" onClick={() => setRows((x) => [...x, { roomId: '', staffId: '' }])}>
            <Plus /> Add invigilator
          </Button>
          {twice ? <p className="text-sm text-destructive">A teacher can be in only one room at a time.</p> : null}
          {half ? <p className="text-xs text-muted-foreground">Rows without both a room and a teacher are not saved.</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={twice || saveDuties.isPending} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DutiesTab({ name, manage }: { name: string; manage: boolean }) {
  const duties = useDuties(name)
  const rooms = useRooms()
  const me = useMyDay()
  const { autoDuties, roomsFromClasses } = useExamPlanMutations()
  const [editing, setEditing] = useState<Sitting | null>(null)
  const addClassrooms = () =>
    roomsFromClasses.mutate(undefined, {
      onSuccess: (r) => toast.success(r.created ? `${r.created} exam rooms added, one per class section` : 'Every class section already has a room'),
      onError: (e) => toast.error(errorMessage(e)),
    })
  const [roomIds, setRoomIds] = useState<Set<string> | null>(null)
  const [perRoom, setPerRoom] = useState(1)
  const chosen = roomIds ?? new Set((rooms.data ?? []).map((r) => r.id))
  const d = duties.data
  const run = (dryRun: boolean) =>
    autoDuties.mutate(
      { name, roomIds: [...chosen], perRoom, dryRun },
      {
        onSuccess: (r) => {
          const short = r.sittings.filter((s) => s.short.length)
          if (r.preview) toast.info(`Preview: ${r.sittings.reduce((a, s) => a + s.assigned, 0)} duties over ${r.sittings.length} sittings${short.length ? `; ${short.length} sittings short of teachers` : ''}. Press Assign to save.`)
          else toast.success(`${r.sittings.reduce((a, s) => a + s.assigned, 0)} duties assigned`)
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    )
  if (!d) return <Skeleton className="h-40" />
  const myStaffId = me.data?.staffId ?? null
  const mine = myStaffId ? d.sittings.flatMap((s) => s.duties.filter((x) => x.staffId === myStaffId).map((x) => ({ s, room: x.room }))) : []
  const empty = d.sittings.filter((s) => !s.duties.length).length
  return (
    <div className="flex flex-col gap-4">
      {myStaffId ? (
        <GlassPanel className="p-3">
          <p className="mb-1 text-sm font-medium">My invigilation duties · {name}</p>
          {mine.length ? (
            <ul className="flex flex-col gap-0.5 text-sm">
              {mine.map(({ s, room }) => (
                <li key={`${s.date}${s.startTime}`}>
                  <span className="font-medium">
                    {weekdayOf(s.date)} {formatDate(s.date)}
                  </span>{' '}
                  <span className="text-muted-foreground tabular-nums">{time(s.startTime, s.endTime)}</span> · Room <span className="font-medium">{room}</span>
                  <span className="text-xs text-muted-foreground"> · {s.papers.join(' · ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">You have no invigilation duty in this exam.</p>
          )}
        </GlassPanel>
      ) : null}
      {manage && d.sittings.length && empty ? (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300 print:hidden">
          {empty === d.sittings.length ? 'No invigilators assigned yet.' : `${empty} of ${d.sittings.length} sittings have no invigilator.`} Assign them below, automatically or with Edit on each sitting. Teachers see their duties on their dashboard and on this page.
        </p>
      ) : null}
      {manage ? (
        <GlassPanel className="p-3 print:hidden">
          <p className="mb-2 text-sm font-medium">Assign invigilators automatically</p>
          {!rooms.data?.length ? (
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <p>Invigilators are given a room. Your school has no exam rooms yet.</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" disabled={roomsFromClasses.isPending} onClick={addClassrooms}>
                  <DoorOpen /> Use each class&apos;s own room
                </Button>
                <span>
                  or add halls and labs in{' '}
                  <Link className="text-primary underline" href="/academics/timetable?tab=bell">
                    Time Table › Bell &amp; rooms
                  </Link>
                  .
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {rooms.data.map((r) => (
                <label key={r.id} className="flex items-center gap-1.5 text-sm">
                  <Checkbox
                    checked={chosen.has(r.id)}
                    onCheckedChange={(v) => {
                      const next = new Set(chosen)
                      if (v) next.add(r.id)
                      else next.delete(r.id)
                      setRoomIds(next)
                    }}
                  />
                  {r.name}
                </label>
              ))}
              <NativeSelect aria-label="Invigilators per room" className="w-40" options={['1 per room', '2 per room', '3 per room']} value={`${perRoom} per room`} onChange={(e) => setPerRoom(Number(e.target.value[0]))} />
              <Button size="sm" variant="outline" disabled={!chosen.size || autoDuties.isPending} onClick={() => run(true)}>
                <Eye /> Preview
              </Button>
              <Button size="sm" disabled={!chosen.size || autoDuties.isPending} onClick={() => run(false)}>
                <Shuffle /> Assign
              </Button>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Duties are spread evenly, and nobody invigilates a sitting where a subject they teach is being written. Assigning again replaces this exam&apos;s duties.</p>
        </GlassPanel>
      ) : null}
      {!d.sittings.length ? (
        <EmptyState icon={CalendarRange} title="No dated papers" description="Make the date sheet first." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <GlassPanel className="min-w-0 overflow-x-auto p-0">
            <Table framed={false}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Sitting</TableHead>
                  <TableHead>Papers</TableHead>
                  <TableHead>Invigilators</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.sittings.map((s) => (
                  <TableRow key={`${s.date}${s.startTime}`} className="align-top">
                    <TableCell className="whitespace-nowrap">
                      <div className="font-medium">
                        {weekdayOf(s.date)} {formatDate(s.date)}
                      </div>
                      <div className="text-xs text-muted-foreground tabular-nums">{time(s.startTime, s.endTime)}</div>
                    </TableCell>
                    <TableCell className="text-xs">{s.papers.join(' · ')}</TableCell>
                    <TableCell>
                      {s.duties.length ? (
                        <ul className="text-xs">
                          {s.duties.map((x) => (
                            <li key={`${x.roomId}${x.staffId}`}>
                              <span className="font-medium">{x.room}</span>: {x.name}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-xs text-amber-600 dark:text-amber-400">None yet</span>
                      )}
                      {manage && rooms.data?.length ? (
                        <Button size="xs" variant="outline" className="mt-1 print:hidden" onClick={() => setEditing(s)}>
                          <Pencil /> Edit
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </GlassPanel>
          <GlassPanel className="min-w-0 p-0">
            <p className="border-b px-3 py-2 text-sm font-medium">Duties per teacher</p>
            {d.teachers.length ? (
              <ul className="max-h-96 overflow-auto text-sm">
                {d.teachers.map((t) => (
                  <li key={t.staffId} className="flex justify-between px-3 py-1">
                    <span>{t.name}</span>
                    <span className="tabular-nums">{t.count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-3 text-sm text-muted-foreground">None assigned.</p>
            )}
          </GlassPanel>
        </div>
      )}
      {editing ? <EditSittingDialog key={`${editing.date}${editing.startTime}`} sitting={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

// ---- page -----------------------------------------------------------------------------------------

export function DateSheetPage() {
  const router = useRouter()
  const params = useSearchParams()
  const name = params.get('name') ?? ''
  const tab = params.get('tab') ?? 'sheet'
  const sheet = useDateSheet(name)
  const [generating, setGenerating] = useState(false)
  const s = sheet.data
  const go = (next: Record<string, string>) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) p.set(k, v)
    router.replace(`?${p}`)
  }
  const exportCsv = () => {
    if (!s) return
    const rows = [['Date', 'Day', ...s.classes.map((c) => c.classLabel)], ...s.dates.map((d) => [d, weekdayOf(d), ...s.classes.map((c) => c.papers.find((p) => p.examDate === d)?.subjectName ?? '')])]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n')], { type: 'text/csv' }))
    a.download = `date-sheet-${s.name}.csv`
    a.click()
  }
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Date Sheet" description="When each class writes each paper, and who invigilates where. Set papers and their order on each exam; dates can also be changed there one by one.">
        {s?.names.length ? <NativeSelect aria-label="Exam" className="w-48" options={s.names.map((n) => n.name)} value={s.name ?? ''} onChange={(e) => go({ name: e.target.value })} /> : null}
        {s?.canManage && s.classes.length ? (
          <Button onClick={() => setGenerating(true)}>
            <Wand2 /> Make date sheet
          </Button>
        ) : null}
      </PageHeader>
      {sheet.isLoading ? (
        <Skeleton className="h-64" />
      ) : sheet.isError ? (
        <ErrorState description={errorMessage(sheet.error)} onRetry={() => void sheet.refetch()} />
      ) : !s?.name ? (
        <EmptyState icon={CalendarRange} title="No exams yet" description="Create an exam under Exams & Tests and copy it to every class, then make its date sheet here." />
      ) : (
        <Tabs value={tab} onValueChange={(v) => go({ tab: String(v) })}>
          <TabsList className="print:hidden">
            <TabsTrigger value="sheet">Date sheet</TabsTrigger>
            <TabsTrigger value="duties">Invigilation</TabsTrigger>
          </TabsList>
          <TabsContent value="sheet" className="flex flex-col gap-3 pt-4">
            <div className="flex gap-2 print:hidden">
              <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!s.dates.length}>
                <Printer /> Print
              </Button>
              <Button variant="outline" size="sm" onClick={exportCsv} disabled={!s.dates.length}>
                <Download /> Export
              </Button>
            </div>
            <h2 className="hidden text-center text-lg font-semibold print:block">Date sheet · {s.name}</h2>
            {s.dates.length ? <SheetTable sheet={s} /> : <EmptyState icon={CalendarRange} title="No dates yet" description={s.canManage ? 'Press Make date sheet to give every paper a date.' : 'The date sheet has not been made yet.'} />}
          </TabsContent>
          <TabsContent value="duties" className="pt-4">
            <DutiesTab name={s.name} manage={s.canManage} />
          </TabsContent>
        </Tabs>
      )}
      {generating && s ? <GenerateDialog sheet={s} onClose={() => setGenerating(false)} /> : null}
    </div>
  )
}
