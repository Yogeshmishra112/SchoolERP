'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Send, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/shared/native-select'
import { errorMessage } from '@/lib/api/client'
import { PLACEHOLDERS, useCommunicationMutations, usePreview, type Audience, type BatchDetail, type Channel, type SendInput } from '@/lib/api/communication'
import { useApiScope } from '@/lib/api/scope'
import { classLabel, fetchClasses } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'

const today = () => new Date().toLocaleDateString('en-CA')

// Same count the API and the SMS networks use: 160/153 in plain text, 70/67 with Hindi or emoji.
const GSM = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/
export function smsParts(text: string) {
  if (!text) return { unicode: false, length: 0, parts: 0 }
  const unicode = !GSM.test(text)
  const length = unicode ? text.length : text.length + (text.match(/[\^{}\\[~\]|€]/g)?.length ?? 0)
  const [single, multi] = unicode ? [70, 67] : [160, 153]
  return { unicode, length, parts: length <= single ? 1 : Math.ceil(length / multi) }
}

type Kind = 'school' | 'classes' | 'absent' | 'staff' | 'selected'
const KIND_LABEL: Record<Kind, string> = { school: 'Whole school (all families)', classes: 'Chosen classes', absent: 'Students absent on a day', staff: 'All staff', selected: 'Chosen students' }

function useClasses() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
}

/** Picks whole classes or single sections. */
function ClassPicker({ value, onChange }: { value: Array<{ classId: string; section: string | null }>; onChange: (v: Array<{ classId: string; section: string | null }>) => void }) {
  const classes = useClasses()
  const has = (classId: string, section: string | null) => value.some((v) => v.classId === classId && v.section === section)
  const toggle = (classId: string, section: string | null) => {
    if (has(classId, section)) return onChange(value.filter((v) => !(v.classId === classId && v.section === section)))
    // A whole class replaces its single sections, and a section replaces the whole class.
    onChange([...value.filter((v) => v.classId !== classId || (section !== null && v.section !== null)), { classId, section }])
  }
  return (
    <div className="grid max-h-56 gap-1 overflow-y-auto rounded-md border p-2">
      {(classes.data ?? []).map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => toggle(c.id, null)} className={cn('min-w-28 rounded-md border px-2 py-0.5 text-left text-xs', has(c.id, null) ? 'border-primary bg-primary/15 text-primary' : 'hover:bg-muted')}>
            {classLabel(c)}
          </button>
          {c.sections.length > 1
            ? c.sections.map((s) => (
                <button key={s} type="button" onClick={() => toggle(c.id, s)} className={cn('rounded-md border px-2 py-0.5 text-xs', has(c.id, s) ? 'border-primary bg-primary/15 text-primary' : 'hover:bg-muted')}>
                  {s}
                </button>
              ))
            : null}
        </div>
      ))}
    </div>
  )
}

export interface ComposerProps {
  /** Fixed channel; when left out the person chooses. */
  channel?: Channel
  channels?: Channel[]
  initialBody?: string
  initialAudience?: Audience
  /** Shown instead of "Chosen students" when the audience is set by the caller. */
  selectedLabel?: string
  noticeId?: string
  onSent?: (b: BatchDetail) => void
}

