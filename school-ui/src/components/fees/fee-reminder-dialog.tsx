'use client'

import { useState } from 'react'
import { Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/shared/native-select'
import { useFeeDeskMutations, type ReminderPreview } from '@/lib/api/accounts'
import { errorMessage } from '@/lib/api/client'
import type { Channel } from '@/lib/api/communication'
import { useAuth } from '@/lib/auth/auth-context'

const DEFAULT_BODY = 'Dear Parent, fee of {due} for {name} ({class}) is pending for {months}. Please pay at the school office at the earliest. - {school}'
const KEYS = ['{name}', '{class}', '{father}', '{due}', '{months}', '{school}']

/** Fee reminder by SMS or WhatsApp: each family gets its own amount. Preview first, then send. */
export function FeeReminderDialog({ classIds, studentIds, minDue, label, onClose }: { classIds: string[]; studentIds: string[]; minDue: number; label: string; onClose: () => void }) {
  const { hasPermission } = useAuth()
  const channels = (['SMS', 'WhatsApp'] as Channel[]).filter((c) => hasPermission(c === 'SMS' ? 'communication.sms' : 'communication.whatsapp'))
  const [channel, setChannel] = useState<Channel>(channels[0] ?? 'SMS')
  const [body, setBody] = useState(DEFAULT_BODY)
  const [due, setDue] = useState(minDue)
  const [preview, setPreview] = useState<ReminderPreview | null>(null)
  const m = useFeeDeskMutations()
  const input = { channel, classIds, studentIds, minDue: Math.max(1, due), body }

  const runPreview = () =>
    m.previewReminder.mutate(input, {
      onSuccess: setPreview,
      onError: (e) => toast.error(errorMessage(e)),
    })
  const send = () =>
    m.sendReminder.mutate(input, {
      onSuccess: (b) => {
        toast.success(b.sent ? `Sent to ${b.sent} of ${b.total}` : b.notSent ? `Saved ${b.total} messages; no gateway is set up, so none went out` : `${b.failed} failed; retry from the ${channel} page`)
        onClose()
      },
      onError: (e) => toast.error(errorMessage(e)),
    })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Send fee reminder</DialogTitle>
          <DialogDescription>{label}. Each family is told its own amount and months.</DialogDescription>
        </DialogHeader>
        {!channels.length ? (
          <p className="text-sm text-muted-foreground">You cannot send SMS or WhatsApp. Ask the admin for the permission.</p>
        ) : (
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="rem-ch">Send by</Label>
                <NativeSelect id="rem-ch" options={channels} value={channel} onChange={(e) => { setChannel(e.target.value as Channel); setPreview(null) }} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rem-min">Only if dues are at least (₹)</Label>
                <Input id="rem-min" type="number" min={1} value={due} onChange={(e) => { setDue(Number(e.target.value)); setPreview(null) }} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rem-body">Message</Label>
              <Textarea id="rem-body" rows={4} value={body} maxLength={1000} onChange={(e) => { setBody(e.target.value); setPreview(null) }} />
              <div className="flex flex-wrap gap-1">
                {KEYS.map((k) => (
                  <button key={k} type="button" className="rounded border px-1.5 py-0.5 font-mono text-xs hover:bg-muted" onClick={() => { setBody((b) => `${b}${b.endsWith(' ') ? '' : ' '}${k}`); setPreview(null) }}>
                    {k}
                  </button>
                ))}
              </div>
            </div>
            {preview ? (
              <div className="grid gap-2 rounded-lg border p-3 text-sm">
                <p className="font-medium">
                  {preview.total} messages to {preview.students} students{preview.sms && channel === 'SMS' ? ` · ${preview.sms.parts} SMS each` : ''}
                </p>
                {preview.provider === 'none' ? <p className="text-xs text-warning">No SMS/WhatsApp gateway is set up: messages are saved but not sent.</p> : null}
                {preview.sample.map((s) => (
                  <div key={s.mobile + s.toName} className="rounded-md bg-muted/50 p-2 text-xs">
                    <p className="font-medium">
                      {s.toName} · {s.mobile}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{s.body}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {preview && preview.total > 0 ? (
            <Button onClick={send} disabled={m.sendReminder.isPending || preview.tooMany}>
              <Send data-icon="inline-start" /> Send to {preview.total}
            </Button>
          ) : (
            <Button onClick={runPreview} disabled={!channels.length || m.previewReminder.isPending || !body.trim()}>
              Preview
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
