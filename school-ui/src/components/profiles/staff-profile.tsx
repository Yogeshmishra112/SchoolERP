'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { ArrowLeft, KeyRound, Power, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/error-state'
import { isRecordId, NO_SUCH_RECORD } from '@/lib/api/ids'
import { GlassPanel } from '@/components/shared/glass-panel'
import { StaffSalaryTab } from '@/components/hr/staff-salary'
import { StaffAttendanceTab, StaffLeaveTab } from '@/components/hr/staff-profile-tabs'
import { StatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { useStaff, useStaffAccess, useStaffMutations, useStaffPhoto, useStaffPhotoMutations, type ApiStaffDetail } from '@/lib/api/staff'
import { useMyDay } from '@/lib/api/hr'
import { PhotoEditor } from '@/components/shared/photo-editor'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate, formatINR, initials } from '@/lib/format'

function Block({ title, items }: { title: string; items: [string, string | number | null | undefined][] }) {
  return (
    <GlassPanel className="flex flex-col gap-3 p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        {items.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="truncate text-sm font-medium">{v === undefined || v === null || v === '' ? '—' : v}</dd>
          </div>
        ))}
      </dl>
    </GlassPanel>
  )
}

export function StaffProfile({ id }: { id: string }) {
  const real = isRecordId(id)
  const { data, isLoading, isError, error, refetch } = useStaff(real ? id : null)
  if (isLoading) return <Skeleton className="h-96 w-full rounded-2xl" />
  if (isError || !data) {
    return (
      <GlassPanel>
        <ErrorState title="Staff member not found" description={real ? errorMessage(error) : NO_SUCH_RECORD} onRetry={real ? () => void refetch() : undefined} />
        <div className="flex justify-center pb-6">
          <Button variant="ghost" render={<Link href="/hr/staff-management" />} nativeButton={false}>
            <ArrowLeft data-icon="inline-start" /> Staff Management
          </Button>
        </div>
      </GlassPanel>
    )
  }
  return <Profile s={data} />
}

