'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, Ban, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { errorMessage } from '@/lib/api/client'
import { CERTIFICATE_TITLE, useCertificate, useCertificateMutations, type Certificate } from '@/lib/api/certificates'
import { useIdCardSettings, useSignature } from '@/lib/api/student-profile'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR } from '@/lib/format'

const text = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v))
const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? formatDate(v) : text(v))

function pronouns(gender: unknown) {
  if (gender === 'Male') return { child: 'son', of: 'his', they: 'he', title: 'Master' }
  if (gender === 'Female') return { child: 'daughter', of: 'her', they: 'she', title: 'Miss' }
  return { child: 'ward', of: 'their', they: 'they', title: '' }
}

/** The numbered rows printed on a Transfer Certificate. */
function tcRows(c: Certificate): Array<[string, string]> {
  const d = c.details
  return [
    ['Name of the pupil', c.studentName],
    ["Father's / guardian's name", text(d.fatherName)],
    ["Mother's name", text(d.motherName)],
    ['Date of birth (as in the admission register)', date(d.dob)],
    ['Category', text(d.category)],
    ['Admission no / SR no', [c.admissionNo, d.srNo].filter(Boolean).join(' / ') || '—'],
    ['Date of first admission in the school', date(d.admissionDate)],
    ['Class in which the pupil last studied', text(c.classLabel)],
    ['Last examination and result', d.lastResult ? `${text(d.result)} (${d.lastResult})` : text(d.result)],
    ['Whether qualified for promotion, and to which class', text(d.promotedTo)],
    ['Total working days / days present', d.workingDays || d.daysPresent ? `${text(d.workingDays)} / ${text(d.daysPresent)}` : '—'],
    ['Fees due at the time of issue', c.source === 'Offline' ? '—' : Number(d.duesAtIssue ?? 0) > 0 ? formatINR(Number(d.duesAtIssue)) : 'Nil'],
    ['General conduct', text(d.conduct)],
    ['Date on which the pupil left', date(d.leavingDate)],
    ['Reason for leaving', text(d.reason)],
    ['Date of issue of certificate', formatDate(c.issueDate)],
    ['Remarks', text(d.remarks)],
  ]
}

