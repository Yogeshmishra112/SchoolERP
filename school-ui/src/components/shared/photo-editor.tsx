'use client'

import { useRef, useState, type ReactNode } from 'react'
import { Camera, Eye, ImageUp, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ImageCropDialog } from '@/components/shared/image-crop-dialog'
import { errorMessage } from '@/lib/api/client'
import { cn } from '@/lib/utils'

const MAX_FILE = 15 * 1024 * 1024

type Props = {
  /** The current picture (object URL), or null. */
  src: string | null | undefined
  loading?: boolean
  /** Without it the picture only opens full size. */
  canEdit: boolean
  /** e.g. "school logo", "profile photo": used in the menu and dialogs. */
  noun: string
  /** Shown in the full-size view. */
  title?: string
  /** Shown when there is no picture. */
  fallback: ReactNode
  onSave: (dataUrl: string) => Promise<unknown>
  onRemove: () => Promise<unknown>
  /** What removing changes, for the confirmation. */
  removeNote?: string
  className?: string
  /** contain: logos (keep the whole picture, on white); cover: photos of people. */
  fit?: 'contain' | 'cover'
}

/**
 * A round picture set like a WhatsApp profile photo: tap it for View, Change and Remove; a new photo opens a crop
 * screen (move, zoom, rotate) and is saved as a 512 px square.
 */
export function PhotoEditor({ src, loading, canEdit, noun, title, fallback, onSave, onRemove, removeNote, className, fit = 'cover' }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [cropSrc, setCropSrc] = useState<string | null>(null)
  const [viewing, setViewing] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const has = !!src
  const pick = () => fileRef.current?.click()

  function closeCrop() {
    if (cropSrc) URL.revokeObjectURL(cropSrc)
    setCropSrc(null)
  }

  function onFile(file: File | null) {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) return void toast.error('Choose a photo (PNG or JPG)')
    if (file.size > MAX_FILE) return void toast.error('That photo is too large (over 15 MB)')
    setCropSrc(URL.createObjectURL(file))
  }

  async function run(work: () => Promise<unknown>, done: string, after: () => void) {
    setBusy(true)
    try {
      await work()
      after()
      toast.success(done)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const picture = loading ? (
    <Skeleton className="size-full rounded-full" />
  ) : has ? (
    // eslint-disable-next-line @next/next/no-img-element -- a stored photo (object URL)
    <img src={src!} alt="" className={cn('size-full', fit === 'contain' ? 'bg-white object-contain' : 'object-cover')} />
  ) : (
    fallback
  )
  const ring = cn('group relative shrink-0 overflow-hidden rounded-full bg-muted ring-2 ring-border/70 outline-none focus-visible:ring-primary', className)

  return (
    <>
      {canEdit ? (
        <DropdownMenu>
          <DropdownMenuTrigger className={ring} aria-label={has ? `${noun}: view, change or remove` : `Add a ${noun}`} disabled={loading || busy}>
            {picture}
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/45 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Camera className="size-5" />
              {has ? 'Change' : 'Add'}
            </span>
            <span className="absolute right-[6%] bottom-[6%] flex size-[28%] max-h-8 max-w-8 min-h-5 min-w-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow ring-2 ring-background group-hover:hidden">
              <Camera className="size-[55%]" />
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            {has ? (
              <DropdownMenuItem onClick={() => setViewing(true)}>
                <Eye /> View {noun}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={pick}>
              <ImageUp /> {has ? `Change ${noun}` : `Upload ${noun}`}
            </DropdownMenuItem>
            {has ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setConfirmRemove(true)}>
                  <Trash2 /> Remove {noun}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <button type="button" className={ring} disabled={!has} onClick={() => setViewing(true)} aria-label={has ? `View ${noun}` : noun}>
          {picture}
        </button>
      )}

      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />

      {cropSrc ? (
        <ImageCropDialog
          src={cropSrc}
          title={`Adjust ${noun}`}
          saving={busy}
          onCancel={closeCrop}
          onDone={(d) => void run(() => onSave(d), `${noun[0]!.toUpperCase()}${noun.slice(1)} updated`, closeCrop)}
        />
      ) : null}

      {viewing && src ? (
        <Dialog open onOpenChange={(o) => !o && setViewing(false)}>
          <DialogContent className="sm:max-w-md">
            <DialogTitle>{title ?? noun}</DialogTitle>
            {/* eslint-disable-next-line @next/next/no-img-element -- a stored photo (object URL) */}
            <img src={src} alt="" className={cn('mx-auto aspect-square w-full max-w-sm rounded-xl', fit === 'contain' ? 'bg-white object-contain' : 'object-cover')} />
          </DialogContent>
        </Dialog>
      ) : null}

      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={`Remove the ${noun}?`}
        description={removeNote ?? 'You can add one again any time.'}
        confirmLabel="Remove"
        destructive
        loading={busy}
        onConfirm={() => void run(onRemove, `${noun[0]!.toUpperCase()}${noun.slice(1)} removed`, () => setConfirmRemove(false))}
      />
    </>
  )
}