export function MessageComposer({ channel: fixed, channels = ['SMS', 'WhatsApp'], initialBody = '', initialAudience, selectedLabel, noticeId, onSent }: ComposerProps) {
  const initialKind: Kind = !initialAudience ? 'school' : initialAudience.type === 'students' ? (initialAudience.classes.length ? 'classes' : 'school') : initialAudience.type === 'absent' ? 'absent' : initialAudience.type
  const [channel, setChannel] = useState<Channel>(fixed ?? channels[0]!)
  const [kind, setKind] = useState<Kind>(initialKind)
  const [classes, setClasses] = useState(initialAudience?.type === 'students' ? initialAudience.classes : [])
  const [date, setDate] = useState(initialAudience?.type === 'absent' ? initialAudience.date : today())
  const [body, setBody] = useState(initialBody)
  const [checking, setChecking] = useState<SendInput | null>(null)
  const { send } = useCommunicationMutations()
  const preview = usePreview(checking)

  const audience: Audience =
    kind === 'classes'
      ? { type: 'students', classes }
      : kind === 'absent'
        ? { type: 'absent', date }
        : kind === 'staff'
          ? { type: 'staff' }
          : kind === 'selected' && initialAudience?.type === 'selected'
            ? initialAudience
            : { type: 'students', classes: [] }
  const input: SendInput = { channel, audience, body: body.trim(), ...(noticeId ? { noticeId } : {}) }
  const parts = smsParts(body)
  const kinds: Kind[] = initialAudience?.type === 'selected' ? ['selected'] : ['school', 'classes', 'absent', 'staff']
  const ready = !!body.trim() && (kind !== 'classes' || classes.length > 0)

  async function doSend() {
    try {
      const b = await send.mutateAsync(input)
      if (b.notSent) toast.warning(`Saved ${b.total} messages, but no gateway is set up, so none went out`)
      else if (b.failed) toast.warning(`${b.sent} sent, ${b.failed} failed`)
      else toast.success(`Sent to ${b.sent}`)
      setChecking(null)
      onSent?.(b)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {fixed ? null : (
          <div className="grid gap-1.5">
            <Label htmlFor="mc-channel">Send by</Label>
            <NativeSelect id="mc-channel" options={channels} value={channel} onChange={(e) => (setChannel(e.target.value as Channel), setChecking(null))} />
          </div>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="mc-kind">Send to</Label>
          <NativeSelect
            id="mc-kind"
            options={kinds.map((k) => ({ value: k, label: k === 'selected' && selectedLabel ? selectedLabel : KIND_LABEL[k] }))}
            value={kind}
            onChange={(e) => (setKind(e.target.value as Kind), setChecking(null))}
          />
        </div>
        {kind === 'absent' ? (
          <div className="grid gap-1.5">
            <Label htmlFor="mc-date">Absent on</Label>
            <Input id="mc-date" type="date" max={today()} value={date} onChange={(e) => (setDate(e.target.value), setChecking(null))} />
          </div>
        ) : null}
      </div>
      {kind === 'classes' ? (
        <div className="grid gap-1.5">
          <Label>Classes and sections</Label>
          <ClassPicker value={classes} onChange={(v) => (setClasses(v), setChecking(null))} />
        </div>
      ) : null}
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="mc-body">Message</Label>
          <div className="flex flex-wrap gap-1">
            {PLACEHOLDERS.filter((p) => kind !== 'staff' || p.key === '{name}' || p.key === '{school}').map((p) => (
              <button key={p.key} type="button" className="rounded border px-1.5 py-0.5 text-xs hover:bg-muted" onClick={() => (setBody((b) => `${b}${p.key}`), setChecking(null))}>
                + {p.label}
              </button>
            ))}
          </div>
        </div>
        <Textarea id="mc-body" rows={4} maxLength={1000} value={body} onChange={(e) => (setBody(e.target.value), setChecking(null))} placeholder="Dear parent, {name} of {class} …" />
        <p className="text-xs text-muted-foreground">
          {channel === 'SMS'
            ? `${parts.length} characters · ${parts.parts} SMS each${parts.unicode ? ' (Hindi/emoji: 70 per SMS)' : ''}. Placeholders fill in per person, so real messages may be longer.`
            : `${body.length} / 1000 characters. Placeholders fill in per person.`}
        </p>
      </div>
      {checking && preview.data ? (
        <div className="grid gap-2 rounded-md border bg-muted/30 p-3 text-sm">
          <div className="flex items-center gap-2 font-medium">
            <Users className="size-4" /> {preview.data.total} {preview.data.total === 1 ? 'person' : 'people'} · {preview.data.audienceLabel}
          </div>
          {preview.data.provider === 'none' ? (
            <p className="flex items-start gap-1.5 text-xs text-warning">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> No SMS/WhatsApp gateway is set up. The messages will be saved as “Not sent” so you can see who to call.
            </p>
          ) : null}
          {preview.data.sample.map((s) => (
            <div key={s.mobile + s.toName} className="rounded border bg-background/60 p-2 text-xs">
              <div className="text-muted-foreground">
                {s.toName} · {s.mobile}
              </div>
              <div className="whitespace-pre-wrap">{s.body}</div>
            </div>
          ))}
          {preview.data.tooMany ? <p className="text-xs text-destructive">That is too many for one send; pick fewer classes.</p> : null}
        </div>
      ) : null}
      {checking && preview.error ? <p className="text-sm text-destructive">{errorMessage(preview.error)}</p> : null}
      <div className="flex justify-end gap-2">
        {checking && preview.data && preview.data.total > 0 && !preview.data.tooMany ? (
          <Button onClick={() => void doSend()} disabled={send.isPending}>
            <Send /> {send.isPending ? 'Sending…' : `Send to ${preview.data.total}`}
          </Button>
        ) : (
          <Button variant="outline" disabled={!ready || (!!checking && preview.isFetching)} onClick={() => setChecking(input)}>
            {checking && preview.isFetching ? 'Checking…' : 'Preview'}
          </Button>
        )}
      </div>
    </div>
  )
}

export function SendMessageDialog({ title, onClose, ...props }: ComposerProps & { title: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Preview shows how many people it reaches and how the first messages read before anything is sent.</DialogDescription>
        </DialogHeader>
        <MessageComposer {...props} onSent={(b) => (props.onSent?.(b), onClose())} />
      </DialogContent>
    </Dialog>
  )
}