function Body({ c }: { c: Certificate }) {
  const d = c.details
  const p = pronouns(d.gender)
  const father = d.fatherName ? `, ${p.child} of ${d.fatherName},` : ''
  if (c.type === 'TC') {
    return (
      <table className="w-full text-sm">
        <tbody>
          {tcRows(c).map(([k, v], i) => (
            <tr key={k} className="border-b border-border/60 align-top last:border-0">
              <td className="w-8 py-1.5 pr-2 text-muted-foreground tabular-nums">{i + 1}.</td>
              <td className="w-1/2 py-1.5 pr-4">{k}</td>
              <td className="py-1.5 font-medium">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  const purpose = d.purpose ? ` This certificate is issued on request for ${d.purpose}.` : ' This certificate is issued on request.'
  let body = ''
  if (c.type === 'Bonafide') {
    body = `This is to certify that ${c.studentName}${father} is a bonafide student of this school, studying in class ${text(c.classLabel)} in the session ${text(d.session)}, with admission number ${text(c.admissionNo)}. ${p.of[0]!.toUpperCase()}${p.of.slice(1)} date of birth as per the school record is ${date(d.dob)}.${purpose}`
  } else if (c.type === 'Character') {
    body = `This is to certify that ${c.studentName}${father} has been a student of this school (admission number ${text(c.admissionNo)}, class ${text(c.classLabel)}). To the best of our knowledge ${p.of} conduct and character have been ${text(d.conduct).toLowerCase()}.${d.remarks ? ` ${d.remarks}` : ''} We wish ${p.title ? (p.they === 'he' ? 'him' : 'her') : 'them'} success in life.`
  } else {
    body = `This is to certify that ${c.studentName}${father} a student of class ${text(c.classLabel)} (admission number ${text(c.admissionNo)}), has paid ${formatINR(Number(d.paidThisSession ?? 0))} as school fees for the session ${text(d.session)} up to ${formatDate(c.issueDate)}.${purpose}`
  }
  return <p className="text-[15px] leading-8">{body}</p>
}

function CancelDialog({ c, onClose }: { c: Certificate; onClose: () => void }) {
  const { cancel } = useCertificateMutations()
  const [reason, setReason] = useState('')
  async function submit() {
    try {
      const r = await cancel.mutateAsync({ id: c.id, reason })
      toast.success(`${c.certNo} cancelled.${r.reactivated ? ` ${c.studentName} is active again.` : ''}`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel {c.certNo}?</DialogTitle>
          <DialogDescription>
            The number stays used and the certificate shows as cancelled.
            {c.type === 'TC' && c.source === 'Issued' ? ' If the student is marked as left, they become active again (for example when the family changes its mind).' : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label>Reason *</Label>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Printed with a wrong date of birth" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="destructive" disabled={reason.trim().length < 3 || cancel.isPending} onClick={() => void submit()}>
            <Ban /> Cancel certificate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function CertificateView({ id }: { id: string }) {
  const cert = useCertificate(id)
  const { school, hasPermission } = useAuth()
  const settings = useIdCardSettings()
  const sign = useSignature(settings.data?.signature)
  const [cancelling, setCancelling] = useState(false)
  if (cert.isLoading) return <Skeleton className="h-[32rem]" />
  if (cert.error || !cert.data) return <ErrorState title="Certificate not found" description={cert.error ? errorMessage(cert.error) : undefined} />
  const c = cert.data
  const back = c.type === 'TC' ? `/student-management/alumni${c.source === 'Offline' ? '?tab=offline' : ''}` : `/student-management/certificate?tab=${c.type}`
  const cancelled = c.status === 'Cancelled'
  return (
    <div className="flex flex-col gap-4">
      <title>{`${c.certNo} · School AI`}</title>
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" render={<Link href={back} />} nativeButton={false} className="-ml-2">
          <ArrowLeft data-icon="inline-start" /> {c.type === 'TC' ? 'Transfer Certificate' : 'Misc. Certificate'}
        </Button>
        <div className="flex gap-2">
          {!cancelled && hasPermission(c.type === 'TC' ? 'students.tc' : 'students.certificate') ? (
            <Button variant="outline" onClick={() => setCancelling(true)}>
              <Ban data-icon="inline-start" /> Cancel certificate
            </Button>
          ) : null}
          <Button onClick={() => window.print()}>
            <Printer data-icon="inline-start" /> Print
          </Button>
        </div>
      </div>
      {cancelled ? <p className="no-print text-sm text-destructive">Cancelled: {c.cancelReason}</p> : null}

      <GlassPanel strong className="relative mx-auto w-full max-w-3xl overflow-hidden p-6 print:max-w-none print:border-0 print:bg-white print:p-0 print:shadow-none sm:p-10">
        {cancelled ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-7xl font-black tracking-widest text-destructive/15 -rotate-12 select-none">CANCELLED</span>
        ) : null}
        <header className="flex flex-col items-center gap-1 border-b border-border/70 pb-4 text-center">
          <h1 className="text-xl font-semibold">{school?.name}</h1>
          <p className="text-xs text-muted-foreground">{school?.address}</p>
          <p className="mt-3 text-base font-semibold tracking-wide uppercase underline underline-offset-4">{CERTIFICATE_TITLE[c.type]}</p>
        </header>
        <div className="flex justify-between py-4 text-sm">
          <span>
            No: <b className="font-mono">{c.certNo}</b>
            {c.source === 'Offline' ? <span className="ml-2 text-xs text-muted-foreground">(copy of paper record)</span> : null}
          </span>
          <span>Date: {formatDate(c.issueDate)}</span>
        </div>
        <Body c={c} />
        <footer className="mt-14 flex items-end justify-between text-sm">
          <span className="text-muted-foreground">Checked by</span>
          <span className="flex flex-col items-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {sign.data && c.source === 'Issued' ? <img src={sign.data} alt="Principal's signature" className="h-12 object-contain" /> : <span className="h-12" />}
            <span className="border-t border-border px-6 pt-1">Principal</span>
          </span>
        </footer>
      </GlassPanel>
      {cancelling ? <CancelDialog c={c} onClose={() => setCancelling(false)} /> : null}
    </div>
  )
}
