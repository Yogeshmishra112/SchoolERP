'use client'

import { useState } from 'react'
import { RotateCcw, Save, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { RowActions } from '@/components/shared/table-parts'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge, type Tone } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { useBatch, useBatches, useCommunicationMutations, useMessagingSettings, type Channel, type MessagingSettings } from '@/lib/api/communication'
import { formatDate } from '@/lib/format'
import { MessageComposer } from './message-composer'
import { ErrorState } from '@/components/shared/error-state'

const STATUS_TONE: Record<string, Tone> = { Sent: 'success', Failed: 'danger', 'Not sent': 'warning' }
const when = (iso: string) => `${formatDate(iso.slice(0, 10))} ${new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`

export function MessagingPage({ channel }: { channel: Channel }) {
  const settings = useMessagingSettings()
  const [tab, setTab] = useState('compose')
  const off = settings.data && (channel === 'SMS' ? !settings.data.smsEnabled : !settings.data.whatsappEnabled)
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={channel === 'SMS' ? 'Text SMS' : 'WhatsApp Message'}
        description={`Send ${channel === 'SMS' ? 'SMS' : 'WhatsApp messages'} to families or staff through your school's own gateway. Every send is kept with who got it.`}
      />
      {settings.data?.provider === 'none' ? (
        <GlassPanel className="border-warning/40 p-3 text-sm">
          No gateway is set up yet, so messages are saved as <b>Not sent</b> and nothing goes out.{' '}
          {settings.data.canEdit ? 'Set one up on the Gateway tab.' : 'Ask the admin to set one up.'}
        </GlassPanel>
      ) : null}
      {off ? <GlassPanel className="border-warning/40 p-3 text-sm">{channel} is turned off in the gateway settings.</GlassPanel> : null}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="compose">Compose</TabsTrigger>
          <TabsTrigger value="sent">Sent</TabsTrigger>
          <TabsTrigger value="gateway">Gateway</TabsTrigger>
        </TabsList>
        <TabsContent value="compose" className="mt-4">
          <GlassPanel className="max-w-3xl p-4">
            <MessageComposer channel={channel} onSent={() => setTab('sent')} />
          </GlassPanel>
        </TabsContent>
        <TabsContent value="sent" className="mt-4">
          <SentTab channel={channel} />
        </TabsContent>
        <TabsContent value="gateway" className="mt-4">
          {settings.isLoading ? <Skeleton className="h-40" /> : settings.isError ? <ErrorState description={errorMessage(settings.error)} onRetry={() => void settings.refetch()} /> : settings.data ? <GatewayTab settings={settings.data} /> : <p className="text-sm text-destructive">{errorMessage(settings.error)}</p>}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function SentTab({ channel }: { channel: Channel }) {
  const q = useBatches(channel)
  const [open, setOpen] = useState<string | null>(null)
  return (
    <GlassPanel className="min-w-0 overflow-x-auto p-0">
      {q.isLoading ? (
        <div className="p-4">
          <Skeleton className="h-40" />
        </div>
      ) : q.isError ? (
        <ErrorState description={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState title="Nothing sent yet" description={`${channel} messages you send show here with how many got through.`} />
      ) : (
        <Table framed={false}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Sent on</TableHead>
              <TableHead>To</TableHead>
              <TableHead>Message</TableHead>
              <TableHead className="text-right">People</TableHead>
              <TableHead>Result</TableHead>
              <TableHead className="no-print">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {q.data.map((b) => (
              <TableRow key={b.id} className="align-top">
                <TableCell className="whitespace-nowrap text-xs">
                  {when(b.createdAt)}
                  <div className="text-muted-foreground">{b.createdByName}</div>
                </TableCell>
                <TableCell>{b.audienceLabel}</TableCell>
                <TableCell className="max-w-md min-w-60 text-xs whitespace-normal">
                  <div className="line-clamp-2">{b.body}</div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{b.total}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="flex flex-wrap gap-1">
                    {b.sent ? <StatusBadge tone="success">{b.sent} sent</StatusBadge> : null}
                    {b.failed ? <StatusBadge tone="danger">{b.failed} failed</StatusBadge> : null}
                    {b.notSent ? <StatusBadge tone="warning">{b.notSent} not sent</StatusBadge> : null}
                  </div>
                </TableCell>
                <TableCell className="no-print">
                  <RowActions actions={[{ label: 'View', onClick: () => setOpen(b.id) }]} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {open ? <BatchDialog id={open} onClose={() => setOpen(null)} /> : null}
    </GlassPanel>
  )
}

function BatchDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useBatch(id)
  const { retry } = useCommunicationMutations()
  const b = q.data
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{b ? `${b.channel} to ${b.audienceLabel}` : 'Message'}</DialogTitle>
          <DialogDescription>{b ? `${when(b.createdAt)} by ${b.createdByName}` : ''}</DialogDescription>
        </DialogHeader>
        {!b ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="grid gap-3">
            <p className="whitespace-pre-wrap rounded-md border bg-muted/30 p-2 text-sm">{b.body}</p>
            <div className="max-h-80 overflow-y-auto rounded-md border">
              <Table framed={false}>
                <TableBody>
                  {b.messages.map((m) => (
                    <TableRow key={m.id} className="align-top">
                      <TableCell>
                        {m.toName}
                        <div className="text-xs text-muted-foreground">{m.mobile}</div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={STATUS_TONE[m.status] ?? 'neutral'}>{m.status}</StatusBadge>
                        {m.error && m.status === 'Failed' ? <div className="mt-0.5 text-xs text-muted-foreground">{m.error}</div> : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {b.failed ? (
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  disabled={retry.isPending}
                  onClick={() =>
                    retry.mutateAsync(id).then(
                      (r) => toast.success(`${r.sent} sent, ${r.failed} still failed`),
                      (e: unknown) => toast.error(errorMessage(e)),
                    )
                  }
                >
                  <RotateCcw /> Try the {b.failed} failed again
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function GatewayTab({ settings }: { settings: MessagingSettings }) {
  const [v, setV] = useState({ ...settings, webhookUrl: settings.webhookUrl ?? '', smsSender: settings.smsSender ?? '' })
  const [secret, setSecret] = useState('')
  const [testTo, setTestTo] = useState('')
  const { saveSettings, test } = useCommunicationMutations()
  const ro = !settings.canEdit

  async function save() {
    try {
      await saveSettings.mutateAsync({
        provider: v.provider,
        webhookUrl: v.webhookUrl || null,
        smsSender: v.smsSender || null,
        smsEnabled: v.smsEnabled,
        whatsappEnabled: v.whatsappEnabled,
        ...(secret ? { webhookSecret: secret } : {}),
      })
      setSecret('')
      toast.success('Gateway settings saved')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <GlassPanel className="grid max-w-3xl gap-4 p-4">
      <p className="text-sm text-muted-foreground">
        School AI does not sell SMS. Your school keeps its own SMS or WhatsApp provider (and its DLT templates); a small relay at the URL below receives one signed POST per message and passes it on.
        {ro ? ' Only the admin can change these settings.' : ''}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="gw-provider">Gateway</Label>
          <NativeSelect
            id="gw-provider"
            disabled={ro}
            options={[
              { value: 'none', label: 'None (save messages, send nothing)' },
              { value: 'webhook', label: 'My gateway (webhook)' },
            ]}
            value={v.provider}
            onChange={(e) => setV({ ...v, provider: e.target.value as MessagingSettings['provider'] })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="gw-sender">SMS sender ID</Label>
          <Input id="gw-sender" disabled={ro} maxLength={6} placeholder="GRNFLD" value={v.smsSender} onChange={(e) => setV({ ...v, smsSender: e.target.value.toUpperCase() })} />
        </div>
        {v.provider === 'webhook' ? (
          <>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="gw-url">Gateway URL</Label>
              <Input id="gw-url" disabled={ro} placeholder="https://sms.yourschool.in/send" value={v.webhookUrl} onChange={(e) => setV({ ...v, webhookUrl: e.target.value })} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="gw-secret">Signing secret</Label>
              <Input id="gw-secret" type="password" autoComplete="new-password" disabled={ro} placeholder={settings.hasSecret ? 'Saved; type a new one to replace it' : 'At least 16 characters'} value={secret} onChange={(e) => setSecret(e.target.value)} />
              <p className="text-xs text-muted-foreground">
                Each POST carries <code>X-Signature: sha256=&lt;HMAC of the body&gt;</code> so your relay can tell it came from here. The body is JSON: id, channel, to (+91…), sender, body.
              </p>
            </div>
          </>
        ) : null}
        <label className="flex items-center gap-2 text-sm">
          <Switch disabled={ro} checked={v.smsEnabled} onCheckedChange={(c) => setV({ ...v, smsEnabled: c })} /> SMS on
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch disabled={ro} checked={v.whatsappEnabled} onCheckedChange={(c) => setV({ ...v, whatsappEnabled: c })} /> WhatsApp on
        </label>
      </div>
      {ro ? null : (
        <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-3">
          <div className="flex items-end gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="gw-test">Send a test to</Label>
              <Input id="gw-test" className="w-40" inputMode="numeric" maxLength={10} placeholder="10-digit mobile" value={testTo} onChange={(e) => setTestTo(e.target.value.replace(/\D/g, ''))} />
            </div>
            <Button
              variant="outline"
              disabled={testTo.length !== 10 || test.isPending}
              onClick={() =>
                test.mutateAsync({ channel: 'SMS', mobile: testTo }).then(
                  (r) => (r.status === 'Sent' ? toast.success('The gateway accepted the test') : toast.warning(`${r.status}: ${r.error ?? ''}`)),
                  (e: unknown) => toast.error(errorMessage(e)),
                )
              }
            >
              <Send /> Test
            </Button>
          </div>
          <Button onClick={() => void save()} disabled={saveSettings.isPending}>
            <Save /> Save
          </Button>
        </div>
      )}
    </GlassPanel>
  )
}
