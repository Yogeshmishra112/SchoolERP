'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, BadgeCheck, BookOpenCheck, IdCard, IndianRupee, Lock, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { isRecordId, NO_SUCH_RECORD } from '@/lib/api/ids'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StatusBadge } from '@/components/shared/status-badge'
import { DataGrid } from '@/components/screens/data-grid'
import { useStudentAttendance } from '@/lib/api/attendance'
import { errorMessage } from '@/lib/api/client'
import { monthLabel, useStudent, useStudentDues, useStudentReceipts, useUpdateStudent, type ApiStudent, type DueLine } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'
import { BLOCKS, EditBlockDialog } from '@/components/profiles/student-edit'
import { PhotoControls, StudentPhoto } from '@/components/students/student-photo'
import { ProfileReportCard } from '@/components/exams/profile-report-card'
import { StudentComplaints } from '@/components/complaints/complaints'
import { IdCardDialog } from '@/components/students/id-card-dialog'
import { AdvanceCredit } from '@/components/fees/advance-credit'
import { useStudentHistory } from '@/lib/api/student-profile'
import { profileCompleteness } from '@/lib/students/completeness'
import type { ColumnSpec, Row } from '@/lib/screens/types'

type Info = [label: string, value: string | number | null | undefined]

function InfoBlock({ title, items, verified, onEdit, children }: { title: string; items: Info[]; verified?: boolean; onEdit?: () => void; children?: React.ReactNode }) {
  return (
    <GlassPanel className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <div className="flex items-center gap-1">
          {verified === undefined ? null : <StatusBadge tone={verified ? 'success' : 'warning'}>{verified ? 'Verified' : 'Unverified'}</StatusBadge>}
          {onEdit ? (
            <Button size="icon-sm" variant="ghost" aria-label={`Edit ${title}`} onClick={onEdit}>
              <Pencil />
            </Button>
          ) : null}
        </div>
      </div>
      {children}
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {items.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="truncate text-sm font-medium">{value === null || value === undefined || value === '' ? '—' : value}</dd>
          </div>
        ))}
      </dl>
    </GlassPanel>
  )
}

const ledgerColumns: ColumnSpec[] = [
  { key: 'month', header: 'Month', kind: 'strong' },
  { key: 'label', header: 'Fee' },
  { key: 'amount', header: 'Amount', kind: 'money' },
  { key: 'fine', header: 'Fine', kind: 'money' },
  { key: 'discount', header: 'Discount', kind: 'money' },
  { key: 'paid', header: 'Paid', kind: 'money' },
  { key: 'due', header: 'Balance', kind: 'money' },
  { key: 'status', header: 'Status', kind: 'status' },
]

const ledgerRows = (lines: DueLine[]): Row[] =>
  lines.map((l) => ({
    id: `${l.structureId}|${l.month ?? ''}`,
    month: monthLabel(l.month),
    label: l.label,
    amount: l.amount,
    fine: l.fine,
    discount: l.discount,
    paid: l.paid,
    due: l.due,
    status: l.due <= 0 ? 'Paid' : l.paid > 0 ? 'Partial' : 'Due',
  }))

/** Last month of the session the student is in, so the ledger lists the whole year, not only what is due. */
const sessionEnd = (sessions: Array<{ id: string; endDate?: string }>, sessionId: string | null) => sessions.find((s) => s.id === sessionId)?.endDate?.slice(0, 7)

/** "Oct 2026 – Dec 2026 ₹500 · from Jan 2027 ₹600" (periods saved before months were tracked read "Whole session"). */
function transportHistory(periods: ApiStudent['transportPeriods'] | undefined) {
  if (!periods?.length) return '—'
  return periods
    .map((p) => {
      const start = p.from === '0000-01' ? 'Session start' : monthLabel(p.from)
      return p.until ? `${start} – ${monthLabel(p.until)} ${formatINR(p.fee)}` : `${p.from === '0000-01' ? 'Whole session' : `From ${start}`} ${formatINR(p.fee)}`
    })
    .join(' · ')
}

