'use client'

import { useState } from 'react'
import QRCode from 'qrcode'
import { useQuery } from '@tanstack/react-query'
import { Ban, CheckCircle2, Copy, Download, ExternalLink, KeyRound, Printer, Search, Smartphone, UserCheck, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { NativeSelect } from '@/components/shared/native-select'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { parentAppUrl, useParentMutations, useParentOverview, useStudentsWithoutMobile, type IssuedLogin, type ParentOverview, type ParentRow, type ParentStatus } from '@/lib/api/parents'
import { formatDate } from '@/lib/format'

const STATUS_OPTIONS = [
  { value: 'all', label: 'All families' },
  { value: 'waiting', label: 'Not signed in yet' },
  { value: 'signed-in', label: 'Signed in' },
  { value: 'blocked', label: 'Blocked' },
]

/** "K7MP4RQX" → "K7MP-4RQX": easier to read off a slip. */
const grouped = (p: string) => p.replace(/(.{4})(?=.)/g, '$1-')

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** One slip per family, printed from a separate window so the app's own layout never gets in the way. */
function printSlips(logins: IssuedLogin[], school: { name: string; shortName: string }, link: string, qr?: string) {
  const w = window.open('', '_blank', 'width=900,height=700')
  if (!w) {
    toast.error('Allow pop-ups for this site to print the slips')
    return
  }
  const slips = logins
    .map(
      (l) => `<section class="slip">
  ${qr ? `<img class="qr" src="${qr}" alt="">` : ""}<h2>${esc(school.name)} · Parent app</h2>
  <p class="for">For <b>${esc(l.name)}</b> — ${esc(l.children.join(', ') || 'your children')}</p>
  <table><tr><td>Open</td><td><b>${esc(link)}</b></td></tr>
  <tr><td>Mobile number</td><td><b>${esc(l.mobile)}</b></td></tr>
  <tr><td>First password</td><td class="pw">${esc(grouped(l.tempPassword))}</td></tr></table>
  <ol><li>Scan the QR code or open the link on your phone, and sign in with the mobile number and first password.</li>
  <li>Set your own password (at least 8 characters, with a letter and a number).</li>
  <li>Install it: Chrome menu › <i>Install app</i> or <i>Add to Home screen</i> (iPhone: Share › <i>Add to Home Screen</i>). It appears as <b>${esc(school.shortName)}</b>.</li></ol>
  <p class="note">The first password works until you set your own. Lost it? Ask the school office for a new one.</p>
</section>`,
    )
    .join('')
  w.document.write(`<!doctype html><html><head><title>Parent app slips · ${esc(school.shortName)}</title><style>
  body{font-family:system-ui,Segoe UI,Arial,sans-serif;margin:0;padding:12px;color:#111}
  .slip{border:1px dashed #888;border-radius:8px;padding:12px 16px;margin:0 0 12px;break-inside:avoid;page-break-inside:avoid;overflow:hidden}.qr{float:right;width:96px;height:96px;margin:0 0 6px 12px}
  h2{font-size:15px;margin:0 0 4px}.for{margin:0 0 8px;font-size:13px}
  table{border-collapse:collapse;font-size:13px;margin-bottom:6px}td{padding:2px 12px 2px 0;vertical-align:top}
  .pw{font:700 18px ui-monospace,Consolas,monospace;letter-spacing:2px}
  ol{margin:4px 0;padding-left:18px;font-size:12px}.note{font-size:11px;color:#555;margin:4px 0 0}
  @media print{body{padding:0}}
</style></head><body>${slips}<script>window.onload=()=>window.print()</script></body></html>`)
  w.document.close()
}

/** A notice-board / WhatsApp poster: the QR code, the link and how to sign in. */
function printPoster(school: { name: string; shortName: string }, link: string, qr: string) {
  const w = window.open('', '_blank', 'width=800,height=1000')
  if (!w) return void toast.error('Allow pop-ups for this site to print the poster')
  w.document.write(`<!doctype html><html><head><title>Parent app · ${esc(school.shortName)}</title><style>
  body{font-family:system-ui,Segoe UI,Arial,sans-serif;text-align:center;color:#111;padding:32px}
  h1{font-size:28px;margin:0}h2{font-size:20px;font-weight:500;margin:6px 0 20px}
  img.qr{width:320px;height:320px}.link{font:600 18px ui-monospace,Consolas,monospace;margin:12px 0 24px;word-break:break-all}
  ol{text-align:left;max-width:520px;margin:0 auto;font-size:16px;line-height:1.6}
</style></head><body><h1>${esc(school.name)}</h1><h2>Parent app · <b>${esc(school.shortName)}</b></h2>
<img class="qr" src="${qr}" alt=""><div class="link">${esc(link)}</div>
<ol><li>Scan the QR code with your phone camera, or open the link.</li>
<li>Sign in with your mobile number registered with the school and the first password from the school office.</li>
<li>Set your own password.</li>
<li>Install it: Chrome menu › <i>Install app</i> / <i>Add to Home screen</i> (iPhone: Share › <i>Add to Home Screen</i>).</li></ol>
<script>window.onload=()=>window.print()</script></body></html>`)
  w.document.close()
}

function downloadCsv(logins: IssuedLogin[], link: string, shortName: string) {
  const rows = [['Parent', 'Mobile', 'Children', 'First password', 'Parent app'], ...logins.map((l) => [l.name, l.mobile, l.children.join('; '), grouped(l.tempPassword), link])]
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }))
  a.download = `parent-logins-${shortName}.csv`
  a.click()
}

