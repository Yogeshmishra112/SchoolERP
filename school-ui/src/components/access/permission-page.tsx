'use client'

import { useMemo, useState } from 'react'
import { KeyRound, RotateCcw, Search, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/page-header'
import { GlassPanel } from '@/components/shared/glass-panel'
import { ErrorState } from '@/components/shared/error-state'
import { NativeSelect } from '@/components/shared/native-select'
import { StatusBadge } from '@/components/shared/status-badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errorMessage } from '@/lib/api/client'
import { useAccessOverview, useSetStaffAccess, type AccessOverview, type AccessOverviewRow } from '@/lib/api/staff'
import { cn } from '@/lib/utils'

/** What each permission lets a person do, in plain words. Unknown keys fall back to the key. */
const LABEL: Record<string, string> = {
  'admission.view': 'See enquiries and admissions',
  'admission.manage': 'Manage enquiries, counselors and form fees',
  'students.view': 'See students',
  'students.edit': 'Add and edit students, bulk edit',
  'students.promote': 'Promote students, roll numbers',
  'students.certificate': 'Issue certificates',
  'students.tc': 'Issue transfer certificates (TC)',
  'students.parents': 'Create and reset parent app logins',
  'attendance.view': 'See attendance',
  'attendance.mark': 'Mark attendance',
  'attendance.manage': 'Manage attendance and class teachers',
  'transport.view': 'See transport',
  'transport.fee': 'Transport fees and routes',
  'fees.view': 'See fees and dues',
  'fees.collect': 'Collect fees',
  'fees.discount': 'Give discounts',
  'fees.structure': 'Set fee structures',
  'fees.report': 'Fee reports and old dues',
  'ledger.view': 'See collections and expenses',
  'ledger.report': 'Ledger reports',
  'academics.view': 'See timetable, homework and syllabus',
  'academics.manage': 'Manage timetable, homework and syllabus',
  'exams.view': 'See exams, enter own marks',
  'exams.manage': 'Manage exams and publish results',
  'design.view': 'Design Studio',
  'reception.view': 'Reception: visitors, staff attendance',
  'hr.view': 'Staff records and attendance',
  'hr.payroll': 'Payroll and salaries',
  'communication.notice': 'Post notices',
  'communication.sms': 'Send SMS',
  'communication.whatsapp': 'Send WhatsApp',
  'school.manage': 'School set-up: sessions, classes, billing',
  'access.manage': 'Change staff permissions (this page)',
  'biometric.view': 'Bio-metric devices and punches',
  'website.manage': 'School website',
  'gateway.view': 'See online payments',
  'gateway.manage': 'Configure the payment gateway',
  'settings.manage': 'School settings',
}
const label = (p: string) => LABEL[p] ?? p

const ROLE_NAME: Record<string, string> = {
  admin: 'Admin',
  principal: 'Principal',
  teacher: 'Teacher',
  receptionist: 'Receptionist',
  accountant: 'Accountant',
  hr: 'HR',
  other_staff: 'Other staff',
}
const roleName = (r: string) => ROLE_NAME[r] ?? r

function modulesOf(perms: string[], groups: AccessOverview['groups']): string[] {
  const held = new Set(perms)
  const names = Object.entries(groups)
    .filter(([, ps]) => ps.some((p) => held.has(p)))
    .map(([m]) => m)
  return names.length === Object.keys(groups).length ? ['All modules'] : names
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

/** Access Control › Permission: who can do what, from the school's real staff logins. */
export function PermissionPage() {
  const { data, isLoading, isError, error, refetch } = useAccessOverview()
  const [editing, setEditing] = useState<AccessOverviewRow | null>(null)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Permission" description="Who can sign in and what each staff member can do. A new login starts with its role's defaults; change any person's permissions here." />
      {isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : isError || !data ? (
        <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <Tabs defaultValue="staff">
          <TabsList>
            <TabsTrigger value="staff">Staff Permission</TabsTrigger>
            <TabsTrigger value="by-permission">Staff by Permission</TabsTrigger>
            <TabsTrigger value="roles">Role defaults</TabsTrigger>
          </TabsList>
          <TabsContent value="staff">
            <StaffTab data={data} onEdit={setEditing} />
          </TabsContent>
          <TabsContent value="by-permission">
            <ByPermissionTab data={data} onEdit={setEditing} />
          </TabsContent>
          <TabsContent value="roles">
            <RolesTab data={data} />
          </TabsContent>
        </Tabs>
      )}
      {editing && data ? <EditDialog row={editing} data={data} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

function LoginBadge({ row }: { row: AccessOverviewRow }) {
  if (!row.hasLogin) return <StatusBadge tone="neutral">No login</StatusBadge>
  return row.enabled ? <StatusBadge tone="success">Can sign in</StatusBadge> : <StatusBadge tone="warning">Login off</StatusBadge>
}

function StaffTab({ data, onEdit }: { data: AccessOverview; onEdit: (r: AccessOverviewRow) => void }) {
  const [q, setQ] = useState('')
  const [only, setOnly] = useState('All staff')
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return data.staff.filter(
      (r) =>
        (!s || `${r.name} ${r.empCode} ${r.designation ?? ''} ${r.login ?? ''}`.toLowerCase().includes(s)) &&
        (only === 'All staff' || (only === 'With login' ? r.hasLogin : !r.hasLogin)),
    )
  }, [data.staff, q, only])
  const withLogin = data.staff.filter((r) => r.hasLogin && r.enabled).length

  return (
    <GlassPanel className="mt-3 flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search staff by name, code or email" aria-label="Search staff" className="pl-9" />
        </div>
        <NativeSelect aria-label="Show" options={['All staff', 'With login', 'Without login']} value={only} onChange={(e) => setOnly(e.target.value)} className="w-40" />
        <p className="ml-auto text-sm text-muted-foreground">
          {withLogin} of {data.staff.length} staff can sign in
        </p>
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Staff</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Login</TableHead>
              <TableHead>Modules</TableHead>
              <TableHead className="text-right">Permissions</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  {data.staff.length ? 'No staff match the search.' : 'No active staff yet. Add staff in HR › Staff Management.'}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => {
                const mods = modulesOf(r.permissions, data.groups)
                const isDefault = sameSet(r.permissions, data.roleDefaults[r.role] ?? [])
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <p className="font-medium">{r.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.empCode}
                        {r.designation ? ` · ${r.designation}` : ''}
                      </p>
                    </TableCell>
                    <TableCell>{roleName(r.role)}</TableCell>
                    <TableCell>
                      <LoginBadge row={r} />
                    </TableCell>
                    <TableCell className="max-w-md">
                      <div className="flex flex-wrap gap-1">
                        {mods.length ? (
                          mods.slice(0, 4).map((m) => (
                            <span key={m} className="rounded-md bg-muted px-1.5 py-0.5 text-xs">
                              {m}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">None</span>
                        )}
                        {mods.length > 4 ? <span className="text-xs text-muted-foreground">+{mods.length - 4} more</span> : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.permissions.length}
                      {isDefault ? <span className="block text-xs text-muted-foreground">role default</span> : <span className="block text-xs text-primary">customised</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => onEdit(r)} disabled={r.self} title={r.self ? 'You cannot change your own access' : undefined}>
                        <ShieldCheck data-icon="inline-start" /> {r.hasLogin ? 'Edit' : 'Set up login'}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
    </GlassPanel>
  )
}

function ByPermissionTab({ data, onEdit }: { data: AccessOverview; onEdit: (r: AccessOverviewRow) => void }) {
  const options = Object.entries(data.groups).flatMap(([m, ps]) => ps.map((p) => ({ value: p, label: `${m} — ${label(p)}` })))
  const [perm, setPerm] = useState(options.find((o) => o.value === 'fees.collect')?.value ?? options[0]?.value ?? '')
  const holders = data.staff.filter((r) => r.hasLogin && r.enabled && r.permissions.includes(perm))

  return (
    <GlassPanel className="mt-3 flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="perm-pick">Permission</Label>
        <NativeSelect id="perm-pick" options={options} value={perm} onChange={(e) => setPerm(e.target.value)} className="min-w-0 flex-1 sm:max-w-md" />
        <p className="ml-auto text-sm text-muted-foreground">
          {holders.length} staff can do this (plus every school admin)
        </p>
      </div>
      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Staff</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Login</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {holders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  No staff with a working login has this permission.
                </TableCell>
              </TableRow>
            ) : (
              holders.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-muted-foreground">{r.login}</p>
                  </TableCell>
                  <TableCell>{roleName(r.role)}</TableCell>
                  <TableCell>
                    <LoginBadge row={r} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => onEdit(r)} disabled={r.self}>
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </GlassPanel>
  )
}

function RolesTab({ data }: { data: AccessOverview }) {
  return (
    <GlassPanel className="mt-3 flex flex-col gap-3 p-4">
      <p className="text-sm text-muted-foreground">
        What a new login gets from its role (the staff member&apos;s primary role in HR). These are the starting point only: change any person in Staff Permission.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(data.roleDefaults).map(([role, perms]) => {
          const people = data.staff.filter((r) => r.role === role).length
          return (
            <details key={role} className="rounded-xl border bg-card p-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                <span className="font-medium">{roleName(role)}</span>
                <span className="text-xs text-muted-foreground">
                  {perms.length} permissions · {people} staff
                </span>
              </summary>
              <div className="mt-2 flex flex-wrap gap-1">
                {perms.length ? (
                  modulesOf(perms, data.groups).map((m) => (
                    <span key={m} className="rounded-md bg-muted px-1.5 py-0.5 text-xs">
                      {m}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground">Nothing by default</span>
                )}
              </div>
              {perms.length && perms.length < 30 ? (
                <ul className="mt-2 list-disc pl-5 text-xs text-muted-foreground">
                  {perms.map((p) => (
                    <li key={p}>{label(p)}</li>
                  ))}
                </ul>
              ) : null}
            </details>
          )
        })}
      </div>
    </GlassPanel>
  )
}

function EditDialog({ row, data, onClose }: { row: AccessOverviewRow; data: AccessOverview; onClose: () => void }) {
  const save = useSetStaffAccess()
  const [perms, setPerms] = useState<string[]>(row.permissions)
  const [enabled, setEnabled] = useState(row.hasLogin ? row.enabled : true)
  const [password, setPassword] = useState('')
  const defaults = data.roleDefaults[row.role] ?? []
  const needsPassword = !row.hasLogin
  const toggle = (p: string, on: boolean) => setPerms((cur) => (on ? [...new Set([...cur, p])] : cur.filter((x) => x !== p)))

  async function submit() {
    try {
      await save.mutateAsync({ id: row.id, enabled, permissions: perms, ...(needsPassword ? { password } : {}) })
      toast.success(needsPassword ? `${row.name} can now sign in with ${row.login}.` : `Saved ${row.name}'s access.`)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{row.name}</DialogTitle>
          <DialogDescription>
            {roleName(row.role)} · login {row.login ?? 'none (add an email in HR first)'}
          </DialogDescription>
        </DialogHeader>

        {needsPassword ? (
          <div className="flex flex-col gap-1.5 rounded-xl border bg-muted/30 p-3">
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <KeyRound className="size-4" /> Create a login
            </p>
            <Label htmlFor="first-pw">First password</Label>
            <Input id="first-pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={!row.login} />
            <p className="text-xs text-muted-foreground">
              At least 8 characters with an uppercase letter, a lowercase letter and a number. Share it privately; they choose their own at first sign-in.
            </p>
          </div>
        ) : (
          <label className="flex items-center justify-between gap-2 rounded-xl border p-3 text-sm">
            <span>
              <span className="font-medium">Can sign in</span>
              <span className="block text-xs text-muted-foreground">Switch off to block the login without losing the permissions.</span>
            </span>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </label>
        )}

        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Permissions <span className="text-muted-foreground">({perms.length})</span>
          </p>
          <Button size="sm" variant="ghost" onClick={() => setPerms(defaults)} disabled={sameSet(perms, defaults)}>
            <RotateCcw data-icon="inline-start" /> Reset to {roleName(row.role)} defaults
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(data.groups).map(([module, ps]) => {
            const all = ps.every((p) => perms.includes(p))
            return (
              <fieldset key={module} className="rounded-xl border p-3">
                <legend className="px-1 text-sm font-medium">
                  <label className="flex items-center gap-2">
                    <Checkbox checked={all} indeterminate={!all && ps.some((p) => perms.includes(p))} onCheckedChange={(on) => ps.forEach((p) => toggle(p, !!on))} />
                    {module}
                  </label>
                </legend>
                <div className="flex flex-col gap-1.5">
                  {ps.map((p) => (
                    <label key={p} className={cn('flex items-start gap-2 text-sm', !perms.includes(p) && 'text-muted-foreground')}>
                      <Checkbox className="mt-0.5" checked={perms.includes(p)} onCheckedChange={(on) => toggle(p, !!on)} />
                      {label(p)}
                    </label>
                  ))}
                </div>
              </fieldset>
            )
          })}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={save.isPending || (needsPassword && (password.length < 8 || !row.login))}>
            {needsPassword ? 'Create login and save' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
