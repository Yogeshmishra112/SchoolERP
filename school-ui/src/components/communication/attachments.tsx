'use client'

import { useRef, useState } from 'react'
import { FileText, ImageIcon, Paperclip, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api/client'
import { openAttachment, uploadAttachment, type AttachmentMeta } from '@/lib/api/communication'

const size = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Links that open each file in a new tab. */
export function AttachmentLinks({ files }: { files: AttachmentMeta[] }) {
  if (!files.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {files.map((f) => {
        const Icon = f.mime === 'application/pdf' ? FileText : ImageIcon
        return (
          <button
            key={f.id}
            type="button"
            className="inline-flex max-w-56 items-center gap-1 rounded-md border px-2 py-0.5 text-xs hover:bg-muted"
            onClick={() => openAttachment(f).catch((e: unknown) => toast.error(errorMessage(e)))}
          >
            <Icon className="size-3.5 shrink-0" />
            <span className="truncate">{f.name}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Upload up to five PDF/PNG/JPG files of 2 MB each, and remove them again before saving. */
export function AttachmentPicker({ value, onChange }: { value: AttachmentMeta[]; onChange: (files: AttachmentMeta[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function pick(list: FileList | null) {
    if (!list?.length) return
    const room = 5 - value.length
    if (room <= 0) return toast.error('Up to 5 files')
    setBusy(true)
    const added: AttachmentMeta[] = []
    for (const f of [...list].slice(0, room)) {
      try {
        added.push(await uploadAttachment(f))
      } catch (e) {
        toast.error(`${f.name}: ${errorMessage(e)}`)
      }
    }
    setBusy(false)
    if (input.current) input.current.value = ''
    onChange([...value, ...added])
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {value.map((f) => (
          <span key={f.id} className="inline-flex max-w-60 items-center gap-1 rounded-md border px-2 py-0.5 text-xs">
            <span className="truncate">{f.name}</span>
            <span className="text-muted-foreground">{size(f.bytes)}</span>
            <button type="button" aria-label={`Remove ${f.name}`} className="rounded hover:bg-muted" onClick={() => onChange(value.filter((x) => x.id !== f.id))}>
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <Button type="button" size="sm" variant="outline" disabled={busy || value.length >= 5} onClick={() => input.current?.click()}>
          <Paperclip /> {busy ? 'Uploading…' : 'Attach file'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">PDF, PNG or JPG, up to 2 MB each, at most 5.</p>
      <input ref={input} type="file" hidden multiple accept="application/pdf,image/png,image/jpeg" onChange={(e) => void pick(e.target.files)} />
    </div>
  )
}
