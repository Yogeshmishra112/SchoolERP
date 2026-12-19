'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { Download, Frame, ImageDown, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { IdCard, useQrCodes } from '@/components/students/id-card'
import { errorMessage } from '@/lib/api/client'
import { useIdCardSettings, useSchoolProfile, useSignature } from '@/lib/api/student-profile'
import type { ApiStudent } from '@/lib/api/students'
import { useAuth } from '@/lib/auth/auth-context'
import { downloadCardPng, downloadCardsPdf, fileName } from '@/lib/print/id-card-pdf'

/** The student's ID card from the profile: see it, download it (PDF or image) or print it. */
export function IdCardDialog({ student, onClose }: { student: ApiStudent; onClose: () => void }) {
  const { sessions, sessionId } = useAuth()
  const session = sessions.find((s) => s.id === sessionId)?.name
  const settings = useIdCardSettings()
  const school = useSchoolProfile()
  const signature = useSignature(settings.data?.signature)
  const qr = useQrCodes([student], school.data, session, !!settings.data?.fields.includes('qr'))
  const box = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState<'pdf' | 'png' | null>(null)
  const ready = settings.data && school.data
  const base = `id-card-${student.admissionNo}-${student.name}`

  async function save(kind: 'pdf' | 'png') {
    const card = box.current?.querySelector<HTMLElement>('.id-card')
    if (!card) return
    setBusy(kind)
    try {
      if (kind === 'pdf') await downloadCardsPdf([card], fileName(base, 'pdf'))
      else await downloadCardPng(card, fileName(base, 'png'))
      toast.success(kind === 'pdf' ? 'PDF saved. Print it at 100% scale (Actual size).' : 'Card image saved.')
    } catch (err) {
      toast.error(`Could not save the card: ${errorMessage(err)}`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>ID card · {student.name}</DialogTitle>
          <DialogDescription>Uses the school&apos;s card design. Change the design or the principal&apos;s signature in Id Card › Frames.</DialogDescription>
        </DialogHeader>
        <div ref={box} className="flex justify-center rounded-xl bg-muted/50 p-4">
          {ready ? (
            <IdCard student={student} school={school.data!} settings={settings.data!} session={session} qr={qr.data?.get(student.id)} signature={signature.data} />
          ) : (
            <Skeleton className="h-[204px] w-[324px]" />
          )}
        </div>
        {!student.photos?.some((p) => p.startsWith('student:')) ? (
          <p className="text-xs text-amber-600 dark:text-amber-400">No photo yet: the card shows initials. Upload a photo on the profile first.</p>
        ) : null}
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <Button variant="ghost" render={<Link href="/student-management/id-card" onClick={onClose} />} nativeButton={false}>
            <Frame data-icon="inline-start" /> Design &amp; bulk print
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void save('png')} disabled={!ready || !!busy || qr.isLoading}>
              <ImageDown data-icon="inline-start" /> {busy === 'png' ? 'Saving…' : 'Image'}
            </Button>
            <Button variant="outline" onClick={() => void save('pdf')} disabled={!ready || !!busy || qr.isLoading}>
              <Download data-icon="inline-start" /> {busy === 'pdf' ? 'Saving…' : 'PDF'}
            </Button>
            <Button render={<Link href={`/student-management/id-card?student=${student.id}&print=1`} onClick={onClose} />} nativeButton={false}>
              <Printer data-icon="inline-start" /> Print
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
