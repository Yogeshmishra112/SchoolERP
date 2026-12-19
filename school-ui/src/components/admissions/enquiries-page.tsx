'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CalendarClock, Download, Eye, GraduationCap, MessageSquarePlus, MoreHorizontal, Pencil, Plus, Search, Users, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Detail, DetailLayout, DetailDescription, DetailFooter, DetailHeader, DetailTitle } from '@/components/shared/detail-view'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { NotSpecified } from '@/components/shared/not-specified'
import { PageHeader } from '@/components/shared/page-header'
import { AutoStatusBadge, StatusBadge } from '@/components/shared/status-badge'
import { ApiError, api, errorMessage, type Page } from '@/lib/api/client'
import { localToday } from '@/lib/api/dates'
import {
  ENQUIRY_STATUSES,
  useAdmissionMutations,
  useCounselors,
  useEnquiries,
  useEnquiry,
  useEnquiryStats,
  usePreviousSchools,
  useSchoolClasses,
  type Enquiry,
} from '@/lib/api/admissions'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'

const SOURCES = ['Walk-in', 'Phone', 'Newspaper', 'Hoarding', 'Reference', 'Social media', 'Website']
const open = (e: Pick<Enquiry, 'status'>) => e.status === 'Open' || e.status === 'Follow Up'

