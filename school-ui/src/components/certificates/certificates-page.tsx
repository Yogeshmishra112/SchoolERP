'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { FilePlus2, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { DataGrid } from '@/components/screens/data-grid'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { ApiError, api, errorMessage, type Page } from '@/lib/api/client'
import { CERTIFICATE_TITLE, listCertificates, useCertificateMutations, type CertificateType } from '@/lib/api/certificates'
import { useApiScope } from '@/lib/api/scope'
import { useStudentDues, type ApiStudent } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { formatINR } from '@/lib/format'
import type { ColumnSpec, RowSource } from '@/lib/screens/types'

const today = () => new Date().toLocaleDateString('en-CA')

const LEAVING_REASONS = ["Parent's request", 'Passed out (completed the last class)', 'Family moved / parent transferred', 'Admission in another school', 'Other']
const CONDUCT = ['Good', 'Very Good', 'Excellent', 'Satisfactory']
const RESULTS = ['Passed', 'Failed', 'Compartment', 'Appeared, result awaited', 'Did not appear', 'Not applicable (left mid-session)']

function source(params: Record<string, string>, key: string): RowSource {
  return {
    key: `certificates-${key}`,
    sorts: { certNo: 'certNo', issueDate: 'issueDate' },
    load: async (q) => {
      const page = await listCertificates({ ...params, ...q.filters, q: q.q || undefined, page: q.page, pageSize: q.pageSize, sort: q.sort, order: q.sort ? q.order : undefined })
      return {
        rows: page.items.map((c) => ({
          id: c.id,
          certNo: c.certNo,
          type: c.type === 'TC' ? 'Transfer' : c.type,
          studentName: { title: c.studentName, sub: c.admissionNo ?? '' },
          classInfo: c.classLabel ?? '—',
          session: c.session,
          issueDate: c.issueDate,
          reason: String(c.details.reason ?? c.details.purpose ?? c.details.conduct ?? '—'),
          dues: Number(c.details.duesAtIssue ?? 0),
          status: c.status,
        })),
        total: page.total,
      }
    },
    filters: async () => [{ key: 'status', label: 'Status', options: ['Issued', 'Cancelled'] }],
  }
}

const VIEW = '/student-management/certificate/{id}'
const columns = (extra: ColumnSpec[]): ColumnSpec[] => [
  { key: 'certNo', header: 'Certificate No', kind: 'mono' },
  { key: 'studentName', header: 'Student', kind: 'stacked' },
  { key: 'classInfo', header: 'Class' },
  ...extra,
  { key: 'issueDate', header: 'Issued on', kind: 'date' },
  { key: 'status', header: 'Status', kind: 'status' },
  { key: 'actions', header: '', kind: 'actions', actions: [{ label: 'View / Print', href: VIEW }] },
]

/** Search any student of this session (all statuses), for issuing a certificate. */
function StudentPicker({ value, onPick }: { value: ApiStudent | null; onPick: (s: ApiStudent | null) => void }) {
  const [q, setQ] = useState('')
  const { scope, enabled } = useApiScope()
  const term = q.trim()
  const found = useQuery({
    queryKey: [...scope, 'cert-student-search', term],
    queryFn: () => api.get<Page<ApiStudent>>('/students', { q: term, pageSize: 8 }),
    enabled: enabled && term.length >= 2 && !value,
  })
  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border p-2.5 text-sm">
        <span>
          <span className="font-medium">{value.name}</span>
          <span className="block text-xs text-muted-foreground">
            {value.admissionNo} · {value.classLabel} · Father {value.fatherName || '—'}
          </span>
        </span>
        <div className="flex items-center gap-2">
          {value.status !== 'Active' ? <StatusBadge tone="warning">{value.status}</StatusBadge> : null}
          <Button variant="ghost" size="sm" onClick={() => onPick(null)}>
            Change
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div className="grid gap-1.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input autoFocus className="pl-8" placeholder="Name, admission no, father or mobile" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {(found.data?.items ?? []).map((s) => (
        <button key={s.id} type="button" className="rounded-md border px-2.5 py-1.5 text-left text-sm hover:bg-muted" onClick={() => onPick(s)}>
          <span className="font-medium">{s.name}</span>{' '}
          <span className="text-xs text-muted-foreground">
            {s.admissionNo} · {s.classLabel} · {s.status}
          </span>
        </button>
      ))}
      {term.length >= 2 && found.data && !found.data.items.length ? <p className="text-xs text-muted-foreground">No student matches.</p> : null}
    </div>
  )
}