function Profile({ s }: { s: ApiStaffDetail }) {
  const { hasPermission, user } = useAuth()
  const canAccess = hasPermission('access.manage')
  const tab = useSearchParams().get('tab')
  const { update } = useStaffMutations(s.id)
  const isHr = hasPermission('hr.view')
  const isMe = useMyDay().data?.staffId === s.id
  const photo = useStaffPhoto(s.id, s.photoVersion)
  const photoActions = useStaffPhotoMutations(s.id)
  const [confirm, setConfirm] = useState(false)
  const addr = s.address?.current

  async function toggleActive() {
    try {
      await update.mutateAsync({ active: !s.active })
      toast.success(`${s.name} is now ${s.active ? 'de-active' : 'active'}.`)
      setConfirm(false)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <title>{`${s.name} · School AI`}</title>
      <div>
        {isHr ? (
          <Button variant="ghost" size="sm" render={<Link href="/hr/staff-management" />} nativeButton={false} className="-ml-2">
            <ArrowLeft data-icon="inline-start" />
            Staff Management
          </Button>
        ) : (
          <h2 className="text-sm font-medium text-muted-foreground">My profile</h2>
        )}
      </div>

      <GlassPanel strong className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-4">
          <PhotoEditor
            src={photo.data}
            loading={!!s.photoVersion && photo.isLoading}
            canEdit={isHr || isMe}
            noun="profile photo"
            title={s.name}
            className="size-20"
            fallback={<span className="flex size-full items-center justify-center bg-primary/10 text-xl font-semibold text-primary">{initials(s.name)}</span>}
            onSave={photoActions.save}
            onRemove={photoActions.remove}
            removeNote={`${isMe ? 'Your' : `${s.name}'s`} initials show instead. You can add a photo again any time.`}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{s.name}</h1>
              <StatusBadge tone={s.active ? 'success' : 'neutral'}>{s.active ? 'Active' : 'De-active'}</StatusBadge>
              {s.primaryRole ? <StatusBadge tone="primary">{s.primaryRole}</StatusBadge> : null}
              {s.hasLogin ? <StatusBadge tone="info">Has login</StatusBadge> : null}
            </div>
            <p className="text-sm text-muted-foreground">
              {[s.designation, s.department, s.empCode].filter(Boolean).join(' · ')}
            </p>
            <p className="text-xs text-muted-foreground">{[s.mobile, s.email].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        {hasPermission('hr.view') ? (
          <Button variant="outline" onClick={() => setConfirm(true)}>
            <Power data-icon="inline-start" />
            {s.active ? 'De-activate' : 'Re-activate'}
          </Button>
        ) : null}
      </GlassPanel>

      <Tabs defaultValue={tab === 'salary' && isHr ? 'salary' : 'profile'}>
        <TabsList variant="line" className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          {canAccess ? <TabsTrigger value="access">Login & access</TabsTrigger> : null}
          {isHr ? <TabsTrigger value="attendance">Attendance</TabsTrigger> : null}
          {isHr ? <TabsTrigger value="salary">Salary</TabsTrigger> : null}
          <TabsTrigger value="leave">Leave</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-4 grid items-start gap-3 lg:grid-cols-2 3xl:grid-cols-3">
          <Block
            title="Personal Info"
            items={[
              ['Gender', s.gender],
              ['Date of Birth', s.dob ? formatDate(s.dob) : null],
              ['Marital Status', s.maritalStatus],
              ['Mobile', s.mobile],
              ['Alternate Mobile', s.altMobile],
              ['Email', s.email],
              ['PAN', s.pan],
            ]}
          />
          <Block
            title="Employment Info"
            items={[
              ['Employee Code', s.empCode],
              ['Primary Role', s.primaryRole],
              ['Designation', s.designation],
              ['Department', s.department],
              ['Joining Date', s.joiningDate ? formatDate(s.joiningDate) : null],
              ['Employment Type', s.employmentType],
              ['Biometric ID', s.biometricId],
            ]}
          />
          <Block title="Salary & Bank" items={[['Monthly salary', hasPermission('hr.payroll') ? formatINR(s.salary) : 'Hidden'], ['Payment Mode', s.paymentMode], ['Bank', s.bank?.bankName ?? 'Not added'], ['Account', s.bank?.accountNo ? `••••${String(s.bank.accountNo).slice(-4)}` : null]]} />
          <Block title="Address" items={[['Address', addr?.line], ['City', addr?.city], ['State', addr?.state], ['PIN', addr?.pin]]} />
          <Block title="Leave balance" items={Object.entries(s.leaveBalance ?? {}).map(([k, v]) => [k.toUpperCase(), `${v} days`] as [string, string])} />
        </TabsContent>

        {canAccess ? (
          <TabsContent value="access" className="mt-4">
            <AccessPanel staff={s} self={!!s.email && user?.login?.toLowerCase() === s.email.toLowerCase()} />
          </TabsContent>
        ) : null}

        {isHr ? (
          <>
            <TabsContent value="attendance" className="mt-4">
              <StaffAttendanceTab staffId={s.id} />
            </TabsContent>
            <TabsContent value="salary" className="mt-4">
              <StaffSalaryTab staffId={s.id} />
            </TabsContent>
          </>
        ) : null}
        <TabsContent value="leave" className="mt-4">
          <StaffLeaveTab staffId={s.id} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={s.active ? `De-activate ${s.name}?` : `Re-activate ${s.name}?`}
        description={s.active ? 'They move to De-Active Staff. Their login, if any, keeps its own setting under Login & access.' : 'They move back to Active Staff.'}
        confirmLabel={s.active ? 'De-activate' : 'Re-activate'}
        destructive={s.active}
        onConfirm={() => void toggleActive()}
      />
    </div>
  )
}

function AccessPanel({ staff, self }: { staff: ApiStaffDetail; self: boolean }) {
  const { data, isLoading, isError, error, refetch } = useStaffAccess(staff.id)
  const { setAccess } = useStaffMutations(staff.id)
  const [pwOpen, setPwOpen] = useState(false)
  const [password, setPassword] = useState('')

  if (isLoading) return <Skeleton className="h-40 w-full" />
  if (isError || !data) return <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />

  async function save(enabled: boolean, pw?: string) {
    try {
      await setAccess.mutateAsync({ enabled, permissions: data!.permissions, ...(pw ? { password: pw } : {}) })
      toast.success(enabled ? `${staff.name} can sign in with ${data!.login}.` : `${staff.name}'s login is switched off.`)
      setPwOpen(false)
      setPassword('')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">Sign-in for this school</p>
          <p className="text-sm text-muted-foreground">
            Login: <span className="font-mono">{data.login ?? 'no email on record'}</span> · role {data.role.replace('_', ' ')}
          </p>
        </div>
        {self ? (
          <StatusBadge tone="neutral">You cannot change your own access</StatusBadge>
        ) : data.hasLogin ? (
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={data.enabled} disabled={setAccess.isPending} onCheckedChange={(on) => void save(on)} />
            {data.enabled ? 'Login enabled' : 'Login disabled'}
          </label>
        ) : (
          <Button onClick={() => setPwOpen(true)} disabled={!data.login}>
            <KeyRound data-icon="inline-start" /> Create login
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-sm">
        <span>
          {data.permissions.length} permissions{data.permissions.length === data.defaults.length ? ' (role defaults)' : ''}
        </span>
        <Button variant="link" size="sm" render={<Link href="/access-control/permission" />} nativeButton={false}>
          <ShieldCheck data-icon="inline-start" /> Access Control
        </Button>
      </div>

      <Dialog open={pwOpen} onOpenChange={setPwOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create login for {staff.name}</DialogTitle>
            <DialogDescription>They sign in with {data.login} and this first password. Share it with them privately.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="first-password">First password</Label>
            <Input id="first-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="text-xs text-muted-foreground">At least 8 characters with an uppercase letter, a lowercase letter and a number.</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPwOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void save(true, password)} disabled={password.length < 8 || setAccess.isPending}>
              Create login
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GlassPanel>
  )
}
