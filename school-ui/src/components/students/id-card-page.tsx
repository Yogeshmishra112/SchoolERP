'use client'

import { useIsFetching, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'next/navigation'
import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Download, Frame, IdCard as IdCardIcon, ListChecks, PenLine, Printer, QrCode, Search, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { useClassesWithSections } from '@/components/profiles/student-edit'
import { IdCard, QrSticker, useQrCodes, type CardStudent } from '@/components/students/id-card'
import { StudentPhoto } from '@/components/students/student-photo'
import { api, errorMessage, type Page } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import {
  ID_CARD_DESIGNS,
  ID_CARD_FIELD_LABELS,
  ID_CARD_FIELDS,
  readPhotoFile,
  useIdCardSettings,
  useSaveIdCardSettings,
  useSchoolProfile,
  useSignature,
  useSignatureMutations,
  type IdCardSettings,
} from '@/lib/api/student-profile'
import { useStudent, type ApiStudent } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { classLabel } from '@/lib/screens/sources'
import { downloadCardsPdf, fileName } from '@/lib/print/id-card-pdf'

type Sheet = 'cards' | 'qr' | null

/** Student Management › Id Card: pick students, choose the card design, print cards or QR stickers. */
export function IdCardPage() {
  const params = useSearchParams()
  const { scope, enabled } = useApiScope()
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)?.name
  const classes = useClassesWithSections()
  const settings = useIdCardSettings()
  const school = useSchoolProfile()
  const signature = useSignature(settings.data?.signature)
  const [cls, setCls] = useState('')
  const [section, setSection] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Map<string, ApiStudent>>(new Map())
  const [sheet, setSheet] = useState<Sheet>(null)
  const [frames, setFrames] = useState(false)
  const chosen = classes.data?.find((c) => classLabel(c) === cls)

  // Opened from a profile (?student=<id>): start with that student picked.
  const fromProfile = useStudent(params.get('student'))
  const [seeded, setSeeded] = useState<string | null>(null)
  if (fromProfile.data && seeded !== fromProfile.data.id) {
    setSeeded(fromProfile.data.id)
    setSelected((m) => new Map(m).set(fromProfile.data!.id, fromProfile.data!))
    // ?print=1 (the profile's Print button): go straight to the print sheet.
    if (params.get('print') === '1') setSheet('cards')
  }

  const list = useQuery({
    queryKey: [...scope, 'id-card-students', chosen?.id, section, q, page],
    queryFn: () =>
      api.get<Page<ApiStudent>>('/students', { classId: chosen?.id, section: section || undefined, q: q.trim() || undefined, status: 'Active', page, pageSize: 100, withFees: false }),
    enabled,
  })
  const rows = list.data?.items ?? []
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const picked = useMemo(() => [...selected.values()], [selected])

  const toggle = (s: ApiStudent, on: boolean) =>
    setSelected((m) => {
      const n = new Map(m)
      if (on) n.set(s.id, s)
      else n.delete(s.id)
      return n
    })
  const togglePage = (on: boolean) =>
    setSelected((m) => {
      const n = new Map(m)
      for (const r of rows) if (on) n.set(r.id, r); else n.delete(r.id)
      return n
    })
  const reset = () => setPage(1)

  // Bulk: pick every student matching the filters (a whole class, a section or the whole school), not just this page.
  const [pickingAll, setPickingAll] = useState(false)
  async function selectAllMatching() {
    setPickingAll(true)
    try {
      const all: ApiStudent[] = []
      for (let p = 1; ; p++) {
        const res = await api.get<Page<ApiStudent>>('/students', { classId: chosen?.id, section: section || undefined, q: q.trim() || undefined, status: 'Active', page: p, pageSize: 100, withFees: false })
        all.push(...res.items)
        if (all.length >= res.total || !res.items.length) break
      }
      setSelected((m) => {
        const n = new Map(m)
        for (const s of all) n.set(s.id, s)
        return n
      })
      toast.success(`${all.length} students selected.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setPickingAll(false)
    }
  }
  const sheetTitle = [cls || 'all-classes', section].filter(Boolean).join('-')

  if (sheet && settings.data && school.data) {
    return (
      <PrintSheet kind={sheet} students={picked} settings={settings.data} school={school.data} session={session} signature={signature.data} title={sheetTitle} onBack={() => setSheet(null)} />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <title>Id Card · School AI</title>
      <PageHeader title="Id Card" description="Pick students, choose the card design, then print ID cards or QR stickers.">
        <Button variant="outline" onClick={() => setFrames(true)} disabled={!settings.data}>
          <Frame data-icon="inline-start" /> Frames
        </Button>
        <Button variant="outline" onClick={() => setSheet('qr')} disabled={!picked.length || !settings.data || !school.data}>
          <QrCode data-icon="inline-start" /> Print QR Stickers
        </Button>
        <Button onClick={() => setSheet('cards')} disabled={!picked.length || !settings.data || !school.data}>
          <Printer data-icon="inline-start" /> Preview &amp; Print
          {picked.length ? ` (${picked.length})` : ''}
        </Button>
      </PageHeader>

      <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex w-44 flex-col gap-1.5">
            <Label htmlFor="ic-class">Class</Label>
            <NativeSelect id="ic-class" options={(classes.data ?? []).map(classLabel)} placeholder="All classes" value={cls} onChange={(e) => { setCls(e.target.value); setSection(''); reset() }} />
          </div>
          <div className="flex w-28 flex-col gap-1.5">
            <Label htmlFor="ic-section">Section</Label>
            <NativeSelect id="ic-section" options={chosen?.sections ?? []} placeholder="All" value={section} onChange={(e) => { setSection(e.target.value); reset() }} disabled={!chosen} />
          </div>
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search students" className="pl-8" placeholder="Search name / admission no / mobile" value={q} onChange={(e) => { setQ(e.target.value); reset() }} />
          </div>
          {list.data && list.data.total > 0 ? (
            <Button size="sm" variant="outline" onClick={() => void selectAllMatching()} disabled={pickingAll}>
              <ListChecks data-icon="inline-start" />
              {pickingAll ? 'Selecting…' : `Select all ${list.data.total}${cls ? ` in ${cls}${section ? ` ${section}` : ''}` : ''}`}
            </Button>
          ) : null}
          {picked.length ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium">{picked.length} selected</span>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Map())}>
                Clear
              </Button>
            </div>
          ) : null}
        </div>

        {list.isLoading ? (
          <Skeleton className="h-80 w-full" />
        ) : list.isError ? (
          <ErrorState description={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : !rows.length ? (
          <EmptyState icon={IdCardIcon} title="No students" description="No active student matches these filters." />
        ) : (
          <>
            <div>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>Reg. No</TableHead>
                    <TableHead>Identity</TableHead>
                    <TableHead>Student Name</TableHead>
                    <TableHead>Gender</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Admission Date</TableHead>
                    <TableHead className="w-20 text-right">
                      <label className="inline-flex items-center gap-1.5">
                        Select <Checkbox aria-label="Select all on this page" checked={allOnPage} onCheckedChange={(c) => togglePage(!!c)} />
                      </label>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => (
                    <TableRow key={r.id} className="cursor-pointer" onClick={() => toggle(r, !selected.has(r.id))} data-state={selected.has(r.id) ? 'selected' : undefined}>
                      <TableCell className="text-muted-foreground tabular-nums">{(page - 1) * 100 + i + 1}</TableCell>
                      <TableCell className="font-mono text-xs">{r.regNo || '—'}</TableCell>
                      <TableCell>
                        <span className="font-mono text-xs">{r.admissionNo}</span>
                        <span className="block text-xs text-muted-foreground">
                          {r.classLabel} · Roll {r.rollNo ?? '—'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2.5">
                          <StudentPhoto student={r} name={r.name} className="size-8 text-[11px]" />
                          <span className="font-medium">{r.name}</span>
                          {!r.photos?.some((p) => p.startsWith('student:')) ? <span className="text-xs text-amber-600 dark:text-amber-400">no photo</span> : null}
                        </span>
                      </TableCell>
                      <TableCell>{r.gender ?? '—'}</TableCell>
                      <TableCell>{r.category || '—'}</TableCell>
                      <TableCell>{formatDate(r.admissionDate)}</TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <Checkbox aria-label={`Select ${r.name}`} checked={selected.has(r.id)} onCheckedChange={(c) => toggle(r, !!c)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {pages > 1 ? (
              <div className="flex items-center justify-end gap-2 text-sm">
                <span className="text-muted-foreground">
                  Page {page} of {pages} · {list.data?.total} students
                </span>
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            ) : null}
          </>
        )}
      </GlassPanel>

      {frames && settings.data && school.data ? (
        <FramesDialog settings={settings.data} school={school.data} sample={picked[0] ?? rows[0]} session={session} signature={signature.data} onClose={() => setFrames(false)} />
      ) : null}
    </div>
  )
}

/** Frames: the card design for the whole school. */
function FramesDialog({
  settings,
  school,
  sample,
  session,
  signature,
  onClose,
}: {
  settings: IdCardSettings
  school: NonNullable<ReturnType<typeof useSchoolProfile>['data']>
  sample?: CardStudent
  session?: string
  signature?: string | null
  onClose: () => void
}) {
  const save = useSaveIdCardSettings()
  const [v, setV] = useState<IdCardSettings>(settings)
  const demo: CardStudent = sample ?? {
    id: 'sample',
    photos: [],
    name: 'Sample Student',
    admissionNo: 'ADM/2026/0001',
    regNo: '',
    srNo: '',
    classLabel: '5th-ALL A',
    rollNo: 12,
    dob: '2016-05-14',
    fatherName: 'Sample Father',
    mobile: '9000000000',
    address: 'Station Road',
    addressDetail: { line: 'Station Road', district: 'Lucknow', pin: '226001' },
    bloodGroup: 'B+',
    gender: 'Male',
    category: 'General',
    admissionDate: '2026-04-01',
  }
  const qr = useQrCodes([demo], school, session)

  async function submit() {
    try {
      await save.mutateAsync(v)
      toast.success('Card design saved for the whole school.')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Frames</DialogTitle>
          <DialogDescription>The ID card design for every student of the school. The preview uses {sample ? sample.name : 'sample details'}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Design</Label>
              <div className="flex flex-wrap gap-2">
                {ID_CARD_DESIGNS.map((d) => (
                  <Button key={d} size="sm" variant={v.design === d ? 'default' : 'outline'} onClick={() => setV((o) => ({ ...o, design: d }))}>
                    {d === 'classic' ? 'Classic (landscape)' : d === 'vertical' ? 'Vertical (portrait)' : 'Minimal (landscape)'}
                  </Button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fr-accent">Colour</Label>
              <div className="flex items-center gap-2">
                <input id="fr-accent" type="color" value={v.accent} onChange={(e) => setV((o) => ({ ...o, accent: e.target.value }))} className="h-8 w-12 cursor-pointer rounded border border-input bg-transparent" />
                {['#1d4ed8', '#0f766e', '#b91c1c', '#7c3aed', '#c2410c', '#1f2937'].map((c) => (
                  <button key={c} type="button" aria-label={`Use colour ${c}`} onClick={() => setV((o) => ({ ...o, accent: c }))} className="size-6 rounded-full border border-white shadow ring-offset-2 data-[on=true]:ring-2 data-[on=true]:ring-ring" data-on={v.accent === c} style={{ background: c }} />
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Show on the card</Label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {ID_CARD_FIELDS.map((f) => (
                  <label key={f} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={v.fields.includes(f)}
                      onCheckedChange={(c) => setV((o) => ({ ...o, fields: c ? ID_CARD_FIELDS.filter((x) => x === f || o.fields.includes(x)) : o.fields.filter((x) => x !== f) }))}
                    />
                    {ID_CARD_FIELD_LABELS[f]}
                  </label>
                ))}
              </div>
            </div>
            <SignatureControls signature={signature} />
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="fr-sign">Signed by</Label>
                <Input id="fr-sign" maxLength={40} value={v.signatory} onChange={(e) => setV((o) => ({ ...o, signatory: e.target.value }))} placeholder="Principal" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="fr-valid">Valid till</Label>
                <Input id="fr-valid" type="date" value={v.validTill ?? ''} onChange={(e) => setV((o) => ({ ...o, validTill: e.target.value || null }))} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="fr-note">Note</Label>
                <Input id="fr-note" maxLength={120} value={v.note} onChange={(e) => setV((o) => ({ ...o, note: e.target.value }))} placeholder="e.g. Carry this card daily" />
              </div>
            </div>
          </div>
          <div className="flex items-start justify-center rounded-xl bg-muted/50 p-4">
            <IdCard student={demo} school={school} settings={v} session={session} qr={qr.data?.get(demo.id)} signature={signature} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={save.isPending}>
            Save design
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The principal's signature, uploaded once for the whole school and printed on every card.
 * Saved straight away (not with "Save design"). Changing it needs the certificate permission.
 */
function SignatureControls({ signature }: { signature?: string | null }) {
  const input = useRef<HTMLInputElement>(null)
  const { save, remove } = useSignatureMutations()
  const busy = save.isPending || remove.isPending

  async function pick(file: File | undefined) {
    if (!file) return
    try {
      await save.mutateAsync(await readPhotoFile(file))
      toast.success('Signature saved. It prints on every ID card.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label>Principal&apos;s signature</Label>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 w-36 items-center justify-center rounded-md border border-dashed border-input bg-white p-1">
          {signature ? (
            // eslint-disable-next-line @next/next/no-img-element -- the school's uploaded signature
            <img src={signature} alt="Principal's signature" className="max-h-full max-w-full object-contain" />
          ) : (
            <PenLine className="size-5 text-neutral-400" aria-hidden />
          )}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Choose signature image" onChange={(e) => void pick(e.target.files?.[0])} />
        <Button size="sm" variant="outline" onClick={() => input.current?.click()} disabled={busy}>
          <Upload data-icon="inline-start" /> {signature ? 'Change' : 'Upload'}
        </Button>
        {signature ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() =>
              remove.mutate(undefined, { onSuccess: () => toast.success('Signature removed.'), onError: (err) => toast.error(errorMessage(err)) })
            }
          >
            <Trash2 data-icon="inline-start" /> Remove
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        Sign in black ink on white paper, photograph or scan it, and crop close. A PNG with a transparent background looks best. Saved for the whole school straight away; only the admin
        and the principal can change it.
      </p>
    </div>
  )
}

/** The printable sheet: cards (or QR stickers) laid out on A4, with cut lines. */
function PrintSheet({
  kind,
  students,
  settings,
  school,
  session,
  signature,
  title,
  onBack,
}: {
  kind: 'cards' | 'qr'
  students: ApiStudent[]
  settings: IdCardSettings
  school: NonNullable<ReturnType<typeof useSchoolProfile>['data']>
  session?: string
  signature?: string | null
  title: string
  onBack: () => void
}) {
  const qr = useQrCodes(students, school, session, kind === 'qr' || settings.fields.includes('qr'))
  const { scope } = useApiScope()
  // Photos still loading would come out as initials in the PDF: wait for them.
  const photosLoading = useIsFetching({ queryKey: [...scope, 'photo'] }) + useIsFetching({ queryKey: [...scope, 'school-signature'] }) > 0
  const sheetRef = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState<string | null>(null)

  async function download() {
    const cards = [...(sheetRef.current?.querySelectorAll<HTMLElement>('.id-card') ?? [])]
    setProgress(`0 / ${cards.length}`)
    try {
      await downloadCardsPdf(cards, fileName(`${kind === 'qr' ? 'qr-stickers' : 'id-cards'}-${title}`, 'pdf'), ({ done, total }) => setProgress(`${done} / ${total}`))
      toast.success(`PDF saved: ${cards.length} ${kind === 'qr' ? 'stickers' : 'cards'}. Print it at 100% scale (Actual size).`)
    } catch (err) {
      toast.error(`Could not make the PDF: ${errorMessage(err)}`)
    } finally {
      setProgress(null)
    }
  }
  const noPhoto = students.filter((s) => !s.photos?.some((p) => p.startsWith('student:'))).length
  const vertical = settings.design === 'vertical'
  return (
    <div className="flex flex-col gap-4">
      <title>{kind === 'qr' ? 'QR Stickers · School AI' : 'ID Cards · School AI'}</title>
      <style>{'@media print { @page { size: A4 portrait; margin: 8mm } .id-card { break-inside: avoid; print-color-adjust: exact; -webkit-print-color-adjust: exact } }'}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
          <ArrowLeft data-icon="inline-start" /> Back to selection
        </Button>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">
            {students.length} {kind === 'qr' ? 'stickers' : 'cards'}
            {kind === 'cards' && noPhoto ? ` · ${noPhoto} without a photo (initials are printed)` : ''}
          </span>
          <Button variant="outline" onClick={() => void download()} disabled={qr.isLoading || photosLoading || !!progress}>
            <Download data-icon="inline-start" /> {progress ? `Making PDF ${progress}` : photosLoading ? 'Loading photos…' : 'Download PDF'}
          </Button>
          <Button onClick={() => window.print()} disabled={qr.isLoading}>
            <Printer data-icon="inline-start" /> Print
          </Button>
        </div>
      </div>
      <p className="no-print text-xs text-muted-foreground">
        Download PDF saves an A4 file you can print anywhere or send to a print shop. Print opens the printer dialog (choose &ldquo;Save as PDF&rdquo; there too). Either way print at 100% scale / Actual size (turn off &ldquo;fit to page&rdquo;) so each {kind === 'qr' ? 'sticker' : 'card'} comes out at its real size, with background graphics on.
      </p>
      <div
        ref={sheetRef}
        className="grid justify-center gap-[4mm] rounded-xl bg-white p-[6mm] print:rounded-none print:p-0"
        style={{ gridTemplateColumns: kind === 'qr' ? 'repeat(3, 50mm)' : vertical ? 'repeat(3, 54mm)' : 'repeat(2, 85.6mm)' }}
      >
        {students.map((s) =>
          kind === 'qr' ? (
            <QrSticker key={s.id} student={s} qr={qr.data?.get(s.id)} accent={settings.accent} />
          ) : (
            <IdCard key={s.id} student={s} school={school} settings={settings} session={session} qr={qr.data?.get(s.id)} signature={signature} />
          ),
        )}
      </div>
    </div>
  )
}
