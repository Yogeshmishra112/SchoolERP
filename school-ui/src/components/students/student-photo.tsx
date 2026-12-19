'use client'

import { useRef } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api/client'
import { photoVersion, readPhotoFile, usePhoto, usePhotoMutations, type PhotoKind } from '@/lib/api/student-profile'
import type { ApiStudent } from '@/lib/api/students'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

/** The stored photo of a student (or parent), or initials when there is none. */
export function StudentPhoto({
  student,
  kind = 'student',
  name,
  className,
  square = false,
}: {
  student: Pick<ApiStudent, 'id' | 'photos'>
  kind?: PhotoKind
  name: string
  className?: string
  square?: boolean
}) {
  const photo = usePhoto(student.id, kind, photoVersion(student, kind))
  if (photo.data) {
    // eslint-disable-next-line @next/next/no-img-element -- a signed-in blob URL, not a static asset
    return <img src={photo.data} alt={name} className={cn('object-cover', square ? 'rounded-md' : 'rounded-full', className)} />
  }
  return (
    <Avatar className={cn(square && 'rounded-md', className)}>
      <AvatarFallback className={cn('bg-primary/10 font-semibold text-primary', square && 'rounded-md')}>{initials(name || '?')}</AvatarFallback>
    </Avatar>
  )
}

/** Upload / replace / remove one photo. PNG or JPG; larger pictures are shrunk to fit 0.5 MB. */
export function PhotoControls({ student, kind, label }: { student: Pick<ApiStudent, 'id' | 'photos'>; kind: PhotoKind; label: string }) {
  const input = useRef<HTMLInputElement>(null)
  const { save, remove } = usePhotoMutations(student.id)
  const has = !!photoVersion(student, kind)
  const busy = save.isPending || remove.isPending

  async function pick(file: File | undefined) {
    if (!file) return
    try {
      const dataUrl = await readPhotoFile(file)
      await save.mutateAsync({ kind, dataUrl })
      toast.success(`${label} saved.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="flex gap-1">
      <input ref={input} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label={`Choose ${label.toLowerCase()}`} onChange={(e) => void pick(e.target.files?.[0])} />
      <Button size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        <Camera data-icon="inline-start" /> {has ? 'Change' : 'Upload'}
      </Button>
      {has ? (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Remove ${label.toLowerCase()}`}
          disabled={busy}
          onClick={() =>
            remove
              .mutateAsync(kind)
              .then(() => toast.success(`${label} removed.`))
              .catch((err) => toast.error(errorMessage(err)))
          }
        >
          <Trash2 />
        </Button>
      ) : null}
    </div>
  )
}