/** The passwords just issued: shown once, to print or download now. */
function IssuedDialog({ logins, school, link, qr, onClose }: { logins: IssuedLogin[]; school: { name: string; shortName: string }; link: string; qr?: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{logins.length === 1 ? 'New first password' : `${logins.length} parent logins created`}</DialogTitle>
          <DialogDescription>
            Print the slips or download the list <b>now</b>: these passwords are shown only once. A family that loses its slip can be given a new password with Reset.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-80 overflow-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Parent</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Children</TableHead>
                <TableHead>First password</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logins.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium">{l.name}</TableCell>
                  <TableCell className="tabular-nums">{l.mobile}</TableCell>
                  <TableCell className="text-xs">{l.children.join(', ')}</TableCell>
                  <TableCell className="font-mono font-semibold tracking-wider">{grouped(l.tempPassword)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadCsv(logins, link, school.shortName)}>
            <Download /> Download list
          </Button>
          <Button variant="outline" onClick={() => printSlips(logins, school, link, qr)}>
            <Printer /> Print slips
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function WithoutMobileDialog({ onClose }: { onClose: () => void }) {
  const list = useStudentsWithoutMobile(true)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Students without a usable mobile number</DialogTitle>
          <DialogDescription>Their family gets a login once the student record has a 10-digit mobile number (Students › open the student › edit). Then press Create parent logins again.</DialogDescription>
        </DialogHeader>
        <div className="max-h-96 overflow-auto rounded-lg border">
          {list.isLoading ? (
            <Skeleton className="h-32" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Class</TableHead>
                  <TableHead>Mobile on record</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(list.data ?? []).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-muted-foreground">{s.admissionNo}</div>
                    </TableCell>
                    <TableCell className="text-xs">{s.classLabel ? `${s.classLabel} ${s.section ?? ''}` : '—'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{s.mobile || 'none'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The name under the icon on parents' phones, chosen by the school. Empty goes back to the Short Name. */
function AppNameEditor({ school }: { school: ParentOverview['school'] }) {
  const { setAppName } = useParentMutations()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const save = (name: string | null) =>
    setAppName.mutate(name, {
      onSuccess: (r) => {
        setEditing(false)
        toast.success(`The parent app is now called ${r.shortName}. New installs use it; phones that already installed it update within a day or two.`)
      },
      onError: (e) => toast.error(errorMessage(e)),
    })
  if (!editing)
    return (
      <p className="text-xs text-muted-foreground">
        App name on phones: <b className="text-foreground">{school.shortName}</b>
        {school.appName ? '' : school.schoolShortName ? ' (your Short Name)' : ' (from the school name)'}.{' '}
        <button
          className="font-medium text-primary underline"
          onClick={() => {
            setValue(school.appName ?? school.shortName)
            setEditing(true)
          }}
        >
          Change
        </button>{' '}
        · The icon is your school logo (Settings › School Profile).
      </p>
    )
  return (
    <form
      className="mt-1 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        save(value.trim() || null)
      }}
    >
      <Input aria-label="App name" className="h-8 w-44" maxLength={20} value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. KDCA" autoFocus />
      <Button size="sm" type="submit" disabled={setAppName.isPending}>
        Save
      </Button>
      {school.appName ? (
        <Button size="sm" type="button" variant="ghost" disabled={setAppName.isPending} onClick={() => save(null)}>
          Use Short Name
        </Button>
      ) : null}
      <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      <span className="w-full text-xs text-muted-foreground">Short is best: phones show about 12 letters under the icon.</span>
    </form>
  )
}

function statusOf(r: ParentRow) {
  if (!r.active) return <StatusBadge tone="danger">Blocked</StatusBadge>
  if (r.mustChangePassword) return <StatusBadge tone="warning">Not signed in yet</StatusBadge>
  return <StatusBadge tone="success">Signed in</StatusBadge>
}

export function ParentLoginsPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<ParentStatus>('all')
  const [page, setPage] = useState(1)
  const overview = useParentOverview({ search, status, page })
  const { sync, reset, setActive } = useParentMutations()
  const [issued, setIssued] = useState<IssuedLogin[] | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'reset' | 'block' | 'unblock'; row: ParentRow } | null>(null)
  const [noMobile, setNoMobile] = useState(false)
  const d = overview.data
  const link = d ? parentAppUrl(d.school.code) : ''
  const qr = useQuery({ queryKey: ['parent-app-qr', link], queryFn: () => QRCode.toDataURL(link, { margin: 1, width: 480, errorCorrectionLevel: 'M' }), enabled: !!link, staleTime: Infinity })

  const runSync = () =>
    sync.mutate(undefined, {
      onSuccess: (r) => {
        const parts = [r.created.length ? `${r.created.length} new logins` : 'No new families', r.linked ? `${r.linked} children linked` : '', r.unlinked ? `${r.unlinked} links removed` : ''].filter(Boolean)
        toast.success(parts.join(' · '))
        if (r.created.length) setIssued(r.created)
      },
      onError: (e) => toast.error(errorMessage(e)),
    })

  const act = () => {
    if (!confirm) return
    const { kind, row } = confirm
    if (kind === 'reset')
      reset.mutate(row.id, {
        onSuccess: (r) => {
          setConfirm(null)
          setIssued([r])
        },
        onError: (e) => toast.error(errorMessage(e)),
      })
    else
      setActive.mutate(
        { id: row.id, active: kind === 'unblock' },
        {
          onSuccess: () => {
            toast.success(kind === 'block' ? `${row.name}'s sign-in is blocked` : `${row.name} can sign in again`)
            setConfirm(null)
          },
          onError: (e) => toast.error(errorMessage(e)),
        },
      )
  }

  if (overview.isError && !d) return <ErrorState description={errorMessage(overview.error)} onRetry={() => void overview.refetch()} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Parent Logins" description="One login per family: every student with the same mobile number is under one sign-in. Parents see only their own children, in your school's own parent app.">
        <Button disabled={!d || sync.isPending} onClick={runSync}>
          <UserPlus /> {sync.isPending ? 'Creating…' : d?.counts.pendingFamilies ? `Create parent logins (${d.counts.pendingFamilies} new)` : 'Create parent logins'}
        </Button>
      </PageHeader>

      {d ? (
        <GlassPanel className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            {qr.data ? (
              // eslint-disable-next-line @next/next/no-img-element -- generated data URL
              <img src={qr.data} alt="QR code for the parent app" width={88} height={88} className="size-22 shrink-0 rounded-lg border bg-white p-1" />
            ) : (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Smartphone className="size-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium">
                Your parent app · installs on phones as <b>{d.school.shortName}</b>
              </p>
              <p className="truncate font-mono text-sm text-primary">{link}</p>
              <p className="text-xs text-muted-foreground">Parents scan the QR code or open the link. Put the poster on the notice board or send it on WhatsApp groups.</p>
              <AppNameEditor school={d.school} />
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(link).then(() => toast.success('Link copied'))
              }}
            >
              <Copy /> Copy link
            </Button>
            <Button size="sm" variant="outline" disabled={!qr.data} onClick={() => qr.data && printPoster(d.school, link, qr.data)}>
              <Printer /> QR poster
            </Button>
            <Button size="sm" variant="outline" disabled={!qr.data} render={<a href={qr.data} download={`parent-app-qr-${d.school.shortName}.png`} />} nativeButton={false}>
              <Download /> QR image
            </Button>
            <Button size="sm" variant="outline" render={<a href={link} target="_blank" rel="noreferrer" />} nativeButton={false}>
              <ExternalLink /> Open
            </Button>
          </div>
        </GlassPanel>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Families with a login" value={d?.counts.total ?? 0} icon={Users} tone="primary" loading={!d} />
        <StatCard label="Not signed in yet" value={d?.counts.waiting ?? 0} icon={KeyRound} tone="warning" loading={!d} hint="Still on the first password" />
        <StatCard label="Signed in" value={d?.counts.signedIn ?? 0} icon={UserCheck} tone="success" loading={!d} />
        <StatCard label="Blocked" value={d?.counts.blocked ?? 0} icon={Ban} tone="neutral" loading={!d} />
      </div>

      {d && (d.counts.pendingFamilies > 0 || d.counts.studentsWithoutMobile > 0 || d.counts.unlinkedStudents > 0) ? (
        <div className="flex flex-col gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          {d.counts.pendingFamilies > 0 ? <p>{d.counts.pendingFamilies} families do not have a login yet. Press Create parent logins.</p> : null}
          {d.counts.unlinkedStudents > 0 && !d.counts.pendingFamilies ? <p>Some students were added or changed since the last run. Press Create parent logins to link them to their family.</p> : null}
          {d.counts.studentsWithoutMobile > 0 ? (
            <p>
              {d.counts.studentsWithoutMobile} students have no usable mobile number, so their family cannot get a login yet.{' '}
              <button className="font-medium underline" onClick={() => setNoMobile(true)}>
                See the list
              </button>
            </p>
          ) : null}
        </div>
      ) : d && d.counts.total ? (
        <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-4" /> Every family with a mobile number has a login.
        </p>
      ) : null}

      <GlassPanel className="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search parent, mobile or child"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <NativeSelect
            aria-label="Status"
            className="w-48"
            options={STATUS_OPTIONS}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as ParentStatus)
              setPage(1)
            }}
          />
        </div>
        {!d ? (
          <Skeleton className="m-3 h-40" />
        ) : !d.items.length ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{d.counts.total ? 'No family matches.' : 'No parent logins yet. Press Create parent logins to make one for every family.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table framed={false}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Parent</TableHead>
                  <TableHead>Mobile (sign-in)</TableHead>
                  <TableHead>Children</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last sign-in</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="tabular-nums">{r.mobile}</TableCell>
                    <TableCell className="max-w-72 text-xs">{r.children.length ? r.children.join(', ') : <span className="text-muted-foreground">No children linked</span>}</TableCell>
                    <TableCell>{statusOf(r)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.lastLoginAt ? formatDate(r.lastLoginAt.slice(0, 10)) : 'Never'}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button size="xs" variant="outline" onClick={() => setConfirm({ kind: 'reset', row: r })}>
                        <KeyRound /> Reset password
                      </Button>{' '}
                      <Button size="xs" variant="ghost" onClick={() => setConfirm({ kind: r.active ? 'block' : 'unblock', row: r })}>
                        {r.active ? 'Block' : 'Unblock'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {d && d.total > d.pageSize ? (
          <div className="flex items-center justify-between border-t p-3 text-sm">
            <span className="text-muted-foreground">
              {(d.page - 1) * d.pageSize + 1}–{Math.min(d.page * d.pageSize, d.total)} of {d.total}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" disabled={d.page * d.pageSize >= d.total} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </GlassPanel>

      {issued && d ? <IssuedDialog logins={issued} school={d.school} link={link} qr={qr.data} onClose={() => setIssued(null)} /> : null}
      {noMobile ? <WithoutMobileDialog onClose={() => setNoMobile(false)} /> : null}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.kind === 'reset' ? `New first password for ${confirm.row.name}?` : confirm?.kind === 'block' ? `Block ${confirm?.row.name}?` : `Unblock ${confirm?.row.name}?`}
        description={
          confirm?.kind === 'reset'
            ? `Their current password stops working and their phones are signed out. You get a new first password for ${confirm.row.mobile} to give them.`
            : confirm?.kind === 'block'
              ? 'They are signed out at once and cannot sign in until you unblock them.'
              : 'They can sign in again with their existing password.'
        }
        confirmLabel={confirm?.kind === 'reset' ? 'Reset password' : confirm?.kind === 'block' ? 'Block' : 'Unblock'}
        destructive={confirm?.kind === 'block'}
        loading={reset.isPending || setActive.isPending}
        onConfirm={act}
      />
    </div>
  )
}
