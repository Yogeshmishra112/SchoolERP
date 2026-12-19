'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Eye, MessageSquare, Pencil, Pin, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { AUDIENCE_NAME, NOTICE_CATEGORIES, useCommunicationMutations, useNotices, type AttachmentMeta, type Channel, type Notice, type NoticeAudience } from '@/lib/api/communication'
import { useApiScope } from '@/lib/api/scope'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { classLabel, fetchClasses } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'
import { AttachmentLinks, AttachmentPicker } from './attachments'
import { SendMessageDialog } from './message-composer'
import { ErrorState } from '@/components/shared/error-state'

const today = () => new Date().toLocaleDateString('en-CA')
const STATUS_TONE: Record<Notice['status'], Tone> = { Live: 'success', Scheduled: 'info', Expired: 'neutral' }
const CAT_TONE: Record<string, Tone> = { Urgent: 'danger', Holiday: 'success', Exams: 'info', Fees: 'warning' }

export function NoticeBoardPage() {
  const { hasPermission } = useAuth()
  const [view, setView] = useState<'board' | 'all'>('board')
  const q = useNotices(view)
  const [editing, setEditing] = useState<Notice | 'new' | null>(null)
  const [reading, setReading] = useState<Notice | null>(null)
  const [deleting, setDeleting] = useState<Notice | null>(null)
  const [sending, setSending] = useState<{ notice: Notice; channel: Channel } | null>(null)
  const { removeNotice, openNotice } = useCommunicationMutations()
  const read = (n: Notice) => {
    setReading(n)
    // Opening a live notice marks it read for me.
    if (!n.read && n.status === 'Live') openNotice.mutate(n.id)
  }
  const canPost = q.data?.canPost ?? false
  const channels = (['SMS', 'WhatsApp'] as Channel[]).filter((c) => hasPermission(c === 'SMS' ? 'communication.sms' : 'communication.whatsapp'))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Notice Board" description="Notices for staff, students and parents. Staff read them here and on the dashboard; send one to families by SMS or WhatsApp.">
        {canPost ? (
          <Button onClick={() => setEditing('new')}>
            <Plus /> New notice
          </Button>
        ) : null}
      </PageHeader>
      {canPost ? (
        <div className="flex gap-2">
          <Button size="sm" variant={view === 'board' ? 'default' : 'outline'} onClick={() => setView('board')}>
            On the board
          </Button>
          <Button size="sm" variant={view === 'all' ? 'default' : 'outline'} onClick={() => setView('all')}>
            All notices (scheduled and expired too)
          </Button>
        </div>
      ) : null}
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : q.isError ? (
        <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : !q.data?.items.length ? (
        <GlassPanel>
          <EmptyState title="No notices" description={canPost ? 'Post one with New notice.' : 'Nothing on the board right now.'} />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {q.data.items.map((n) => (
            <GlassPanel key={n.id} className={cn('flex min-w-0 flex-col gap-2 p-4', !n.read && n.status === 'Live' && 'border-primary/40')}>
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="min-w-0 text-left" onClick={() => read(n)}>
                  <div className="flex items-center gap-1.5">
                    {n.pinned ? <Pin className="size-3.5 shrink-0 text-primary" aria-label="Pinned" /> : null}
                    <span className={cn('truncate font-medium', !n.read && n.status === 'Live' && 'font-semibold')}>{n.title}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(n.publishOn)}
                    {n.expiresOn ? ` – ${formatDate(n.expiresOn)}` : ''} · {n.audienceLabel} · {n.createdByName}
                  </div>
                </button>
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  <StatusBadge tone={CAT_TONE[n.category] ?? 'neutral'}>{n.category}</StatusBadge>
                  {view === 'all' ? <StatusBadge tone={STATUS_TONE[n.status]}>{n.status}</StatusBadge> : null}
                </div>
              </div>
              <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{n.body}</p>
              <AttachmentLinks files={n.attachments} />
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Eye className="size-3.5" />
                  {n.readers !== null ? `${n.reads} of ${n.readers} logins read it` : 'For students and parents'}
                  {n.sentBy.length ? ` · sent by ${[...new Set(n.sentBy)].join(' and ')}` : ''}
                </span>
                <span className="flex gap-1">
                  {channels.map((c) => (
                    <Button key={c} size="sm" variant="ghost" onClick={() => setSending({ notice: n, channel: c })}>
                      <MessageSquare /> {c}
                    </Button>
                  ))}
                  {n.canEdit ? (
                    <>
                      <Button size="sm" variant="ghost" aria-label={`Edit ${n.title}`} onClick={() => setEditing(n)}>
                        <Pencil />
                      </Button>
                      <Button size="sm" variant="ghost" aria-label={`Delete ${n.title}`} onClick={() => setDeleting(n)}>
                        <Trash2 />
                      </Button>
                    </>
                  ) : null}
                </span>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}
      {editing ? <NoticeDialog notice={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
      {reading ? <ReadDialog notice={reading} onClose={() => setReading(null)} /> : null}
      {sending ? (
        <SendMessageDialog
          title={`Send “${sending.notice.title}” by ${sending.channel}`}
          channel={sending.channel}
          noticeId={sending.notice.id}
          initialBody={`${sending.notice.title}: ${sending.notice.body}`.slice(0, 1000)}
          initialAudience={sending.notice.audience === 'staff' ? { type: 'staff' } : { type: 'students', classes: sending.notice.classIds.map((classId) => ({ classId, section: null })) }}
          onClose={() => setSending(null)}
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this notice?"
        description={deleting ? `“${deleting.title}” comes off the board. Messages already sent stay in the SMS/WhatsApp history.` : ''}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          try {
            await removeNotice.mutateAsync(deleting!.id)
            toast.success('Notice deleted')
          } catch (e) {
            toast.error(errorMessage(e))
          }
          setDeleting(null)
        }}
      />
    </div>
  )
}

function ReadDialog({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{notice.title}</DialogTitle>
          <DialogDescription>
            {notice.category} · {formatDate(notice.publishOn)} · {notice.audienceLabel} · {notice.createdByName}
          </DialogDescription>
        </DialogHeader>
        <p className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap text-sm">{notice.body}</p>
        <AttachmentLinks files={notice.attachments} />
      </DialogContent>
    </Dialog>
  )
}

function NoticeDialog({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  const { scope, enabled } = useApiScope()
  const classes = useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
  const [v, setV] = useState({
    title: notice?.title ?? '',
    body: notice?.body ?? '',
    category: notice?.category ?? 'General',
    audience: notice?.audience ?? ('all' as NoticeAudience),
    classIds: notice?.classIds ?? [],
    publishOn: notice?.publishOn ?? today(),
    expiresOn: notice?.expiresOn ?? '',
    pinned: notice?.pinned ?? false,
  })
  const [files, setFiles] = useState<AttachmentMeta[]>(notice?.attachments ?? [])
  const { saveNotice } = useCommunicationMutations()

  async function save() {
    try {
      await saveNotice.mutateAsync({ ...(notice ? { id: notice.id } : {}), ...v, classIds: v.audience === 'students' ? v.classIds : [], expiresOn: v.expiresOn || null, attachmentIds: files.map((f) => f.id) })
      toast.success(notice ? 'Notice updated' : v.publishOn > today() ? `Notice scheduled for ${formatDate(v.publishOn)}` : 'Notice posted')
      onClose()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{notice ? 'Edit notice' : 'New notice'}</DialogTitle>
          <DialogDescription>A notice with a later publish date stays hidden until that day; one past its expiry date comes off the board.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="n-title">Title</Label>
            <Input id="n-title" maxLength={160} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="n-body">Notice</Label>
            <Textarea id="n-body" rows={6} maxLength={5000} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="n-cat">Category</Label>
            <NativeSelect id="n-cat" options={[...NOTICE_CATEGORIES]} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="n-aud">For</Label>
            <NativeSelect
              id="n-aud"
              options={(Object.keys(AUDIENCE_NAME) as NoticeAudience[]).map((k) => ({ value: k, label: AUDIENCE_NAME[k] }))}
              value={v.audience}
              onChange={(e) => setV({ ...v, audience: e.target.value as NoticeAudience })}
            />
          </div>
          {v.audience === 'students' ? (
            <div className="grid gap-1.5 sm:col-span-2">
              <Label>Classes (none chosen = every class)</Label>
              <div className="flex flex-wrap gap-1">
                {(classes.data ?? []).map((c) => {
                  const on = v.classIds.includes(c.id)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={cn('rounded-md border px-2 py-0.5 text-xs', on ? 'border-primary bg-primary/15 text-primary' : 'hover:bg-muted')}
                      onClick={() => setV({ ...v, classIds: on ? v.classIds.filter((x) => x !== c.id) : [...v.classIds, c.id] })}
                    >
                      {classLabel(c)}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="n-pub">Publish on</Label>
            <Input id="n-pub" type="date" value={v.publishOn} onChange={(e) => setV({ ...v, publishOn: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="n-exp">Expires on (optional)</Label>
            <Input id="n-exp" type="date" min={v.publishOn} value={v.expiresOn} onChange={(e) => setV({ ...v, expiresOn: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={v.pinned} onCheckedChange={(c) => setV({ ...v, pinned: c === true })} /> Pin to the top of the board
          </label>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Attachments</Label>
            <AttachmentPicker value={files} onChange={setFiles} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!v.title.trim() || !v.body.trim() || saveNotice.isPending} onClick={() => void save()}>
            {notice ? 'Save' : 'Post notice'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