/** Admission Process › Enquiry. */
export function EnquiriesPage() {
  const { hasPermission } = useAuth()
  const canManage = hasPermission('admission.manage')
  const canAdmit = canManage && hasPermission('students.edit')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [counselorId, setCounselorId] = useState('')
  const [due, setDue] = useState(false)
  const [page, setPage] = useState(1)
  const { data, isLoading, isError, error, refetch } = useEnquiries({ q, status, counselorId, due, page })
  const stats = useEnquiryStats()
  const counselors = useCounselors()
  const [viewing, setViewing] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [following, setFollowing] = useState<Enquiry | null>(null)
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const reset = () => setPage(1)

  async function exportCsv() {
    try {
      const all = await api.get<Page<Enquiry>>('/enquiries', { q: q || undefined, status: status || undefined, counselorId: counselorId || undefined, due: due || undefined, pageSize: 100, page: 1 })
      const rows = [
        ['Number', 'Date', 'Source', 'Student', 'Class', 'Mobile', 'Father', 'Status', 'FollowUp Date', 'Followups', 'Counselor', 'Previous School'],
        ...all.items.map((e) => [e.enquiryNo, e.enquiryDate, e.source, e.name, e.classLabel, e.mobile, e.fatherName, e.status, e.nextFollowUp, e.followUps, e.counselor, e.previousSchool]),
      ]
      const text = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
      Object.assign(document.createElement('a'), { href: url, download: 'enquiries.csv' }).click()
      URL.revokeObjectURL(url)
      if (all.total > all.items.length) toast.info(`Exported the first ${all.items.length} of ${all.total}. Narrow the filter for the rest.`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const s = stats.data
  return (
    <div className="flex flex-col gap-5">
      <title>Enquiry · SchoolERP</title>
      <PageHeader title="Enquiry" description="Every admission enquiry this session, with its counselor and follow-ups.">
        <Button variant="outline" onClick={() => void exportCsv()}>
          <Download data-icon="inline-start" /> Export
        </Button>
        {canManage ? (
          <Button render={<Link href="/admission-enquiry/enquiry/new" />} nativeButton={false}>
            <Plus data-icon="inline-start" /> Add New
          </Button>
        ) : null}
      </PageHeader>

      {s ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Chip icon={UsersRound} label="Total enquiries" value={s.total} onClick={() => { setStatus(''); setDue(false); reset() }} />
          <Chip icon={Users} label="Open" value={(s.byStatus.Open ?? 0) + (s.byStatus['Follow Up'] ?? 0)} />
          <Chip icon={CalendarClock} label="Follow-ups due" value={s.followUpsDue} warn={s.followUpsDue > 0} onClick={() => { setDue(true); setStatus(''); reset() }} />
          <Chip icon={GraduationCap} label="Converted" value={s.byStatus.Converted ?? 0} onClick={() => { setStatus('Converted'); setDue(false); reset() }} />
          <Chip icon={Users} label="This week" value={s.thisWeek} />
        </div>
      ) : null}

      <Tabs defaultValue="enquiries">
        <TabsList>
          <TabsTrigger value="enquiries">Enquiries</TabsTrigger>
          <TabsTrigger value="form-fee">Form Fee</TabsTrigger>
        </TabsList>
        <TabsContent value="enquiries" className="mt-4">
          <DetailLayout
            list={
              <GlassPanel className="flex flex-col gap-3 p-3 sm:p-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="relative min-w-56 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input aria-label="Search enquiries" className="pl-8" placeholder="Search name / number / mobile / father" value={q} onChange={(e) => { setQ(e.target.value); reset() }} />
                  </div>
                  <NativeSelect aria-label="Status" className="w-36" placeholder="All statuses" options={ENQUIRY_STATUSES} value={status} onChange={(e) => { setStatus(e.target.value); reset() }} />
                  <select
                    aria-label="Counselor"
                    className="h-8 w-44 rounded-lg border border-input bg-transparent px-2.5 text-sm"
                    value={counselorId}
                    onChange={(e) => { setCounselorId(e.target.value); reset() }}
                  >
                    <option value="">All counselors</option>
                    {(counselors.data?.items ?? []).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={due} onCheckedChange={(v) => { setDue(v); reset() }} /> Follow-ups due
                  </label>
                </div>

                {isLoading ? (
                  <Skeleton className="h-96 w-full" />
                ) : isError || !data ? (
                  <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
                ) : !data.items.length ? (
                  <EmptyState icon={UsersRound} title="No enquiries" description={q || status || due || counselorId ? 'Nothing matches these filters.' : 'Add the first enquiry with Add New.'} />
                ) : (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12">Sr.No</TableHead>
                          <TableHead>Source &amp; Date</TableHead>
                          <TableHead>Number</TableHead>
                          <TableHead>Student Info</TableHead>
                          <TableHead>Mobile / WhatsApp</TableHead>
                          <TableHead>Tags</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>FollowUp Date</TableHead>
                          <TableHead className="text-right">Followups</TableHead>
                          <TableHead>Counselor</TableHead>
                          <TableHead className="w-14 text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.items.map((e, i) => {
                          const overdue = open(e) && e.nextFollowUp && e.nextFollowUp <= localToday()
                          return (
                            <TableRow key={e.id} data-state={viewing === e.id ? 'selected' : undefined} className="cursor-pointer" onClick={() => setViewing(e.id)}>
                              <TableCell className="text-muted-foreground tabular-nums">{(data.page - 1) * data.pageSize + i + 1}</TableCell>
                              <TableCell>
                                <div className="font-medium">{e.source ?? '—'}</div>
                                <div className="text-xs text-muted-foreground">{formatDate(e.enquiryDate)}</div>
                              </TableCell>
                              <TableCell className="font-mono text-xs">{e.enquiryNo}</TableCell>
                              <TableCell>
                                <div className="font-medium">{e.name}</div>
                                <div className="text-xs text-muted-foreground">{[e.classLabel, e.gender].filter(Boolean).join(' · ') || '—'}</div>
                              </TableCell>
                              <TableCell>
                                <div className="font-mono text-xs">{e.mobile ?? '—'}</div>
                                <div className="text-xs text-muted-foreground">{(e.details?.whatsapp as string | undefined) ? `WA ${e.details.whatsapp as string}` : (e.fatherName ?? '')}</div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-wrap gap-1">
                                  {e.probability !== null ? <StatusBadge tone={e.probability >= 70 ? 'success' : e.probability >= 50 ? 'info' : 'neutral'}>{e.probability}% likely</StatusBadge> : null}
                                  {e.formNumber ? <StatusBadge tone="neutral">Form {e.formNumber}</StatusBadge> : null}
                                </div>
                              </TableCell>
                              <TableCell>
                                <AutoStatusBadge value={e.status} />
                              </TableCell>
                              <TableCell className={overdue ? 'font-medium text-amber-600 dark:text-amber-400' : ''}>{e.nextFollowUp ? formatDate(e.nextFollowUp) : '—'}</TableCell>
                              <TableCell className="text-right tabular-nums">{e.followUps}</TableCell>
                              <TableCell>{e.counselor ?? <span className="text-muted-foreground">Not assigned</span>}</TableCell>
                              <TableCell className="text-right" onClick={(ev) => ev.stopPropagation()}>
                                <DropdownMenu>
                                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${e.name}`} />}>
                                    <MoreHorizontal />
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-52">
                                    <DropdownMenuItem onClick={() => setViewing(e.id)}>
                                      <Eye /> View
                                    </DropdownMenuItem>
                                    {canManage && e.status !== 'Converted' ? (
                                      <DropdownMenuItem onClick={() => setEditing(e.id)}>
                                        <Pencil /> Edit
                                      </DropdownMenuItem>
                                    ) : null}
                                    {canManage && open(e) ? (
                                      <DropdownMenuItem onClick={() => setFollowing(e)}>
                                        <MessageSquarePlus /> Add follow-up
                                      </DropdownMenuItem>
                                    ) : null}
                                    {canAdmit && open(e) ? (
                                      <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem render={<Link href={`/student-management/students/create-student?enquiry=${e.id}`} />}>
                                          <GraduationCap /> Convert to admission
                                        </DropdownMenuItem>
                                      </>
                                    ) : null}
                                    {e.studentId ? (
                                      <DropdownMenuItem render={<Link href={`/student-management/students/${e.studentId}`} />}>
                                        <GraduationCap /> Open student
                                      </DropdownMenuItem>
                                    ) : null}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                    <div className="flex items-center justify-end gap-2 text-sm">
                      <span className="text-muted-foreground">
                        Page {page} of {pages} · {data.total} enquiries
                      </span>
                      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                        Previous
                      </Button>
                      <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                        Next
                      </Button>
                    </div>
                  </>
                )}
              </GlassPanel>
            }
            detail={viewing ? (
                <EnquiryView
                  key={viewing}
                  id={viewing}
                  canManage={canManage}
                  canAdmit={canAdmit}
                  onClose={() => setViewing(null)}
                  onEdit={() => { setEditing(viewing); setViewing(null) }}
                />
              ) : null}
          />
        </TabsContent>
        <TabsContent value="form-fee" className="mt-4">
          <NotSpecified>
            The Form Fee tab exists on the enquiry page, but its contents were not described in the reference walk. Form fee amounts per class are set in Admission Process › Form Fee
            Structure.
          </NotSpecified>
        </TabsContent>
      </Tabs>

      {editing ? <EnquiryEdit id={editing} onClose={() => setEditing(null)} /> : null}
      {following ? <FollowUpDialog enquiry={following} onClose={() => setFollowing(null)} /> : null}
    </div>
  )
}

function Chip({ icon: Icon, label, value, warn, onClick }: { icon: typeof Users; label: string; value: number; warn?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className={`text-lg font-semibold tabular-nums ${warn ? 'text-amber-600 dark:text-amber-400' : ''}`}>{value}</p>
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className="rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-left transition-colors hover:bg-muted/60">
      {body}
    </button>
  ) : (
    <div className="rounded-xl border border-border/70 bg-card/60 px-3 py-2">{body}</div>
  )
}

// ---- view ---------------------------------------------------------------------------------------

function EnquiryView({ id, canManage, canAdmit, onClose, onEdit }: { id: string; canManage: boolean; canAdmit: boolean; onClose: () => void; onEdit: () => void }) {
  const { data: e, isLoading, isError, error } = useEnquiry(id)
  const [adding, setAdding] = useState(false)
  const d = (e?.details ?? {}) as Record<string, string | undefined>
  return (
    <>
      <Detail onClose={onClose} className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        {isLoading ? (
          <Skeleton className="h-80 w-full" />
        ) : isError || !e ? (
          <ErrorState description={errorMessage(error)} />
        ) : (
          <>
            <DetailHeader>
              <DetailTitle className="flex flex-wrap items-center gap-2">
                {e.name} <span className="font-mono text-sm font-normal text-muted-foreground">{e.enquiryNo}</span> <AutoStatusBadge value={e.status} />
              </DetailTitle>
              <DetailDescription>
                {e.classLabel || 'No class'} · enquired {formatDate(e.enquiryDate)}
                {e.source ? ` · ${e.source}` : ''}
                {e.convertedOn ? ` · converted ${formatDate(e.convertedOn)}` : ''}
              </DetailDescription>
            </DetailHeader>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <Item label="Counselor" value={e.counselor ?? 'Not assigned'} />
              <Item label="Next follow-up" value={e.nextFollowUp ? formatDate(e.nextFollowUp) : '—'} />
              <Item label="Probability" value={e.probability !== null ? `${e.probability}%` : '—'} />
              <Item label="Mobile" value={e.mobile ?? '—'} />
              <Item label="WhatsApp" value={d.whatsapp ?? '—'} />
              <Item label="Email" value={e.email ?? '—'} />
              <Item label="Father" value={[e.fatherName, d.fatherMobile].filter(Boolean).join(' · ') || '—'} />
              <Item label="Mother" value={[e.motherName, d.motherMobile].filter(Boolean).join(' · ') || '—'} />
              <Item label="Gender / Category" value={[e.gender, e.category].filter(Boolean).join(' · ') || '—'} />
              <Item label="Previous school" value={e.previousSchool ?? '—'} />
              <Item label="Previous class" value={e.previousClass ?? '—'} />
              <Item label="Form number" value={e.formNumber ?? '—'} />
              <Item label="Address" value={[d.address, d.district, d.state].filter(Boolean).join(', ') || '—'} />
            </dl>
            {e.remarks ? <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm">{e.remarks}</p> : null}

            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Follow-ups ({e.history.length})</h3>
              {canManage && open(e) && !adding ? (
                <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
                  <MessageSquarePlus data-icon="inline-start" /> Add follow-up
                </Button>
              ) : null}
            </div>
            {adding ? <FollowUpForm enquiry={e} onDone={() => setAdding(false)} /> : null}
            {e.history.length ? (
              <ol className="flex flex-col gap-2">
                {e.history.map((h) => (
                  <li key={h.id} className="rounded-lg border border-border/70 px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{formatDate(h.followUpDate)}</span>
                      <span className="text-xs text-muted-foreground">
                        {h.outcome === 'Closed' ? 'Closed' : `Next: ${formatDate(h.nextFollowUp)}`}
                        {h.by ? ` · by ${h.by}` : ''}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{h.note}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">No follow-ups yet.</p>
            )}

            <DetailFooter>
              {canManage && e.status !== 'Converted' ? (
                <Button variant="outline" onClick={onEdit}>
                  <Pencil data-icon="inline-start" /> Edit
                </Button>
              ) : null}
              {canAdmit && open(e) ? (
                <Button render={<Link href={`/student-management/students/create-student?enquiry=${e.id}`} />} nativeButton={false}>
                  <GraduationCap data-icon="inline-start" /> Convert to admission
                </Button>
              ) : null}
              {e.studentId ? (
                <Button render={<Link href={`/student-management/students/${e.studentId}`} />} nativeButton={false}>
                  <GraduationCap data-icon="inline-start" /> Open student
                </Button>
              ) : null}
            </DetailFooter>
          </>
        )}
      </Detail>
    </>
  )
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium">{value}</dd>
    </div>
  )
}

// ---- follow-up ----------------------------------------------------------------------------------

function FollowUpDialog({ enquiry, onClose }: { enquiry: Enquiry; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add follow-up · {enquiry.name}</DialogTitle>
          <DialogDescription>
            {enquiry.enquiryNo} · {enquiry.classLabel || 'No class'} · {enquiry.mobile ?? 'no mobile'}
          </DialogDescription>
        </DialogHeader>
        <FollowUpForm enquiry={enquiry} onDone={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function FollowUpForm({ enquiry, onDone }: { enquiry: Pick<Enquiry, 'id' | 'enquiryDate'>; onDone: () => void }) {
  const { addFollowUp } = useAdmissionMutations()
  const today = localToday()
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [outcome, setOutcome] = useState<'Follow Up' | 'Closed'>('Follow Up')
  const [next, setNext] = useState('')
  const valid = note.trim().length >= 2 && !!date && date <= today && date >= enquiry.enquiryDate && (outcome === 'Closed' || (!!next && next >= date))

  async function save() {
    try {
      await addFollowUp.mutateAsync({ id: enquiry.id, followUpDate: date, note: note.trim(), outcome, nextFollowUp: outcome === 'Closed' ? null : next })
      toast.success(outcome === 'Closed' ? 'Follow-up saved. The enquiry is closed.' : `Follow-up saved. Next call on ${formatDate(next)}.`)
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="grid gap-3 rounded-xl border border-border/70 p-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fu-date">Date</Label>
          <Input id="fu-date" type="date" min={enquiry.enquiryDate} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fu-outcome">Outcome</Label>
          <select id="fu-outcome" className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm" value={outcome} onChange={(e) => setOutcome(e.target.value as 'Follow Up' | 'Closed')}>
            <option value="Follow Up">Call again</option>
            <option value="Closed">Close the enquiry (not joining)</option>
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="fu-note">
          What happened <span className="text-destructive">*</span>
        </Label>
        <Textarea id="fu-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Father will visit on Saturday with documents" />
      </div>
      {outcome === 'Follow Up' ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fu-next">
            Next follow-up <span className="text-destructive">*</span>
          </Label>
          <Input id="fu-next" type="date" min={date} value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={() => void save()} disabled={!valid || addFollowUp.isPending}>
          Save follow-up
        </Button>
      </div>
    </div>
  )
}

// ---- edit ---------------------------------------------------------------------------------------

function EnquiryEdit({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: e, isLoading, isError, error, refetch } = useEnquiry(id)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit enquiry {e ? `· ${e.enquiryNo}` : ''}</DialogTitle>
          <DialogDescription>Status moves with follow-ups; a converted enquiry cannot be edited.</DialogDescription>
        </DialogHeader>
        {isError ? <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} /> : isLoading || !e ? <Skeleton className="h-80 w-full" /> : <EditForm key={e.id} e={e} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function EditForm({ e, onClose }: { e: Enquiry; onClose: () => void }) {
  const { updateEnquiry } = useAdmissionMutations()
  const classes = useSchoolClasses()
  const counselors = useCounselors()
  const schools = usePreviousSchools()
  const [v, setV] = useState({
    firstName: e.firstName,
    middleName: e.middleName ?? '',
    lastName: e.lastName ?? '',
    classId: e.classId ?? '',
    mobile: e.mobile ?? '',
    fatherName: e.fatherName ?? '',
    motherName: e.motherName ?? '',
    source: e.source ?? '',
    formNumber: e.formNumber ?? '',
    nextFollowUp: e.nextFollowUp ?? '',
    probability: e.probability === null ? '' : String(e.probability),
    counselorId: e.counselorId ?? '',
    previousSchoolId: e.previousSchoolId ?? '',
    previousClassId: e.previousClassId ?? '',
    remarks: e.remarks ?? '',
  })
  const [invalid, setInvalid] = useState<string[]>([])
  const set = (k: keyof typeof v) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: ev.target.value })
  const sel = 'h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm'

  async function save() {
    try {
      await updateEnquiry.mutateAsync({
        id: e.id,
        firstName: v.firstName.trim(),
        middleName: v.middleName,
        lastName: v.lastName,
        classId: v.classId || null,
        mobile: v.mobile,
        fatherName: v.fatherName,
        motherName: v.motherName,
        source: v.source,
        formNumber: v.formNumber,
        nextFollowUp: v.nextFollowUp || null,
        probability: v.probability === '' ? null : Number(v.probability),
        counselorId: v.counselorId || null,
        previousSchoolId: v.previousSchoolId || null,
        previousClassId: v.previousClassId || null,
        remarks: v.remarks,
      })
      toast.success(`${e.enquiryNo} saved.`)
      onClose()
    } catch (err) {
      if (err instanceof ApiError) setInvalid(err.details.map((d) => d.path ?? ''))
      toast.error(errorMessage(err))
    }
  }

  const f = (k: keyof typeof v, label: string, input: React.ReactNode, required = false) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`ed-${k}`} className={invalid.includes(k) ? 'text-destructive' : ''}>
        {label} {required ? <span className="text-destructive">*</span> : null}
      </Label>
      {input}
    </div>
  )

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {f('firstName', 'First name', <Input id="ed-firstName" maxLength={60} value={v.firstName} onChange={set('firstName')} />, true)}
        {f('middleName', 'Middle name', <Input id="ed-middleName" maxLength={60} value={v.middleName} onChange={set('middleName')} />)}
        {f('lastName', 'Last name', <Input id="ed-lastName" maxLength={60} value={v.lastName} onChange={set('lastName')} />)}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {f(
          'classId',
          'Class stream',
          <select id="ed-classId" className={sel} value={v.classId} onChange={set('classId')}>
            <option value="">—</option>
            {(classes.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>,
        )}
        {f('mobile', 'Mobile', <Input id="ed-mobile" inputMode="numeric" maxLength={10} value={v.mobile} onChange={set('mobile')} />)}
        {f('source', 'Source', <><Input id="ed-source" list="ed-sources" maxLength={40} value={v.source} onChange={set('source')} /><datalist id="ed-sources">{SOURCES.map((s) => <option key={s} value={s} />)}</datalist></>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {f('fatherName', "Father's name", <Input id="ed-fatherName" maxLength={120} value={v.fatherName} onChange={set('fatherName')} />)}
        {f('motherName', "Mother's name", <Input id="ed-motherName" maxLength={120} value={v.motherName} onChange={set('motherName')} />)}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {f(
          'counselorId',
          'Counselor',
          <select id="ed-counselorId" className={sel} value={v.counselorId} onChange={set('counselorId')}>
            <option value="">Not assigned</option>
            {(counselors.data?.items ?? []).filter((c) => c.active || c.id === v.counselorId).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>,
        )}
        {f('nextFollowUp', 'Next follow-up', <Input id="ed-nextFollowUp" type="date" min={e.enquiryDate} value={v.nextFollowUp} onChange={set('nextFollowUp')} />)}
        {f('probability', 'Probability (%)', <Input id="ed-probability" type="number" min={0} max={100} value={v.probability} onChange={set('probability')} />)}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {f(
          'previousSchoolId',
          'Previous school',
          <select id="ed-previousSchoolId" className={sel} value={v.previousSchoolId} onChange={set('previousSchoolId')}>
            <option value="">—</option>
            {(schools.data?.items ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>,
        )}
        {f(
          'previousClassId',
          'Previous class',
          <select id="ed-previousClassId" className={sel} value={v.previousClassId} onChange={set('previousClassId')}>
            <option value="">—</option>
            {(classes.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>,
        )}
        {f('formNumber', 'Form number', <Input id="ed-formNumber" maxLength={40} value={v.formNumber} onChange={set('formNumber')} />)}
      </div>
      {f('remarks', 'Remarks', <Textarea id="ed-remarks" rows={2} maxLength={1000} value={v.remarks} onChange={set('remarks')} />)}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => void save()} disabled={!v.firstName.trim() || updateEnquiry.isPending}>
          Save
        </Button>
      </DialogFooter>
    </div>
  )
}
