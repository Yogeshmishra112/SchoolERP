'use client'

import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { StudentPhoto } from '@/components/students/student-photo'
import type { IdCardSettings, SchoolProfile } from '@/lib/api/student-profile'
import type { ApiStudent } from '@/lib/api/students'
import { formatDate, initials } from '@/lib/format'
import { cn } from '@/lib/utils'

export type CardStudent = Pick<
  ApiStudent,
  'id' | 'photos' | 'name' | 'admissionNo' | 'regNo' | 'classLabel' | 'rollNo' | 'dob' | 'fatherName' | 'mobile' | 'address' | 'addressDetail' | 'bloodGroup' | 'gender' | 'category' | 'admissionDate' | 'srNo'
>

/**
 * What the QR code says. Plain text any phone camera can read. It names the school and the student
 * but not the family's phone: a lost card points back to the school, not to the home.
 */
export function qrText(s: CardStudent, school: Pick<SchoolProfile, 'name' | 'phone'>, session?: string) {
  return [
    school.name,
    `Student: ${s.name}`,
    `Adm No: ${s.admissionNo}`,
    `Class: ${s.classLabel}${s.rollNo ? `, Roll ${s.rollNo}` : ''}`,
    session ? `Session: ${session}` : '',
    school.phone ? `If found, call the school: ${school.phone}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

/** QR images (data URLs) for many students at once, keyed by student id. */
export function useQrCodes(students: CardStudent[], school: SchoolProfile | undefined, session: string | undefined, on = true) {
  return useQuery({
    queryKey: ['qr', school?.id, session, students.map((s) => `${s.id}:${s.rollNo}:${s.classLabel}`).join(',')],
    queryFn: async () =>
      new Map(
        await Promise.all(
          students.map(async (s) => [s.id, await QRCode.toDataURL(qrText(s, school!, session), { margin: 0, width: 240, errorCorrectionLevel: 'M' })] as const),
        ),
      ),
    enabled: on && !!school && students.length > 0,
    staleTime: Infinity,
  })
}

const addressOf = (s: CardStudent) => {
  const a = s.addressDetail ?? {}
  return [a.line ?? s.address, a.district, a.pin].filter(Boolean).join(', ')
}

function rows(s: CardStudent, settings: IdCardSettings): Array<[string, string]> {
  const out: Array<[string, string]> = []
  for (const f of settings.fields) {
    if (f === 'class') out.push(['Class', s.classLabel])
    if (f === 'roll' && s.rollNo) out.push(['Roll No', String(s.rollNo)])
    if (f === 'admissionNo') out.push(['Adm. No', s.admissionNo])
    if (f === 'dob') out.push(['D.O.B', formatDate(s.dob)])
    if (f === 'father' && s.fatherName) out.push(["Father", s.fatherName])
    if (f === 'mobile') out.push(['Mobile', s.mobile])
    if (f === 'bloodGroup' && s.bloodGroup) out.push(['Blood', s.bloodGroup])
    if (f === 'address' && addressOf(s)) out.push(['Address', addressOf(s)])
  }
  return out
}

function SchoolMark({ school, accent, size }: { school: SchoolProfile; accent: string; size: string }) {
  return school.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- the school's own logo URL
    <img src={school.logoUrl} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-full bg-white object-contain" />
  ) : (
    <span style={{ width: size, height: size, color: accent }} className="flex shrink-0 items-center justify-center rounded-full bg-white text-[2.6mm] font-bold">
      {initials(school.shortName || school.name)}
    </span>
  )
}

/** One ID card at real size (CR80: 85.6 × 54 mm), in the school's chosen design. */
export function IdCard({
  student: s,
  school,
  settings,
  session,
  qr,
  signature,
}: {
  student: CardStudent
  school: SchoolProfile
  settings: IdCardSettings
  session?: string
  qr?: string
  /** Object URL of the principal's signature, if the school uploaded one. */
  signature?: string | null
}) {
  const accent = settings.accent
  const lines = rows(s, settings)
  const showQr = settings.fields.includes('qr') && !!qr
  const footer = (
    <div className="flex items-end justify-between gap-[2mm] text-[1.9mm] leading-tight text-neutral-500">
      <span>
        {settings.validTill ? `Valid till ${formatDate(settings.validTill)}` : session ? `Session ${session}` : ''}
        {settings.note ? <span className="block">{settings.note}</span> : null}
      </span>
      {settings.signatory || signature ? (
        <span className="flex shrink-0 flex-col items-center">
          {signature ? (
            // eslint-disable-next-line @next/next/no-img-element -- the school's uploaded signature
            <img src={signature} alt="Signature" className="-mb-[0.4mm] h-[5mm] max-w-[20mm] object-contain" />
          ) : null}
          <span className="border-t border-neutral-400 px-[1mm] pt-[0.3mm] text-neutral-700">{settings.signatory || 'Authorised signatory'}</span>
        </span>
      ) : null}
    </div>
  )

  if (settings.design === 'vertical') {
    return (
      <div className="id-card flex flex-col overflow-hidden rounded-[2.5mm] border border-neutral-300 bg-white text-neutral-900" style={{ width: '54mm', height: '85.6mm' }}>
        <div className="flex flex-col items-center gap-[0.8mm] px-[2mm] pt-[2mm] pb-[6mm] text-center text-white" style={{ background: accent }}>
          <SchoolMark school={school} accent={accent} size="7mm" />
          <span className="text-[2.6mm] leading-tight font-bold">{school.name}</span>
          <span className="text-[1.7mm] leading-tight opacity-90">{[school.address, school.city].filter(Boolean).join(', ')}</span>
        </div>
        <div className="-mt-[5mm] flex justify-center">
          <StudentPhoto student={s} name={s.name} square className="size-[17mm] border-2 border-white text-[4mm] shadow" />
        </div>
        <div className="flex flex-1 flex-col gap-[0.6mm] px-[3mm] pt-[1mm] text-center">
          <span className="text-[3mm] leading-tight font-bold" style={{ color: accent }}>
            {s.name}
          </span>
          <dl className="mt-[0.5mm] grid grid-cols-[auto_1fr] gap-x-[1.5mm] gap-y-[0.2mm] text-left text-[2mm] leading-snug">
            {lines.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-neutral-500">{k}</dt>
                <dd className="line-clamp-2 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex items-end justify-between gap-[1mm] px-[3mm] pb-[2mm]">
          <div className="flex-1">{footer}</div>
          {showQr ? (
            // eslint-disable-next-line @next/next/no-img-element -- generated QR data URL
            <img src={qr} alt="QR code" className="size-[11mm]" />
          ) : null}
        </div>
      </div>
    )
  }

  const minimal = settings.design === 'minimal'
  return (
    <div className="id-card flex flex-col overflow-hidden rounded-[2.5mm] border border-neutral-300 bg-white text-neutral-900" style={{ width: '85.6mm', height: '54mm' }}>
      <div
        className={cn('flex items-center gap-[2mm] px-[3mm] py-[1.6mm]', minimal ? 'border-b-[0.6mm]' : 'text-white')}
        style={minimal ? { borderColor: accent } : { background: accent }}
      >
        <SchoolMark school={school} accent={accent} size="7.5mm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[3mm] leading-tight font-bold" style={minimal ? { color: accent } : undefined}>
            {school.name}
          </div>
          <div className={cn('truncate text-[1.8mm] leading-tight', minimal ? 'text-neutral-500' : 'opacity-90')}>
            {[school.address, school.city, school.phone].filter(Boolean).join(' · ')}
          </div>
        </div>
        <span className={cn('shrink-0 rounded-[1mm] px-[1.2mm] py-[0.3mm] text-[1.7mm] font-semibold tracking-wide uppercase', minimal ? 'text-white' : 'bg-white')} style={minimal ? { background: accent } : { color: accent }}>
          Identity card
        </span>
      </div>
      <div className="flex flex-1 gap-[2.5mm] px-[3mm] pt-[2mm]">
        <StudentPhoto student={s} name={s.name} square className="h-[24mm] w-[19mm] shrink-0 border border-neutral-200 text-[4mm]" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[3.2mm] leading-tight font-bold" style={{ color: accent }}>
            {s.name}
          </span>
          <dl className="mt-[0.8mm] grid grid-cols-[auto_1fr] gap-x-[1.5mm] gap-y-[0.15mm] text-[2mm] leading-snug">
            {lines.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-neutral-500">{k}</dt>
                <dd className="truncate font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {showQr ? (
          // eslint-disable-next-line @next/next/no-img-element -- generated QR data URL
          <img src={qr} alt="QR code" className="size-[14mm] shrink-0 self-start" />
        ) : null}
      </div>
      <div className="px-[3mm] pb-[1.8mm]">{footer}</div>
    </div>
  )
}

/** A QR sticker (50 × 30 mm): code, name, class and admission number. */
export function QrSticker({ student: s, qr, accent }: { student: CardStudent; qr?: string; accent: string }) {
  return (
    <div className="id-card flex items-center gap-[2mm] overflow-hidden rounded-[1.5mm] border border-neutral-300 bg-white p-[2mm] text-neutral-900" style={{ width: '50mm', height: '30mm' }}>
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element -- generated QR data URL
        <img src={qr} alt="QR code" className="size-[24mm] shrink-0" />
      ) : (
        <span className="size-[24mm] shrink-0 bg-neutral-100" />
      )}
      <div className="flex min-w-0 flex-col gap-[0.5mm] text-[2.2mm] leading-tight">
        <span className="line-clamp-2 text-[2.6mm] font-bold" style={{ color: accent }}>
          {s.name}
        </span>
        <span>{s.classLabel}</span>
        {s.rollNo ? <span>Roll {s.rollNo}</span> : null}
        <span className="font-mono text-[2mm] text-neutral-600">{s.admissionNo}</span>
      </div>
    </div>
  )
}
