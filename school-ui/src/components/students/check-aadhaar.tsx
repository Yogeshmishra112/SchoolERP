'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { ArrowLeft, FileBadge, ScanSearch, UserCheck, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { AutoStatusBadge } from '@/components/shared/status-badge'
import { useClassesWithSections } from '@/components/profiles/student-edit'
import { ApiError, errorMessage } from '@/lib/api/client'
import { localToday } from '@/lib/api/dates'
import { useAadhaarCheck, useEnrolStudent, type AadhaarMatch } from '@/lib/api/student-profile'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { classLabel } from '@/lib/screens/sources'

/** Add New Student › Check Aadhar: find an existing record before admitting, so no child is entered twice. */
export function CheckAadhaarPage() {
  const params = useSearchParams()
  const router = useRouter()
  const [aadhaar, setAadhaar] = useState(params.get('aadhaar') ?? '')
  const digits = aadhaar.replace(/\D/g, '')
  const check = useAadhaarCheck(digits)
  const [readmit, setReadmit] = useState<AadhaarMatch | null>(null)
  const ready = digits.length === 12

  return (
    <div className="flex flex-col gap-4">
      <title>Check Aadhar · SchoolERP</title>
      <div>
        <Button variant="ghost" size="sm" render={<Link href="/student-management/students" />} nativeButton={false} className="-ml-2 mb-1">
          <ArrowLeft data-icon="inline-start" /> Students
        </Button>
        <PageHeader title="Check Aadhar" description="Start with the child's Aadhar to avoid duplicate records. Children who studied here before are found in any session." />
      </div>

      <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex max-w-md flex-col gap-1.5">
          <Label htmlFor="aadhaar">Student&apos;s Aadhar Number</Label>
          <Input
            id="aadhaar"
            inputMode="numeric"
            autoFocus
            placeholder="12 digits"
            maxLength={14}
            value={aadhaar}
            onChange={(e) => setAadhaar(e.target.value.replace(/[^\d\s]/g, ''))}
            aria-invalid={aadhaar.length > 0 && !ready && digits.length >= 12 ? true : undefined}
          />
          <p className="text-xs text-muted-foreground">{!ready ? `${digits.length} of 12 digits` : check.isFetching ? 'Checking this school’s records…' : 'Checked across every session of this school.'}</p>
        </div>
      </GlassPanel>

      {!ready ? null : check.isLoading ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : check.isError ? (
        <ErrorState description={errorMessage(check.error)} onRetry={() => void check.refetch()} />
      ) : !check.data?.matches.length ? (
        <GlassPanel className="flex flex-col items-start gap-3 p-5">
          <div className="flex items-center gap-2 text-sm">
            <ScanSearch className="size-5 text-primary" />
            <span>
              No student in this school has Aadhar <span className="font-mono">XXXX-XXXX-{digits.slice(-4)}</span>. This is a fresh admission.
            </span>
          </div>
          <Button onClick={() => router.push(`/student-management/students/create-student?aadhaar=${digits}`)}>
            <FileBadge data-icon="inline-start" /> Fill A Fresh Form
          </Button>
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-3">
          {check.data.matches.map((m) => (
            <GlassPanel key={m.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{m.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{m.admissionNo}</span>
                  <AutoStatusBadge value={m.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  Father {m.fatherName || '—'} · DOB {formatDate(m.dob)} · {m.mobile}
                </p>
                <p className="text-sm">
                  {m.enrolledThisSession ? (
                    <>Already studying in <span className="font-medium">{m.classLabel}</span> this session.</>
                  ) : m.lastSession ? (
                    <>Last enrolled in {m.lastSession}, {m.lastClass}. Not in any class this session.</>
                  ) : (
                    <>Not in any class.</>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button variant="outline" render={<Link href={`/student-management/students/${m.id}`} />} nativeButton={false}>
                  Open profile
                </Button>
                {!m.enrolledThisSession ? (
                  <Button onClick={() => setReadmit(m)}>
                    <UserCheck data-icon="inline-start" /> Re-admit this session
                  </Button>
                ) : null}
              </div>
            </GlassPanel>
          ))}
          <p className="text-xs text-muted-foreground">Not the same child? Check the number with the parent: one Aadhar can belong to only one student, so a fresh form with it will be refused.</p>
        </div>
      )}

      {readmit ? <ReadmitDialog match={readmit} onClose={() => setReadmit(null)} /> : null}
    </div>
  )
}

function ReadmitDialog({ match, onClose }: { match: AadhaarMatch; onClose: () => void }) {
  const router = useRouter()
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)
  const classes = useClassesWithSections()
  const enrol = useEnrolStudent(match.id)
  const [cls, setCls] = useState('')
  const [section, setSection] = useState('')
  const [roll, setRoll] = useState('')
  const [date, setDate] = useState(localToday())
  const [feeStart, setFeeStart] = useState<'' | 'session' | 'admission'>('')
  const [askFeeStart, setAskFeeStart] = useState(false)
  const chosen = classes.data?.find((c) => classLabel(c) === cls)

  async function save() {
    if (!chosen) return
    try {
      const s = await enrol.mutateAsync({ classId: chosen.id, section, rollNo: roll ? Number(roll) : null, admissionDate: date, ...(feeStart ? { feeStart } : {}) })
      toast.success(`${match.name} re-admitted to ${s.classLabel}.`)
      router.push(`/student-management/students/${match.id}`)
    } catch (err) {
      if (err instanceof ApiError && err.details.some((d) => d.path === 'feeStart')) setAskFeeStart(true)
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <UserPlus className="mr-1.5 inline size-4" />
            Re-admit {match.name}
          </DialogTitle>
          <DialogDescription>
            Puts the existing record into a class for {session?.name ?? 'this session'}. Their history, documents and old receipts stay with them; they become an Old Student.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ra-class">Class - Stream *</Label>
            <NativeSelect id="ra-class" options={(classes.data ?? []).map(classLabel)} placeholder="Pick a class" value={cls} onChange={(e) => { setCls(e.target.value); setSection('') }} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ra-section">Section *</Label>
            <NativeSelect id="ra-section" options={chosen?.sections ?? []} placeholder="—" value={section} onChange={(e) => setSection(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ra-date">Admission Date *</Label>
            <Input id="ra-date" type="date" min={session?.startDate} max={session?.endDate} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ra-roll">Roll Number</Label>
            <Input id="ra-roll" type="number" min={1} placeholder="Next free number" value={roll} onChange={(e) => setRoll(e.target.value)} />
          </div>
          {askFeeStart || feeStart ? (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label className={askFeeStart && !feeStart ? 'text-destructive' : ''}>Charge fees from *</Label>
              <div className="flex gap-2">
                {(
                  [
                    ['session', 'Session start'],
                    ['admission', 'Admission month'],
                  ] as const
                ).map(([k, label]) => (
                  <Button key={k} type="button" size="sm" variant={feeStart === k ? 'default' : 'outline'} onClick={() => setFeeStart(k)}>
                    {label}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">They are joining after the session began.</p>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!chosen || !section || !date || enrol.isPending}>
            Re-admit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