export function StudentProfile({ id }: { id: string }) {
  const real = isRecordId(id)
  const { data: s, isLoading, isError, error, refetch } = useStudent(real ? id : '')

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    )
  }
  if (isError || !s) {
    return (
      <GlassPanel>
        <ErrorState title="Student not found" description={real ? errorMessage(error) : NO_SUCH_RECORD} onRetry={real ? () => void refetch() : undefined} />
        <div className="flex justify-center pb-6">
          <Button variant="ghost" render={<Link href="/student-management/students" />} nativeButton={false}>
            <ArrowLeft data-icon="inline-start" /> Students
          </Button>
        </div>
      </GlassPanel>
    )
  }
  return <Profile s={s} />
}

function Profile({ s }: { s: ApiStudent }) {
  const { hasPermission, sessions, sessionId } = useAuth()
  const canFees = hasPermission('fees.view')
  const canAttendance = hasPermission('attendance.view')
  const [ledgerOpen, setLedgerOpen] = useState(false)
  const [idCardOpen, setIdCardOpen] = useState(false)
  const canEdit = hasPermission('students.edit')
  const [editing, setEditing] = useState<keyof typeof BLOCKS | null>(null)
  const edit = (id: keyof typeof BLOCKS) => (canEdit ? () => setEditing(id) : undefined)
  const history = useStudentHistory(s.id)
  const p = s.parents ?? {}
  const completeness = profileCompleteness(s)
  const update = useUpdateStudent(s.id)
  const dues = useStudentDues(canFees ? s.id : null)
  const year = useStudentDues(canFees ? s.id : null, sessionEnd(sessions, sessionId))
  const receipts = useStudentReceipts(s.id, canFees)
  const attendance = useStudentAttendance(canAttendance ? s.id : null)
  const address = s.addressDetail ?? {}

  const currentSession = sessions.find((x) => x.id === sessionId)
  const midSession = !!currentSession?.startDate && s.admissionDate.slice(0, 7) > currentSession.startDate.slice(0, 7) && s.admissionDate.slice(0, 7) <= (currentSession.endDate ?? '').slice(0, 7)

  async function changeFeeStart(feeStart: 'session' | 'admission') {
    try {
      await update.mutateAsync({ feeStart })
      toast.success(feeStart === 'admission' ? 'Fees now start from the admission month.' : 'Fees now start from the session start.')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function verify() {
    try {
      await update.mutateAsync({ verified: true })
      toast.success(`${s.name}'s profile is marked verified.`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const summary: Array<[string, string]> = [
    ['Annual fee', canFees ? formatINR(year.data?.totals.amount ?? s.annualFee) : '—'],
    ['Paid', canFees ? formatINR(s.paid) : '—'],
    ['Due till today', canFees ? formatINR(dues.data?.totals.due ?? s.dues) : '—'],
    ['Attendance', canAttendance && attendance.data?.percent != null ? `${attendance.data.percent}%` : '—'],
  ]

  return (
    <div className="flex flex-col gap-4">
      <title>{`${s.name} · School AI`}</title>
      <div>
        <Button variant="ghost" size="sm" render={<Link href="/student-management/students" />} nativeButton={false} className="-ml-2">
          <ArrowLeft data-icon="inline-start" />
          Students
        </Button>
      </div>

      <GlassPanel strong className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-center gap-1.5">
            <StudentPhoto student={s} name={s.name} className="size-20 text-lg" />
            {canEdit ? <PhotoControls student={s} kind="student" label="Student photo" /> : null}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{s.name}</h1>
              <StatusBadge tone={s.status === 'Active' ? 'success' : 'danger'}>{s.status}</StatusBadge>
              <StatusBadge tone={s.verified ? 'success' : 'warning'}>{s.verified ? 'Profile verified' : 'Not verified'}</StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">
              {s.classLabel} · Roll {s.rollNo ?? '—'} · {s.admissionNo} · SR {s.srNo || '—'}
            </p>
            <p className="text-xs text-muted-foreground">
              {s.studentType} · Father {s.fatherName || '—'} · {s.mobile}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!s.verified && hasPermission('students.edit') ? (
            <Button variant="outline" onClick={() => void verify()} disabled={update.isPending}>
              <BadgeCheck data-icon="inline-start" />
              Mark verified
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => setIdCardOpen(true)}>
            <IdCard data-icon="inline-start" />
            ID card
          </Button>
          {canFees ? (
            <Button variant="outline" onClick={() => setLedgerOpen(true)}>
              <BookOpenCheck data-icon="inline-start" />
              Fee Ledger
            </Button>
          ) : null}
          {hasPermission('fees.collect') ? (
            <Button render={<Link href={`/fee-management/collect?student=${s.id}`} />} nativeButton={false}>
              <IndianRupee data-icon="inline-start" />
              Collect fee
            </Button>
          ) : null}
        </div>
      </GlassPanel>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary.map(([label, value]) => (
          <GlassPanel key={label} className="p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg font-semibold tabular-nums">{value}</p>
          </GlassPanel>
        ))}
      </div>

      <Tabs defaultValue="profile">
        <TabsList variant="line" className="w-full justify-start overflow-x-auto">
          {['Profile', 'Report Card', 'Fee', 'Attendance', 'Documents', 'Medical', 'Complaints'].map((t) => (
            <TabsTrigger key={t} value={t.toLowerCase().replace(' ', '-')}>
              {t}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="profile" className="mt-4 grid items-start gap-3 lg:grid-cols-2 3xl:grid-cols-3">
          <InfoBlock
            title="Admission & Academic Info"
            verified={s.verified}
            onEdit={edit('admission')}
            items={[
              ['Admission No', s.admissionNo],
              ['First Admission', formatDate(s.firstAdmissionDate ?? s.admissionDate)],
              ['Roll No', s.rollNo],
              ['Registration No', s.regNo],
              ['SR No', s.srNo],
              ['PEN', s.penNo],
              ['APAAR ID', s.apaarId],
              ['Class', s.classLabel],
              ['Admission Date', formatDate(s.admissionDate)],
              ['Type', `${s.studentType} · ${s.admissionType}`],
              ['Fee Relaxation', s.relaxation],
              ['Fees charged from', s.feeStartMonth ? `${monthLabel(s.feeStartMonth)} (admission month)` : 'Session start'],
            ]}
          />
          {midSession && hasPermission('students.edit') ? (
            <GlassPanel className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm lg:col-span-full">
              <span className="text-muted-foreground">
                Joined after the session began. Fees are charged from {s.feeStartMonth ? `the admission month (${monthLabel(s.feeStartMonth)})` : 'the session start'}.
              </span>
              <Button size="sm" variant="outline" disabled={update.isPending} onClick={() => void changeFeeStart(s.feeStartMonth ? 'session' : 'admission')}>
                {s.feeStartMonth ? 'Charge from session start' : 'Charge from admission month'}
              </Button>
            </GlassPanel>
          ) : null}
          <InfoBlock
            title="Personal Info"
            verified={s.verified}
            onEdit={edit('personal')}
            items={[
              ['Gender', s.gender],
              ['Date of Birth', formatDate(s.dob)],
              ['Mobile', s.mobile],
              ['Email', s.email],
              ['Category', s.category],
              ['Caste', s.caste],
              ['Community', s.community],
              ['Blood Group', s.bloodGroup],
              ['Aadhar', s.aadhaarMasked],
              ['Disability', p.disability as string],
              ['Identification Mark', p.identificationMark as string],
            ]}
          />
          <InfoBlock title="Parent / Guardian Info" verified={s.verified} onEdit={edit('parents')} items={[]}>
            <div className="grid gap-3">
              {(['father', 'mother', 'guardian'] as const).map((who) => {
                const name = who === 'father' ? s.fatherName : who === 'mother' ? s.motherName : (p.guardianName as string)
                if (who === 'guardian' && !name) return null
                const W = who[0]!.toUpperCase() + who.slice(1)
                return (
                  <div key={who} className="flex gap-3 rounded-lg border border-border/60 p-2.5">
                    <div className="flex flex-col items-center gap-1">
                      <StudentPhoto student={s} kind={who} name={name || W} className="size-12 text-sm" />
                      {canEdit && name ? <PhotoControls student={s} kind={who} label={`${W} photo`} /> : null}
                    </div>
                    <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-1 text-sm">
                      {(
                        [
                          [who === 'guardian' ? `Guardian (${p.guardianRelation ?? '—'})` : W, name],
                          ['Mobile', p[`${who}Mobile`]],
                          ['Occupation', p[`${who}Occupation`]],
                          ['Email', p[`${who}Email`]],
                          ['Aadhar', p[`${who}Aadhaar`]],
                          ['Annual income', p[`${who}Income`] ? formatINR(Number(p[`${who}Income`])) : ''],
                        ] as Info[]
                      ).map(([label, value]) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd className="truncate font-medium">{value === null || value === undefined || value === '' ? '—' : value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )
              })}
            </div>
          </InfoBlock>
          <InfoBlock
            title="Address Info"
            verified={s.verified}
            onEdit={edit('address')}
            items={[
              ['Current address', address.line ?? s.address],
              ['District / State', [s.district, address.state].filter(Boolean).join(', ')],
              ['PIN', address.pin],
              [
                'Permanent address',
                address.sameAsCurrent ? 'Same as current' : [address.permanentLine, address.permanentDistrict, address.permanentState, address.permanentPin].filter(Boolean).join(', '),
              ],
            ]}
          />
          <InfoBlock title="Subjects" items={s.subjects?.length ? [] : [['Subjects', 'None set for this class (School Management › Subjects)']]}>
            {s.subjects?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {s.subjects.map((x) => (
                  <StatusBadge key={x.name} tone="neutral">
                    {x.name}
                    {x.code ? ` · ${x.code}` : ''}
                  </StatusBadge>
                ))}
              </div>
            ) : null}
          </InfoBlock>
          <InfoBlock
            title="Hostel Info"
            onEdit={edit('hostel')}
            items={
              s.hostel
                ? [
                    ['Hostel', s.hostel.name],
                    ['Room', s.hostel.room],
                    ['Bed', s.hostel.bed],
                    ['Warden', s.hostel.warden],
                  ]
                : [['Hostel', 'Day scholar']]
            }
          />
          <InfoBlock
            title="Transport Info"
            onEdit={edit('transport')}
            items={
              s.transport
                ? [
                    ['Vehicle', s.transport.vehicle],
                    ['Route', s.transport.route],
                    ['Stop', s.transport.stop],
                    ['Monthly fee', formatINR(s.transport.fee)],
                    ['Charged', transportHistory(s.transportPeriods)],
                  ]
                : [['Transport', 'Not using transport'], ...(s.transportPeriods?.length ? [['Charged earlier', transportHistory(s.transportPeriods)] as [string, string]] : [])]
            }
          />
          <InfoBlock
            title="House Info"
            onEdit={edit('house')}
            items={
              s.house?.name
                ? [
                    ['House', `${s.house.name} (${s.house.color})`],
                    ['Role', s.house.role],
                  ]
                : [['House', 'Not assigned']]
            }
          />
          <InfoBlock
            title="Previous School Info"
            onEdit={edit('previous')}
            items={Object.keys(s.previousSchool ?? {}).length ? Object.entries(s.previousSchool).map(([k, v]) => [k, String(v ?? '')] as Info) : [['Previous school', 'Not recorded']]}
          />
          <InfoBlock title="Audit & Complete Details" items={[]}>
            <div className="flex flex-col gap-3 text-sm">
              <div>
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>Profile complete</span>
                  <span className="tabular-nums">{completeness.percent}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${completeness.percent >= 90 ? 'bg-success' : completeness.percent >= 60 ? 'bg-warning' : 'bg-destructive'}`}
                    style={{ width: `${completeness.percent}%` }}
                  />
                </div>
                {completeness.missing.length ? <p className="mt-1.5 text-xs text-muted-foreground">Missing: {completeness.missing.join(', ')}</p> : null}
              </div>
              <p className="text-xs text-muted-foreground">
                Created {formatDate(s.createdAt)} · last changed {formatDate(s.updatedAt)}
              </p>
              {history.data?.items.length ? (
                <ol className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
                  {history.data.items.map((h) => (
                    <li key={h.id} className="flex justify-between gap-3 border-b border-border/50 pb-1.5 text-xs last:border-0">
                      <span>
                        <span className="font-medium">{HISTORY_LABEL[h.action] ?? h.action}</span>
                        {h.fields.length && h.action === 'update' ? (
                          <span className="text-muted-foreground">
                            {' '}
                            · {h.fields.slice(0, 5).join(', ')}
                            {h.fields.length > 5 ? '…' : ''}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {new Date(h.at).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                        {h.by ? ` · ${h.by}` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          </InfoBlock>
        </TabsContent>

        <TabsContent value="report-card" className="mt-4">
          <ProfileReportCard studentId={s.id} />
        </TabsContent>

        <TabsContent value="fee" className="mt-4 flex flex-col gap-4">
          {!canFees ? (
            <EmptyState icon={Lock} title="No access" description="Fee details need the Fee Management › View permission." />
          ) : year.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : year.isError ? (
            <ErrorState description={errorMessage(year.error)} onRetry={() => void year.refetch()} />
          ) : (
            <>
              <AdvanceCredit studentId={s.id} />
              <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="flex min-w-0 flex-col gap-2">
                  <h3 className="text-sm font-semibold">Fees this session</h3>
                  <DataGrid exportName={`${s.admissionNo}-fee`} columns={ledgerColumns} rows={ledgerRows(year.data?.lines ?? [])} emptyTitle="No fees set for this class" />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <h3 className="text-sm font-semibold">Receipts</h3>
                  <DataGrid
                    exportName={`${s.admissionNo}-receipts`}
                    rowHref="/fee-management/receipt?id={id}"
                    emptyTitle="No receipts yet"
                    columns={[
                      { key: 'receiptNo', header: 'Receipt No', kind: 'mono' },
                      { key: 'paidOn', header: 'Paid on', kind: 'date' },
                      { key: 'mode', header: 'Mode' },
                      { key: 'total', header: 'Amount', kind: 'money' },
                      { key: 'status', header: 'Status', kind: 'status' },
                    ]}
                    rows={(receipts.data?.items ?? []).map((r) => ({
                      id: r.id,
                      receiptNo: r.receiptNo,
                      paidOn: r.paidOn,
                      mode: r.mode,
                      total: r.total,
                      status: r.status,
                    }))}
                  />
                </div>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="attendance" className="mt-4 flex flex-col gap-3">
          {!canAttendance ? (
            <EmptyState icon={Lock} title="No access" description="Attendance needs the Attendance › View permission." />
          ) : attendance.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : attendance.isError || !attendance.data ? (
            <ErrorState description={errorMessage(attendance.error)} onRetry={() => void attendance.refetch()} />
          ) : (
            <>
              <DataGrid
                exportName={`${s.admissionNo}-attendance`}
                emptyTitle="No attendance yet"
                emptyText="Months show here once the class teacher starts taking the register."
                columns={[
                  { key: 'month', header: 'Month', kind: 'strong' },
                  { key: 'total', header: 'Days marked', kind: 'number' },
                  { key: 'present', header: 'Present', kind: 'number' },
                  { key: 'absent', header: 'Absent', kind: 'number' },
                  { key: 'leave', header: 'Leave', kind: 'number' },
                  { key: 'halfDay', header: 'Half day', kind: 'number' },
                  { key: 'pct', header: 'Attendance', kind: 'progress' },
                ]}
                rows={attendance.data.months.map((m) => ({
                  id: m.month,
                  month: monthLabel(m.month),
                  total: m.total,
                  present: m.present,
                  absent: m.absent,
                  leave: m.leave,
                  halfDay: m.halfDay,
                  pct: Math.round(m.percent ?? 0),
                }))}
              />
              {attendance.data.recentAbsences.length ? (
                <GlassPanel className="p-4">
                  <h3 className="mb-2 text-sm font-semibold">Recent absences</h3>
                  <ul className="flex flex-wrap gap-2 text-xs">
                    {attendance.data.recentAbsences.map((a) => (
                      <li key={a.date}>
                        <StatusBadge tone={a.status === 'A' ? 'danger' : 'warning'}>
                          {formatDate(a.date)} · {a.status === 'A' ? 'Absent' : 'Leave'}
                          {a.remark ? ` · ${a.remark}` : ''}
                        </StatusBadge>
                      </li>
                    ))}
                  </ul>
                </GlassPanel>
              ) : null}
            </>
          )}
        </TabsContent>

        <TabsContent value="documents" className="mt-4 flex flex-col gap-3">
          {canEdit ? (
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setEditing('documents')}>
                <Pencil data-icon="inline-start" /> Update documents
              </Button>
            </div>
          ) : null}
          <DataGrid
            exportName={`${s.admissionNo}-documents`}
            emptyTitle="No documents recorded"
            emptyText="Documents collected at admission are listed here."
            columns={[
              { key: 'doc', header: 'Document', kind: 'strong' },
              { key: 'collected', header: 'Collected', kind: 'bool' },
            ]}
            rows={[...new Set([...DOCUMENT_LIST, ...(s.documents ?? [])])].map((d) => ({
              id: d,
              doc: d,
              collected: (s.documents ?? []).includes(d),
            }))}
          />
        </TabsContent>

        <TabsContent value="medical" className="mt-4 grid items-start gap-3 lg:grid-cols-2 3xl:grid-cols-3">
          <InfoBlock
            title="Medical"
            onEdit={edit('medical')}
            items={[
              ['Blood Group', s.bloodGroup],
              ['Allergies', s.medical?.allergies],
              ['Conditions', s.medical?.conditions],
              ['Regular medication', s.medical?.medication],
              ['Vision', s.medical?.visionCheck],
              ['Height / Weight', [s.medical?.heightCm ? `${s.medical.heightCm} cm` : '', s.medical?.weightKg ? `${s.medical.weightKg} kg` : ''].filter(Boolean).join(' · ')],
            ]}
          />
          <InfoBlock
            title="Doctor & emergency"
            onEdit={edit('medical')}
            items={[
              ['Family doctor', [s.medical?.doctorName, s.medical?.doctorPhone].filter(Boolean).join(' · ')],
              ['Emergency contact', [s.medical?.emergencyName, s.medical?.emergencyPhone].filter(Boolean).join(' · ')],
              ['Notes', s.medical?.notes],
            ]}
          />
        </TabsContent>

        <TabsContent value="complaints" className="mt-4">
          <StudentComplaints studentId={s.id} studentLabel={s.name} />
        </TabsContent>
      </Tabs>

      {editing ? <EditBlockDialog block={BLOCKS[editing]!} student={s} onClose={() => setEditing(null)} /> : null}

      {idCardOpen ? <IdCardDialog student={s} onClose={() => setIdCardOpen(false)} /> : null}
      <Dialog open={ledgerOpen} onOpenChange={setLedgerOpen}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Fee Ledger — {s.name}</DialogTitle>
            <DialogDescription>
              {s.classLabel} · {s.relaxation} · total {formatINR(year.data?.totals.amount ?? 0)}, paid {formatINR(year.data?.totals.paid ?? 0)}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            <DataGrid exportName={`${s.admissionNo}-ledger`} columns={ledgerColumns} rows={ledgerRows(year.data?.lines ?? [])} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

const DOCUMENT_LIST = ['Aadhar Card', 'Transfer Certificate', 'Character Certificate', 'Last Year Marksheet', 'Income Certificate', 'Caste Certificate', 'Residential Certificate', 'Birth Certificate']

const HISTORY_LABEL: Record<string, string> = {
  create: 'Admitted',
  update: 'Profile changed',
  'photo.saved': 'Photo saved',
  'photo.removed': 'Photo removed',
  'student.enrolled': 'Re-admitted this session',
}
