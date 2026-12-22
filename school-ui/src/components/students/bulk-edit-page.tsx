'use client'

import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowDownAZ, Download, FileSpreadsheet, FileUp, Hash, Home, Save, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { GridInput } from '@/components/shared/table-parts'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { ApiError, api, errorMessage, type Page } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import type { ApiStudent } from '@/lib/api/students'
import { HOUSE_ROLES } from '@/lib/mock/data'
import { classLabel, fetchClasses, type ApiClass } from '@/lib/screens/sources'
import { csvObjects, downloadText, toCsv, toIsoDate } from '@/lib/students/csv'
import { ErrorState } from '@/components/shared/error-state'

type Tab = 'roll' | 'house' | 'admission' | 'sheet'

function useClasses() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
}

/** Active students of one class-section, in roll order (at most 100, the API page cap). */
function useSectionStudents(classId: string, section: string) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'bulk-section', classId, section],
    queryFn: () => api.get<Page<ApiStudent>>('/students', { classId, section, status: 'Active', withFees: 'false', pageSize: 100 }),
    enabled: enabled && !!classId && !!section,
  })
}

function ClassSectionPicker({ classes, classId, section, onChange }: { classes: ApiClass[]; classId: string; section: string; onChange: (classId: string, section: string) => void }) {
  const cls = classes.find((c) => c.id === classId)
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1.5">
        <Label>Class</Label>
        <NativeSelect
          className="w-44"
          options={classes.map(classLabel)}
          placeholder="Pick a class"
          value={cls ? classLabel(cls) : ''}
          onChange={(e) => {
            const c = classes.find((x) => classLabel(x) === e.target.value)
            onChange(c?.id ?? '', c?.sections[0] ?? '')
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

async function saveBulk(items: Array<Record<string, unknown>>) {
  return api.post<{ updated: number }>('/students/bulk-update', { items })
}

// ---- Roll Number --------------------------------------------------------------------------------

function RollNumbers({ classes }: { classes: ApiClass[] }) {
  const [pick, setPick] = useState({ classId: '', section: '' })
  const list = useSectionStudents(pick.classId, pick.section)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const students = list.data?.items ?? []
  const value = (s: ApiStudent) => draft[s.id] ?? (s.rollNo == null ? '' : String(s.rollNo))
  const changed = students.filter((s) => value(s) !== (s.rollNo == null ? '' : String(s.rollNo)))
  const seen = new Map<string, number>()
  for (const s of students) if (value(s)) seen.set(value(s), (seen.get(value(s)) ?? 0) + 1)
  const dupes = new Set([...seen].filter(([, n]) => n > 1).map(([v]) => v))

  const numberBy = (key: (s: ApiStudent) => string) => {
    const sorted = [...students].sort((a, b) => key(a).localeCompare(key(b), 'en', { numeric: true }))
    setDraft(Object.fromEntries(sorted.map((s, i) => [s.id, String(i + 1)])))
  }

  async function save() {
    setBusy(true)
    try {
      await saveBulk(changed.map((s) => ({ id: s.id, rollNo: value(s) ? Number(value(s)) : null })))
      toast.success(`Roll numbers saved for ${changed.length} student${changed.length === 1 ? '' : 's'}.`)
      setDraft({})
      await qc.invalidateQueries({ queryKey: scope })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassPanel className="grid gap-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ClassSectionPicker classes={classes} {...pick} onChange={(classId, section) => (setPick({ classId, section }), setDraft({}))} />
        {students.length ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => numberBy((s) => `${s.firstName} ${s.lastName ?? ''}`)}>
              <ArrowDownAZ /> Number A–Z by name
            </Button>
            <Button variant="outline" size="sm" onClick={() => numberBy((s) => s.admissionNo)}>
              <Hash /> Number by admission no
            </Button>
            <Button size="sm" disabled={!changed.length || dupes.size > 0 || busy} onClick={() => void save()}>
              <Save /> Save {changed.length ? `(${changed.length})` : ''}
            </Button>
          </div>
        ) : null}
      </div>
      {dupes.size ? <p className="text-sm text-destructive">Roll number {[...dupes].join(', ')} is given twice. Each student needs a different number.</p> : null}
      {!pick.section ? (
        <EmptyState icon={Hash} title="Pick a class and section" description="Its active students are listed here. Type roll numbers, or number them A–Z in one click, then Save." />
      ) : list.isLoading ? (
        <Skeleton className="h-48" />
      ) : list.isError ? (
        <ErrorState description={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !students.length ? (
        <EmptyState title="No active students in this section" />
      ) : (
        <Table density="compact">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-28">Roll No</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Admission No</TableHead>
                <TableHead>Father</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <GridInput
                      aria-label={`Roll number of ${s.name}`}
                      inputMode="numeric"
                      className="w-20"
                      invalid={dupes.has(value(s))}
                      value={value(s)}
                      onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                    />
                  </TableCell>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell className="font-mono text-xs">{s.admissionNo}</TableCell>
                  <TableCell className="text-muted-foreground">{s.fatherName || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
      )}
    </GlassPanel>
  )
}

// ---- House Information --------------------------------------------------------------------------

type House = { name: string; color: string; role: string }

function Houses({ classes }: { classes: ApiClass[] }) {
  const [pick, setPick] = useState({ classId: '', section: '' })
  const list = useSectionStudents(pick.classId, pick.section)
  const [draft, setDraft] = useState<Record<string, House>>({})
  const [selected, setSelected] = useState<string[]>([])
  const [fill, setFill] = useState<House>({ name: '', color: '', role: 'Member' })
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const students = list.data?.items ?? []
  const current = (s: ApiStudent): House => ({ name: s.house?.name ?? '', color: s.house?.color ?? '', role: s.house?.role ?? '' })
  const value = (s: ApiStudent) => draft[s.id] ?? current(s)
  const changed = students.filter((s) => JSON.stringify(value(s)) !== JSON.stringify(current(s)))
  const set = (id: string, patch: Partial<House>, base: House) => setDraft((d) => ({ ...d, [id]: { ...(d[id] ?? base), ...patch } }))

  async function save() {
    setBusy(true)
    try {
      await saveBulk(changed.map((s) => ({ id: s.id, house: value(s) })))
      toast.success(`House details saved for ${changed.length} student${changed.length === 1 ? '' : 's'}.`)
      setDraft({})
      setSelected([])
      await qc.invalidateQueries({ queryKey: scope })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassPanel className="grid gap-4 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ClassSectionPicker classes={classes} {...pick} onChange={(classId, section) => (setPick({ classId, section }), setDraft({}), setSelected([]))} />
        <Button size="sm" disabled={!changed.length || busy} onClick={() => void save()}>
          <Save /> Save {changed.length ? `(${changed.length})` : ''}
        </Button>
      </div>
      {students.length ? (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-dashed p-3">
          <div className="grid gap-1">
            <Label className="text-xs">House</Label>
            <Input className="h-8 w-32" placeholder="e.g. Tagore" value={fill.name} onChange={(e) => setFill({ ...fill, name: e.target.value })} />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs">Colour</Label>
            <Input className="h-8 w-28" placeholder="e.g. Green" value={fill.color} onChange={(e) => setFill({ ...fill, color: e.target.value })} />
          </div>
          <div className="grid gap-1">
            <Label className="text-xs">Role</Label>
            <NativeSelect className="w-36" options={HOUSE_ROLES} value={fill.role} onChange={(e) => setFill({ ...fill, role: e.target.value })} />
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={!selected.length || !fill.name.trim()}
            onClick={() => {
              setDraft((d) => ({ ...d, ...Object.fromEntries(selected.map((id) => [id, { name: fill.name.trim(), color: fill.color.trim(), role: fill.role }])) }))
              toast.info(`Filled for ${selected.length} student${selected.length === 1 ? '' : 's'}. Press Save to keep it.`)
            }}
          >
            Apply to {selected.length} selected
          </Button>
        </div>
      ) : null}
      {!pick.section ? (
        <EmptyState icon={Home} title="Pick a class and section" description="Tick students, fill the house once and apply it, or edit each row. Then Save." />
      ) : list.isLoading ? (
        <Skeleton className="h-48" />
      ) : list.isError ? (
        <ErrorState description={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !students.length ? (
        <EmptyState title="No active students in this section" />
      ) : (
        <Table density="compact">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-8">
                  <Checkbox aria-label="Select all" checked={selected.length === students.length} onCheckedChange={(on) => setSelected(on ? students.map((s) => s.id) : [])} />
                </TableHead>
                <TableHead>Student</TableHead>
                <TableHead>House</TableHead>
                <TableHead>Colour</TableHead>
                <TableHead>Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((s) => {
                const v = value(s)
                return (
                  <TableRow key={s.id} data-state={selected.includes(s.id) ? 'selected' : undefined}>
                    <TableCell>
                      <Checkbox aria-label={`Select ${s.name}`} checked={selected.includes(s.id)} onCheckedChange={(on) => setSelected((x) => (on ? [...x, s.id] : x.filter((i) => i !== s.id)))} />
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{s.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        Roll {s.rollNo ?? '—'} · {s.admissionNo}
                      </span>
                    </TableCell>
                    <TableCell>
                      <GridInput className="w-36" aria-label="House" placeholder="—" value={v.name} onChange={(e) => set(s.id, { name: e.target.value }, v)} />
                    </TableCell>
                    <TableCell>
                      <GridInput className="w-28" aria-label="Colour" placeholder="—" value={v.color} onChange={(e) => set(s.id, { color: e.target.value }, v)} />
                    </TableCell>
                    <TableCell>
                      <NativeSelect className="w-36" aria-label="Role" options={HOUSE_ROLES} placeholder="—" value={v.role} onChange={(e) => set(s.id, { role: e.target.value }, v)} />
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

// ---- Bulk Admission -----------------------------------------------------------------------------

const ADMISSION_COLUMNS: Array<{ header: string; key: string; example: string; required?: boolean }> = [
  { header: 'First Name', key: 'firstName', example: 'Riya', required: true },
  { header: 'Middle Name', key: 'middleName', example: '' },
  { header: 'Last Name', key: 'lastName', example: 'Verma' },
  { header: 'Gender', key: 'gender', example: 'Female' },
  { header: 'Date of Birth', key: 'dob', example: '14-08-2019', required: true },
  { header: 'Mobile', key: 'mobile', example: '9876500011', required: true },
  { header: 'Email', key: 'email', example: '' },
  { header: 'Aadhaar', key: 'aadhaar', example: '' },
  { header: 'Father Name', key: 'fatherName', example: 'Sunil Verma' },
  { header: 'Mother Name', key: 'motherName', example: 'Neha Verma' },
  { header: 'Category', key: 'category', example: 'General' },
  { header: 'Fee Category', key: 'relaxation', example: 'General' },
  { header: 'Blood Group', key: 'bloodGroup', example: 'B+' },
  { header: 'Address', key: 'address.line', example: '12 Park Road' },
  { header: 'District', key: 'address.district', example: 'Lucknow' },
  { header: 'State', key: 'address.state', example: 'Uttar Pradesh' },
  { header: 'PIN', key: 'address.pin', example: '226001' },
  { header: 'Admission Date', key: 'admissionDate', example: '01-04-2026', required: true },
  { header: 'Class', key: 'class', example: 'LKG-ALL', required: true },
  { header: 'Section', key: 'section', example: 'A', required: true },
  { header: 'Student Type', key: 'studentType', example: 'New Student' },
  { header: 'Admission No', key: 'admissionNo', example: '' },
  { header: 'Reg No', key: 'regNo', example: '' },
  { header: 'SR No', key: 'srNo', example: '' },
  { header: 'PEN No', key: 'penNo', example: '' },
  { header: 'APAAR ID', key: 'apaarId', example: '' },
  { header: 'Roll No', key: 'rollNo', example: '' },
]

type Problem = { row: number; message: string }

/** One CSV row → the POST /students body. Unknown class names are reported, not guessed. */
function toAdmission(r: Record<string, string>, classes: ApiClass[], row: number, problems: Problem[]) {
  const body: Record<string, unknown> = {}
  const address: Record<string, string> = {}
  for (const col of ADMISSION_COLUMNS) {
    const v = r[col.header] ?? ''
    if (!v) continue
    if (col.key === 'class') {
      const c = classes.find((x) => classLabel(x).toLowerCase() === v.toLowerCase() || x.name.toLowerCase() === v.toLowerCase())
      if (c) body.classId = c.id
      else problems.push({ row, message: `Class "${v}" is not in Masters › Classes` })
    } else if (col.key.startsWith('address.')) address[col.key.slice(8)] = v
    else if (col.key === 'dob' || col.key === 'admissionDate') body[col.key] = toIsoDate(v)
    else if (col.key === 'rollNo') body.rollNo = Number(v)
    else if (col.key === 'aadhaar' || col.key === 'mobile') body[col.key] = v.replace(/\s/g, '')
    else body[col.key] = v
  }
  if (Object.keys(address).length) body.address = address
  for (const col of ADMISSION_COLUMNS) if (col.required && !r[col.header]) problems.push({ row, message: `${col.header} is empty` })
  return body
}

function BulkAdmission({ classes }: { classes: ApiClass[] }) {
  const file = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([])
  const [names, setNames] = useState<string[]>([])
  const [problems, setProblems] = useState<Problem[]>([])
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Array<{ row: number; admissionNo: string; name: string }>>([])
  const qc = useQueryClient()
  const { scope } = useApiScope()

  function template() {
    downloadText('bulk-admission-template.csv', toCsv([ADMISSION_COLUMNS.map((c) => (c.required ? `${c.header} *` : c.header)), ADMISSION_COLUMNS.map((c) => c.example)]))
  }

  async function read(f: File) {
    setDone([])
    setChecked(false)
    setFileName(f.name)
    const objs = csvObjects(await f.text())
    const found: Problem[] = []
    const missing = ADMISSION_COLUMNS.filter((c) => c.required && objs[0] && !(c.header in objs[0]))
    if (missing.length) found.push({ row: 0, message: `Missing column: ${missing.map((c) => c.header).join(', ')}. Use the template.` })
    const bodies = objs.map((o, i) => toAdmission(o, classes, i + 1, found))
    setRows(bodies)
    setNames(objs.map((o) => [o['First Name'], o['Last Name']].filter(Boolean).join(' ')))
    setProblems(found)
    if (!objs.length) setProblems([{ row: 0, message: 'The file has no student rows.' }])
  }

  async function send(dryRun: boolean) {
    setBusy(true)
    try {
      const res = await api.post<{ ok: number; created: number; items: Array<{ row: number; admissionNo: string; name: string }> }>('/students/bulk', { rows, dryRun })
      setProblems([])
      if (dryRun) {
        setChecked(true)
        toast.success(`All ${res.ok} rows look right. Press Admit to create them.`)
      } else {
        setDone(res.items)
        setRows([])
        setChecked(false)
        toast.success(`${res.created} students admitted.`)
        await qc.invalidateQueries({ queryKey: scope })
      }
    } catch (err) {
      if (err instanceof ApiError && err.details.length) {
        setProblems(err.details.map((d) => ({ row: Number((d as { row?: number }).row ?? 0), message: `${d.path ? `${d.path}: ` : ''}${d.message ?? ''}` })))
      }
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassPanel className="grid gap-4 p-4">
      <ol className="grid gap-1 text-sm text-muted-foreground">
        <li>1. Download the template and fill one row per child (Excel is fine: save it as CSV).</li>
        <li>
          2. Class must match Masters › Classes, e.g. <b className="text-foreground">{classes[1] ? classLabel(classes[1]) : 'LKG-ALL'}</b>. Dates can be DD-MM-YYYY.
        </li>
        <li>
          Moving from another software? Fill in the existing Admission No, Reg No, SR No and Roll No: they are saved exactly as given. Leave a box empty to get the next number in the
          school&apos;s format (Settings › Numbering).
        </li>
        <li>3. Upload, press Check, fix any row it points to, then Admit. Nothing is saved unless every row is correct.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={template}>
          <Download /> Download template
        </Button>
        <input
          ref={file}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void read(f)
            e.target.value = ''
          }}
        />
        <Button variant="outline" onClick={() => file.current?.click()}>
          <Upload /> Upload CSV
        </Button>
        {rows.length ? (
          <>
            <Button variant="outline" disabled={busy || problems.some((p) => p.row === 0)} onClick={() => void send(true)}>
              Check {rows.length} rows
            </Button>
            <Button disabled={busy || !checked} onClick={() => void send(false)}>
              <FileUp /> Admit {rows.length} students
            </Button>
          </>
        ) : null}
      </div>
      {fileName && rows.length ? (
        <p className="text-sm">
          <b>{fileName}</b>: {rows.length} students ({names.slice(0, 4).join(', ')}
          {names.length > 4 ? '…' : ''})
        </p>
      ) : null}
      {problems.length ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <p className="mb-1 font-medium text-destructive">Fix these and upload again</p>
          <ul className="grid gap-0.5">
            {problems.slice(0, 30).map((p, i) => (
              <li key={i}>
                {p.row ? `Row ${p.row}${names[p.row - 1] ? ` (${names[p.row - 1]})` : ''}: ` : ''}
                {p.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {done.length ? (
        <div className="rounded-md border p-3 text-sm">
          <p className="mb-1 font-medium">Admitted</p>
          <ul className="grid gap-0.5">
            {done.map((d) => (
              <li key={d.admissionNo}>
                <span className="font-mono text-xs">{d.admissionNo}</span> {d.name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </GlassPanel>
  )
}

// ---- Spreadsheet edit ---------------------------------------------------------------------------

const SHEET_FIELDS: Array<{ header: string; key: keyof ApiStudent & string; date?: boolean; number?: boolean }> = [
  { header: 'First Name', key: 'firstName' },
  { header: 'Middle Name', key: 'middleName' as keyof ApiStudent & string },
  { header: 'Last Name', key: 'lastName' },
  { header: 'Gender', key: 'gender' },
  { header: 'Date of Birth', key: 'dob', date: true },
  { header: 'Mobile', key: 'mobile' },
  { header: 'Father Name', key: 'fatherName' },
  { header: 'Mother Name', key: 'motherName' },
  { header: 'Category', key: 'category' },
  { header: 'Blood Group', key: 'bloodGroup' },
  { header: 'SR No', key: 'srNo' },
  { header: 'PEN No', key: 'penNo' },
  { header: 'APAAR ID', key: 'apaarId' },
  { header: 'Roll No', key: 'rollNo', number: true },
]

const groupApaar = (v: string) => v.replace(/[\s-]/g, '').replace(/(\d{4})(?=\d)/g, '$1 ')

const cellOf = (s: ApiStudent, key: string) => {
  const v = (s as unknown as Record<string, unknown>)[key]
  // Grouped in fours, so Excel keeps it as text (a bare 12-digit number turns into 1.23E+11).
  if (key === 'apaarId') return groupApaar(String(v ?? ''))
  return v == null ? '' : String(v)
}

function SheetEdit({ classes }: { classes: ApiClass[] }) {
  const [pick, setPick] = useState({ classId: '', section: '' })
  const list = useSectionStudents(pick.classId, pick.section)
  const file = useRef<HTMLInputElement>(null)
  const [changes, setChanges] = useState<Array<{ id: string; name: string; fields: Record<string, unknown>; text: string[] }>>([])
  const [problems, setProblems] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const students = list.data?.items ?? []
  const cls = classes.find((c) => c.id === pick.classId)

  function download() {
    const head = ['Student ID (do not change)', 'Admission No', ...SHEET_FIELDS.map((f) => f.header)]
    const body = students.map((s) => [s.id, s.admissionNo, ...SHEET_FIELDS.map((f) => cellOf(s, f.key))])
    downloadText(`students-${cls ? classLabel(cls) : 'class'}-${pick.section}.csv`, toCsv([head, ...body]))
  }

  async function read(f: File) {
    const objs = csvObjects(await f.text())
    const byId = new Map(students.map((s) => [s.id, s]))
    const out: typeof changes = []
    const bad: string[] = []
    objs.forEach((o, i) => {
      const s = byId.get(o['Student ID (do not change)'] ?? '')
      if (!s) return void bad.push(`Row ${i + 1}: student not in ${cls ? classLabel(cls) : 'this class'} ${pick.section} (download the sheet again)`)
      const fields: Record<string, unknown> = {}
      const text: string[] = []
      for (const fd of SHEET_FIELDS) {
        if (!(fd.header in o)) continue
        let v = o[fd.header] ?? ''
        if (fd.date) v = toIsoDate(v)
        if (fd.key === 'apaarId') v = groupApaar(v)
        if (v === cellOf(s, fd.key)) continue
        fields[fd.key] = fd.number ? (v ? Number(v) : null) : v
        text.push(`${fd.header}: ${cellOf(s, fd.key) || '—'} → ${v || '—'}`)
      }
      if (text.length) out.push({ id: s.id, name: s.name, fields, text })
    })
    setChanges(out)
    setProblems(bad)
    if (!out.length && !bad.length) toast.info('Nothing changed in this file.')
  }

  async function save() {
    setBusy(true)
    try {
      await saveBulk(changes.map((c) => ({ id: c.id, ...c.fields })))
      toast.success(`${changes.length} student${changes.length === 1 ? '' : 's'} updated.`)
      setChanges([])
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
        Download a section as a sheet, correct names, dates of birth, mobiles or numbers in Excel, save as CSV and upload it. You see every change before it is saved. Keep the Student ID column as
        it is.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <ClassSectionPicker classes={classes} {...pick} onChange={(classId, section) => (setPick({ classId, section }), setChanges([]), setProblems([]))} />
        <Button variant="outline" disabled={!students.length} onClick={download}>
          <Download /> Download sheet ({students.length})
        </Button>
        <input
          ref={file}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void read(f)
            e.target.value = ''
          }}
        />
        <Button variant="outline" disabled={!students.length} onClick={() => file.current?.click()}>
          <Upload /> Upload edited sheet
        </Button>
        {changes.length ? (
          <Button disabled={busy} onClick={() => void save()}>
            <Save /> Save {changes.length} change{changes.length === 1 ? '' : 's'}
          </Button>
        ) : null}
      </div>
      {problems.length ? (
        <ul className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      {changes.length ? (
        <Table density="compact">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Student</TableHead>
              <TableHead>What will change</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {changes.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell className="text-xs whitespace-normal text-muted-foreground">{c.text.join(' · ')}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </GlassPanel>
  )
}

// ---- page ---------------------------------------------------------------------------------------

export function BulkEditPage() {
  const router = useRouter()
  const params = useSearchParams()
  const tab = (params.get('tab') as Tab) ?? 'roll'
  const classes = useClasses()
  return (
    <div className="grid gap-5">
      <PageHeader title="Bulk Edit" description="Change many students at once: roll numbers, houses, new admissions from a sheet, or corrections from a sheet." />
      <Tabs value={tab} onValueChange={(v) => router.replace(`?tab=${v}`, { scroll: false })}>
        <TabsList>
          <TabsTrigger value="roll">
            <Hash /> Roll Number
          </TabsTrigger>
          <TabsTrigger value="house">
            <Home /> House Information
          </TabsTrigger>
          <TabsTrigger value="admission">
            <FileUp /> Bulk Admission
          </TabsTrigger>
          <TabsTrigger value="sheet">
            <FileSpreadsheet /> Student Bulk Edit
          </TabsTrigger>
        </TabsList>
        {classes.isLoading ? (
          <Skeleton className="mt-4 h-64" />
        ) : classes.isError ? (
          <ErrorState description={errorMessage(classes.error)} onRetry={() => void classes.refetch()} />
        ) : (
          <>
            <TabsContent value="roll" className="mt-4">
              <RollNumbers classes={classes.data ?? []} />
            </TabsContent>
            <TabsContent value="house" className="mt-4">
              <Houses classes={classes.data ?? []} />
            </TabsContent>
            <TabsContent value="admission" className="mt-4">
              <BulkAdmission classes={classes.data ?? []} />
            </TabsContent>
            <TabsContent value="sheet" className="mt-4">
              <SheetEdit classes={classes.data ?? []} />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