function Field({ label, children, span }: { label: string; children: React.ReactNode; span?: boolean }) {
  return (
    <div className={`grid gap-1.5 ${span ? 'sm:col-span-2' : ''}`}>
      <Label>{label}</Label>
      {children}
    </div>
  )
}

function IssueDialog({ types, open, onOpenChange }: { types: CertificateType[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter()
  const { issue } = useCertificateMutations()
  const [type, setType] = useState<CertificateType>(types[0]!)
  const [student, setStudent] = useState<ApiStudent | null>(null)
  const [issueDate, setIssueDate] = useState(today())
  const [d, setD] = useState<Record<string, string>>({ leavingDate: today(), reason: LEAVING_REASONS[0]!, conduct: 'Good', result: RESULTS[0]!, purpose: '' })
  const [allowDues, setAllowDues] = useState(false)
  const dues = useStudentDues(type === 'TC' ? (student?.id ?? null) : null)
  const due = dues.data?.dueTillToday ?? 0
  const set = (k: string) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value }))

  const details = (): Record<string, string> => {
    const pick = (keys: string[]) => Object.fromEntries(keys.filter((k) => d[k]?.trim()).map((k) => [k, d[k]!.trim()]))
    if (type === 'TC') return pick(['leavingDate', 'reason', 'conduct', 'result', 'promotedTo', 'workingDays', 'daysPresent', 'remarks'])
    if (type === 'Character') return pick(['conduct', 'remarks'])
    return pick(['purpose'])
  }

  /** Fills the TC's result and attendance from the exam results and registers; the office can still change them. */
  async function prefill(s: ApiStudent | null) {
    if (!s) return
    try {
      const card = await api.get<{ attendance: { present: number; total: number }; final: { result: string } | null }>(`/exams/report-card/${s.id}`)
      const result = { Pass: 'Passed', Fail: 'Failed', Compartment: 'Compartment', Pending: 'Appeared, result awaited' }[card.final?.result ?? '']
      setD((x) => ({
        ...x,
        ...(result ? { result } : {}),
        ...(card.attendance.total ? { workingDays: String(card.attendance.total), daysPresent: String(card.attendance.present) } : {}),
      }))
    } catch {
      // No exams or attendance yet: the office fills these in.
    }
  }

  async function submit() {
    if (!student) return
    try {
      const c = await issue.mutateAsync({ type, studentId: student.id, issueDate, details: details(), allowDues })
      toast.success(`${CERTIFICATE_TITLE[type]} ${c.certNo} issued${type === 'TC' ? `; ${student.name} is marked as left` : ''}.`)
      onOpenChange(false)
      router.push(`/student-management/certificate/${c.id}`)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{types.length === 1 ? `Issue ${CERTIFICATE_TITLE[type]}` : 'Issue certificate'}</DialogTitle>
          <DialogDescription>
            {type === 'TC'
              ? 'Details print from the student record. The student is marked as left; cancelling the TC later brings them back.'
              : 'Details print from the student record. Each certificate gets its own number in the register.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {types.length > 1 ? (
            <Field label="Certificate">
              <NativeSelect options={types.map((t) => CERTIFICATE_TITLE[t])} value={CERTIFICATE_TITLE[type]} onChange={(e) => setType(types.find((t) => CERTIFICATE_TITLE[t] === e.target.value)!)} />
            </Field>
          ) : null}
          <Field label="Date of issue">
            <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          </Field>
          <Field label="Student" span>
            <StudentPicker value={student} onPick={(s) => (setStudent(s), setAllowDues(false), void prefill(s))} />
          </Field>
          {type === 'TC' ? (
            <>
              <Field label="Date of leaving">
                <Input type="date" value={d.leavingDate} onChange={set('leavingDate')} />
              </Field>
              <Field label="Reason for leaving">
                <NativeSelect options={LEAVING_REASONS} value={d.reason} onChange={set('reason')} />
              </Field>
              <Field label="Last exam result">
                <NativeSelect options={RESULTS} value={d.result} onChange={set('result')} />
              </Field>
              <Field label="Qualified for promotion to">
                <Input placeholder="e.g. Class 6 (optional)" value={d.promotedTo ?? ''} onChange={set('promotedTo')} />
              </Field>
              <Field label="Working days in session">
                <Input inputMode="numeric" placeholder="optional" value={d.workingDays ?? ''} onChange={set('workingDays')} />
              </Field>
              <Field label="Days present">
                <Input inputMode="numeric" placeholder="optional" value={d.daysPresent ?? ''} onChange={set('daysPresent')} />
              </Field>
            </>
          ) : null}
          {type === 'TC' || type === 'Character' ? (
            <Field label="General conduct">
              <NativeSelect options={CONDUCT} value={d.conduct} onChange={set('conduct')} />
            </Field>
          ) : null}
          {type === 'Bonafide' || type === 'Fee' ? (
            <Field label="Purpose (printed)" span>
              <Input placeholder="e.g. bank account opening, scholarship, passport" value={d.purpose} onChange={set('purpose')} />
            </Field>
          ) : null}
          {type === 'TC' || type === 'Character' ? (
            <Field label="Remarks" span>
              <Textarea rows={2} value={d.remarks ?? ''} onChange={set('remarks')} />
            </Field>
          ) : null}
          {type === 'TC' && student ? (
            <div className={`rounded-md border p-3 text-sm sm:col-span-2 ${due > 0 ? 'border-amber-500/50 bg-amber-500/5' : ''}`}>
              {dues.isLoading ? (
                'Checking fees…'
              ) : dues.isError ? (
                <span className="text-destructive">Could not check the fees, so the TC cannot be issued yet. {errorMessage(dues.error)}</span>
              ) : due > 0 ? (
                <>
                  <p>
                    <b>{formatINR(due)}</b> is due till today. Collect it first (Fee Management › Collect Fee), or issue with dues: the amount is noted in the register.
                  </p>
                  <label className="mt-2 flex items-center gap-2">
                    <Checkbox checked={allowDues} onCheckedChange={(v) => setAllowDues(!!v)} /> Issue with dues
                  </label>
                </>
              ) : (
                'No fees are due. The TC can be issued.'
              )}
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button disabled={!student || issue.isPending || (type === 'TC' && (dues.isLoading || dues.isError || (due > 0 && !allowDues)))} onClick={() => void submit()}>
            <FilePlus2 /> Issue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function OfflineDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { offline } = useCertificateMutations()
  const [v, setV] = useState<Record<string, string>>({ issueDate: today() })
  const set = (k: string) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }))
  async function submit() {
    try {
      const details = Object.fromEntries(['fatherName', 'leavingDate', 'reason', 'remarks'].filter((k) => v[k]?.trim()).map((k) => [k, v[k]!.trim()]))
      const c = await offline.mutateAsync({ certNo: v.certNo, issueDate: v.issueDate, studentName: v.studentName, admissionNo: v.admissionNo, classLabel: v.classLabel, details })
      toast.success(`TC ${c.certNo} added to the register.`)
      setV({ issueDate: today() })
      onOpenChange(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add offline TC</DialogTitle>
          <DialogDescription>For a TC written on paper before the school used this system, so the register is complete. Use the number printed on that paper.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="TC number *">
            <Input value={v.certNo ?? ''} onChange={set('certNo')} />
          </Field>
          <Field label="Date of issue *">
            <Input type="date" value={v.issueDate ?? ''} onChange={set('issueDate')} />
          </Field>
          <Field label="Student name *">
            <Input value={v.studentName ?? ''} onChange={set('studentName')} />
          </Field>
          <Field label="Father's name">
            <Input value={v.fatherName ?? ''} onChange={set('fatherName')} />
          </Field>
          <Field label="Admission no">
            <Input value={v.admissionNo ?? ''} onChange={set('admissionNo')} />
          </Field>
          <Field label="Class last studied">
            <Input value={v.classLabel ?? ''} onChange={set('classLabel')} />
          </Field>
          <Field label="Date of leaving">
            <Input type="date" value={v.leavingDate ?? ''} onChange={set('leavingDate')} />
          </Field>
          <Field label="Reason for leaving">
            <Input value={v.reason ?? ''} onChange={set('reason')} />
          </Field>
          <Field label="Remarks" span>
            <Textarea rows={2} value={v.remarks ?? ''} onChange={set('remarks')} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button disabled={!v.certNo?.trim() || !v.studentName?.trim() || !v.issueDate || offline.isPending} onClick={() => void submit()}>
            <Plus /> Add to register
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const TC_ISSUED = source({ type: 'TC', source: 'Issued' }, 'tc')
const TC_OFFLINE = source({ type: 'TC', source: 'Offline' }, 'tc-offline')
const MISC: Record<string, RowSource> = {
  Bonafide: source({ type: 'Bonafide' }, 'bonafide'),
  Character: source({ type: 'Character' }, 'character'),
  Fee: source({ type: 'Fee' }, 'fee'),
}

/** Student Management › Transfer Certificate. */
export function TransferCertificatePage() {
  const router = useRouter()
  const params = useSearchParams()
  const tab = params.get('tab') ?? 'issued'
  const { hasPermission } = useAuth()
  const [issuing, setIssuing] = useState(false)
  const [adding, setAdding] = useState(false)
  const canEdit = hasPermission('students.tc')
  return (
    <div className="grid gap-5">
      <PageHeader title="Transfer Certificate" description="Issue and print TCs, keep paper TCs in the same register. A TC marks the student as left.">
        {canEdit ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setAdding(true)}>
              <Plus /> Add offline TC
            </Button>
            <Button onClick={() => setIssuing(true)}>
              <FilePlus2 /> Issue TC
            </Button>
          </div>
        ) : null}
      </PageHeader>
      <Tabs value={tab} onValueChange={(v) => router.replace(`?tab=${v}`, { scroll: false })}>
        <TabsList>
          <TabsTrigger value="issued">Transfer Certificate</TabsTrigger>
          <TabsTrigger value="offline">Offline TC</TabsTrigger>
        </TabsList>
        <TabsContent value="issued" className="mt-4">
          <DataGrid
            columns={columns([
              { key: 'session', header: 'Session' },
              { key: 'reason', header: 'Reason' },
              { key: 'dues', header: 'Dues at issue', kind: 'money', hidden: true },
            ])}
            rows={[]}
            source={TC_ISSUED}
            rowHref={VIEW}
            searchPlaceholder="Search name / TC no / admission no"
            emptyTitle="No TC issued yet"
            exportName="transfer-certificates"
          />
        </TabsContent>
        <TabsContent value="offline" className="mt-4">
          <DataGrid
            columns={columns([{ key: 'reason', header: 'Reason' }])}
            rows={[]}
            source={TC_OFFLINE}
            rowHref={VIEW}
            searchPlaceholder="Search name / TC no"
            emptyTitle="No offline TC added"
            emptyText="Add TCs that were written on paper before, so one register holds them all."
            exportName="offline-tc"
          />
        </TabsContent>
      </Tabs>
      {issuing ? <IssueDialog types={['TC']} open onOpenChange={setIssuing} /> : null}
      {adding ? <OfflineDialog open onOpenChange={setAdding} /> : null}
    </div>
  )
}

/** Student Management › Misc. Certificate: Bonafide, Character and Fee certificates. */
export function MiscCertificatePage() {
  const router = useRouter()
  const params = useSearchParams()
  const tab = params.get('tab') ?? 'Bonafide'
  const { hasPermission } = useAuth()
  const [issuing, setIssuing] = useState(false)
  const type = (['Bonafide', 'Character', 'Fee'].includes(tab) ? tab : 'Bonafide') as CertificateType
  return (
    <div className="grid gap-5">
      <PageHeader title="Misc. Certificate" description="Bonafide, character and fee certificates from the student record, numbered and printed with the principal's signature.">
        {hasPermission('students.certificate') ? (
          <Button onClick={() => setIssuing(true)}>
            <FilePlus2 /> Issue {CERTIFICATE_TITLE[type]}
          </Button>
        ) : null}
      </PageHeader>
      <Tabs value={type} onValueChange={(v) => router.replace(`?tab=${v}`, { scroll: false })}>
        <TabsList>
          <TabsTrigger value="Bonafide">Bonafide</TabsTrigger>
          <TabsTrigger value="Character">Character</TabsTrigger>
          <TabsTrigger value="Fee">Fee</TabsTrigger>
        </TabsList>
        {(['Bonafide', 'Character', 'Fee'] as const).map((t) => (
          <TabsContent key={t} value={t} className="mt-4">
            <DataGrid
              columns={columns([{ key: 'session', header: 'Session' }, { key: 'reason', header: t === 'Character' ? 'Conduct' : 'Purpose' }])}
              rows={[]}
              source={MISC[t]}
              rowHref={VIEW}
              searchPlaceholder="Search name / certificate no"
              emptyTitle={`No ${CERTIFICATE_TITLE[t].toLowerCase()} issued yet`}
              exportName={`${t.toLowerCase()}-certificates`}
            />
          </TabsContent>
        ))}
      </Tabs>
      {issuing ? <IssueDialog key={type} types={[type]} open onOpenChange={setIssuing} /> : null}
    </div>
  )
}
