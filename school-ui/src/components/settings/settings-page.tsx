'use client'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import {
  Bell,
  Building2,
  CreditCard,
  Hash,
  IndianRupee,
  ImageUp,
  Printer,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Switch } from '@/components/ui/switch'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { FormBody, initialValues, validate, type FormValue, type FormValues } from '@/components/screens/form-body'
import { useAuth } from '@/lib/auth/auth-context'
import { formatDate } from '@/lib/format'
import { INDIAN_STATES } from '@/lib/mock/data'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/shared/error-state'
import { ChangePasswordForm } from './change-password-form'
import { NumberingSection } from './numbering-section'
import { api, errorMessage, requestBlob, type Page } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import type { FormSection } from '@/lib/screens/types'
import { cn } from '@/lib/utils'

const LOGO_KEY = 'schoolerp.demo.schoolLogo'

type SectionId = 'profile' | 'users' | 'subscription' | 'fees' | 'numbering' | 'receipt' | 'printer' | 'notifications' | 'security' | 'mobile'

const SECTIONS: { id: SectionId; title: string; description: string; icon: LucideIcon }[] = [
  { id: 'profile', title: 'School Profile', description: 'Name, logo, affiliation, contact and address.', icon: Building2 },
  { id: 'users', title: 'Users & Roles', description: 'Who can sign in and what they can open.', icon: Users },
  { id: 'subscription', title: 'Subscription', description: 'Plan, student limit and billing status.', icon: CreditCard },
  { id: 'fees', title: 'Fee Rules', description: 'Which months a student who joins mid-session pays for.', icon: IndianRupee },
  { id: 'numbering', title: 'Numbering', description: 'Admission, registration, receipt and roll numbers in your own format.', icon: Hash },
  { id: 'receipt', title: 'Receipt & Invoice', description: 'What prints on the fee receipt.', icon: ReceiptText },
  { id: 'printer', title: 'Printer', description: 'Paper size and margins for receipts and slips.', icon: Printer },
  { id: 'notifications', title: 'SMS & WhatsApp', description: 'Automatic messages sent to families and staff.', icon: Bell },
  { id: 'security', title: 'Security', description: 'Your password and how sign-in is protected.', icon: ShieldCheck },
  { id: 'mobile', title: 'Mobile Access', description: 'Parent and staff app access.', icon: Smartphone },
]

// ------------------------------------------------------------------ shared pieces

function SettingsForm({
  sections,
  submitLabel = 'Save changes',
  success,
  onSave,
  disabled,
}: {
  sections: FormSection[]
  submitLabel?: string
  success: string
  onSave?: (values: FormValues) => Promise<void>
  disabled?: boolean
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(sections))
  const [invalid, setInvalid] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  function onChange(name: string, value: FormValue) {
    setValues((v) => ({ ...v, [name]: value }))
    setInvalid((i) => i.filter((x) => x !== name))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const missing = validate(sections, values)
    if (missing.length) {
      setInvalid(missing)
      toast.error('Fill the required fields marked *')
      return
    }
    if (!onSave) {
      toast.success(success)
      return
    }
    setSaving(true)
    try {
      await onSave(values)
      toast.success(success)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {sections.map((s, i) => (
        <GlassPanel key={s.title ?? i} className="p-5">
          <FormBody sections={[s]} values={values} onChange={onChange} invalid={invalid} />
        </GlassPanel>
      ))}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setValues(initialValues(sections))}>
          Reset
        </Button>
        <Button type="submit" disabled={saving || disabled}>
          {saving ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

function ToggleList({ title, description, items }: { title: string; description?: string; items: { label: string; hint?: string; on: boolean }[] }) {
  const [state, setState] = useState(items.map((i) => i.on))
  return (
    <GlassPanel className="p-5">
      <h2 className="font-semibold">{title}</h2>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      <ul className="mt-3 divide-y divide-border/60">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium">{item.label}</p>
              {item.hint ? <p className="text-xs text-muted-foreground">{item.hint}</p> : null}
            </div>
            <Switch
              checked={state[i]}
              aria-label={item.label}
              onCheckedChange={(v) => {
                setState((s) => s.map((x, j) => (j === i ? Boolean(v) : x)))
                toast.success(`${item.label}: ${v ? 'on' : 'off'} (demo)`)
              }}
            />
          </li>
        ))}
      </ul>
    </GlassPanel>
  )
}

// ------------------------------------------------------------------ sections

/** The school logo, saved on the server: it also becomes the parent app's icon and sign-in picture. */
function LogoCard() {
  const fileRef = useRef<HTMLInputElement>(null)
  const qc = useQueryClient()
  const { scope, enabled } = useApiScope()
  const key = [...scope, 'school-image', 'logo']
  const logo = useQuery({
    queryKey: key,
    queryFn: async () => {
      const blob = await requestBlob('/school/images/logo')
      return blob ? URL.createObjectURL(blob) : null
    },
    enabled,
    meta: { inlineError: true },
  })
  const save = useMutation({
    mutationFn: (dataUrl: string) => api.put('/school/images/logo', { dataUrl }),
    onSuccess: () => {
      // The earlier copy kept only on this device is no longer needed.
      localStorage.removeItem(LOGO_KEY)
      void qc.invalidateQueries({ queryKey: key })
      toast.success('School logo saved. The parent app shows it within the hour.')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => api.delete('/school/images/logo'),
    onSuccess: () => {
      localStorage.removeItem(LOGO_KEY)
      void qc.invalidateQueries({ queryKey: key })
      toast.success('Logo removed')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  function onFile(file: File | null) {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg'].includes(file.type)) return void toast.error('Choose a PNG or JPG image')
    if (file.size > 500 * 1024) return void toast.error('Logo must be 0.5 MB or smaller')
    const reader = new FileReader()
    reader.onload = () => save.mutate(String(reader.result))
    reader.readAsDataURL(file)
  }

  return (
    <GlassPanel className="p-5">
      <h2 className="font-semibold">School logo</h2>
      <p className="mb-4 text-sm text-muted-foreground">Shown on prints and as your parent app&apos;s icon. PNG or JPG, up to 0.5 MB; a square logo looks best.</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-44 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted/50 ring-1 ring-border/60">
          {logo.isLoading ? (
            <Skeleton className="size-full" />
          ) : logo.data ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo.data} alt="School logo" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-muted-foreground">No logo yet</span>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
        <div className="flex gap-2">
          <Button type="button" disabled={save.isPending} onClick={() => fileRef.current?.click()}>
            <ImageUp data-icon="inline-start" />
            {save.isPending ? 'Saving…' : 'Upload logo'}
          </Button>
          {logo.data ? (
            <Button type="button" variant="outline" disabled={remove.isPending} onClick={() => remove.mutate()}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
    </GlassPanel>
  )
}

interface SchoolProfile {
  name: string
  shortName: string | null
  board: string | null
  address: string | null
  city: string | null
  state: string | null
  pincode: string | null
  phone: string | null
  email: string | null
  affiliationNo: string | null
  udiseCode: string | null
}

function ProfileSection() {
  const { school, hasPermission, reload } = useAuth()
  const { scope, enabled } = useApiScope()
  const qc = useQueryClient()
  const canEdit = hasPermission('settings.manage')
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: [...scope, 'school-profile'], queryFn: () => api.get<SchoolProfile>('/school/profile'), enabled })
  const save = useMutation({
    mutationFn: (body: Record<string, string | undefined>) => api.patch<SchoolProfile>('/school/profile', body),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: [...scope, 'school-profile'] })
      await reload()
    },
  })
  if (isLoading) return <Skeleton className="h-96 w-full rounded-2xl" />
  if (isError || !data) return <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
  const v = (x: string | null | undefined) => x ?? ''
  return (
    <div className="flex flex-col gap-4">
      <LogoCard />
      {!canEdit ? <p className="text-sm text-muted-foreground">You can view the profile. Changing it needs the Settings permission.</p> : null}
      <SettingsForm
        key={school?.id ?? 'none'}
        success="School profile saved"
        disabled={!canEdit}
        onSave={async (f) => {
          const str = (k: string) => (typeof f[k] === 'string' ? (f[k] as string).trim() : '')
          await save.mutateAsync({
            name: str('name'),
            shortName: str('shortName'),
            affiliationNo: str('affiliation'),
            udiseCode: str('udise'),
            phone: str('mobile'),
            email: str('email'),
            address: str('address'),
            city: str('city'),
            state: str('state'),
            pincode: str('pin'),
          })
        }}
        sections={[
          {
            title: 'School identity',
            description: data.board ? `Board: ${data.board} (set by School AI support)` : undefined,
            fields: [
              { name: 'name', label: 'School Name', type: 'text', required: true, defaultValue: data.name, span: 2 },
              { name: 'shortName', label: 'Short Name', type: 'text', hint: 'Used on SMS, small prints and as your parent app name (e.g. KDCA)', defaultValue: v(data.shortName) },
              { name: 'affiliation', label: 'Affiliation No.', type: 'text', defaultValue: v(data.affiliationNo) },
              { name: 'udise', label: 'UDISE Code', type: 'text', defaultValue: v(data.udiseCode) },
            ],
          },
          {
            title: 'Contact',
            fields: [
              { name: 'mobile', label: 'Mobile Number', type: 'tel', required: true, defaultValue: v(data.phone) },
              { name: 'email', label: 'Email', type: 'email', required: true, defaultValue: v(data.email) },
            ],
          },
          {
            title: 'Address',
            fields: [
              { name: 'address', label: 'Address', type: 'text', required: true, defaultValue: v(data.address), span: 3 },
              { name: 'city', label: 'City / District', type: 'text', required: true, defaultValue: v(data.city) },
              { name: 'state', label: 'State', type: 'select', options: INDIAN_STATES, required: true, defaultValue: v(data.state) },
              { name: 'pin', label: 'Pin Code', type: 'text', required: true, defaultValue: v(data.pincode) },
            ],
          },
        ]}
      />
    </div>
  )
}

interface LoginRow { id: string; name: string; email: string | null; primaryRole: string; hasLogin: boolean; active: boolean }

function UsersSection() {
  const { scope, enabled } = useApiScope()
  const { hasPermission } = useAuth()
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [...scope, 'settings-logins'],
    queryFn: () => api.get<Page<LoginRow>>('/staff', { pageSize: 100, active: true }),
    enabled: enabled && hasPermission('hr.view'),
  })
  const rows = (data?.items ?? []).filter((s) => s.hasLogin)
  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Staff with sign-in access</h2>
            <p className="text-sm text-muted-foreground">Open a staff profile to give or remove a login. Permissions are set in Access Control.</p>
          </div>
          <Button variant="outline" render={<Link href="/access-control/permission" />} nativeButton={false}>
            <ShieldCheck data-icon="inline-start" />
            Edit permissions
          </Button>
        </div>
        {!hasPermission('hr.view') ? (
          <p className="text-sm text-muted-foreground">You do not have access to the staff list.</p>
        ) : isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Login (email)</TableHead>
                <TableHead>Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">
                    <Link href={`/hr/staff/${s.id}`} className="hover:underline">
                      {s.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{s.email}</TableCell>
                  <TableCell>
                    <StatusBadge tone="info">{s.primaryRole}</StatusBadge>
                  </TableCell>
                </TableRow>
              ))}
              {!rows.length ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground">
                    No staff have a login yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
    </div>
  )
}

interface Billing {
  plan: { name: string } | null
  studentLimit: number
  studentsUsed: number
  subscriptionEnd: string | null
  subscription: 'active' | 'expiring' | 'expired'
}

function SubscriptionSection() {
  const { session } = useAuth()
  const { scope, enabled } = useApiScope()
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: [...scope, 'billing'], queryFn: () => api.get<Billing>('/school/billing'), enabled })
  if (isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />
  if (isError || !data) return <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
  const expired = data.subscription === 'expired'
  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">School AI · {data.plan?.name ?? 'Standard'} plan</h2>
            <p className="text-sm text-muted-foreground">Billed per student, per session.</p>
          </div>
          <StatusBadge tone={expired ? 'danger' : data.subscription === 'expiring' ? 'warning' : 'success'}>{expired ? 'Payment due' : data.subscription === 'expiring' ? 'Renew soon' : 'Active'}</StatusBadge>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-muted/40 p-3">
            <dt className="text-xs text-muted-foreground">Student limit ({session})</dt>
            <dd className="text-lg font-semibold tabular-nums">{data.studentLimit}</dd>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <dt className="text-xs text-muted-foreground">Students this session</dt>
            <dd className={cn('text-lg font-semibold tabular-nums', data.studentsUsed > data.studentLimit && 'text-destructive')}>{data.studentsUsed}</dd>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <dt className="text-xs text-muted-foreground">{expired ? 'Expired on' : 'Valid till'}</dt>
            <dd className={cn('text-lg font-semibold', expired && 'text-destructive')}>{data.subscriptionEnd ? formatDate(data.subscriptionEnd) : '—'}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">An unpaid bill never blocks work or marks the session expired. Only a suspended school is blocked.</p>
        <div className="mt-4 flex gap-2">
          <Button render={<Link href="/school-management/bills-usage" />} nativeButton={false}>
            View bills & usage
          </Button>
        </div>
      </GlassPanel>
    </div>
  )
}

function ReceiptSection() {
  return (
    <SettingsForm
      success="Receipt settings saved (demo)"
      sections={[
        {
          title: 'On the receipt',
          description: 'Receipt numbers are set in Settings › Numbering.',
          fields: [
            { name: 'showLogo', label: 'Show school logo', type: 'switch', defaultValue: 'true' },
            { name: 'showDues', label: 'Show remaining dues', type: 'switch', defaultValue: 'true' },
            { name: 'showSign', label: 'Show "computer generated, no signature needed"', type: 'switch', defaultValue: 'true' },
            { name: 'footer', label: 'Footer note', type: 'textarea', span: 3, defaultValue: 'Fee once paid is not refundable.' },
          ],
        },
      ]}
    />
  )
}

function PrinterSection() {
  return (
    <SettingsForm
      success="Printer settings saved (demo)"
      sections={[
        {
          title: 'Fee receipt',
          fields: [
            { name: 'receiptPaper', label: 'Paper size', type: 'select', options: ['A4', 'A5', 'Thermal 80 mm', 'Thermal 58 mm'], required: true, defaultValue: 'A5' },
            { name: 'copies', label: 'Copies', type: 'radio', options: ['1', '2'], defaultValue: '2', hint: 'Two copies = school copy + parent copy' },
            { name: 'autoPrint', label: 'Open print dialog after collecting fee', type: 'switch', defaultValue: 'true' },
          ],
        },
        {
          title: 'Slips & certificates',
          fields: [
            { name: 'slipPaper', label: 'Due slip / gate pass paper', type: 'select', options: ['A4', 'A5', 'Thermal 80 mm'], defaultValue: 'A4' },
            { name: 'certPaper', label: 'Certificates & TC paper', type: 'select', options: ['A4', 'Legal'], defaultValue: 'A4' },
            { name: 'margin', label: 'Margin (mm)', type: 'number', defaultValue: '10' },
          ],
        },
      ]}
    />
  )
}

function NotificationsSection() {
  return (
    <div className="flex flex-col gap-4">
      <ToggleList
        title="Automatic messages"
        description="Sent by SMS or WhatsApp using approved templates from Communication."
        items={[
          { label: 'Fee received', hint: 'Receipt number and amount to the parent', on: true },
          { label: 'Fee reminder before due date', hint: '3 days before the fine date', on: true },
          { label: 'Student absent today', hint: 'After the first period attendance', on: true },
          { label: 'Homework assigned', on: false },
          { label: 'Birthday wishes', hint: 'Students and staff', on: false },
          { label: 'Staff salary credited', on: true },
        ]}
      />
      <GlassPanel className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-semibold">Templates & sender IDs</h2>
          <p className="text-sm text-muted-foreground">Manage SMS and WhatsApp templates in Communication.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link href="/communication/text-sms" />} nativeButton={false}>
            Text SMS
          </Button>
          <Button variant="outline" render={<Link href="/communication/whatsapp" />} nativeButton={false}>
            WhatsApp
          </Button>
        </div>
      </GlassPanel>
    </div>
  )
}

type FeeStartPolicy = 'session' | 'admission' | 'ask'
const FEE_START_CHOICES: { value: FeeStartPolicy; title: string; detail: string }[] = [
  { value: 'ask', title: 'Ask at every admission', detail: 'The admission form asks for each student who joins after the session has begun.' },
  { value: 'session', title: 'Whole session', detail: 'Every month of the session is charged, including months before the student joined.' },
  { value: 'admission', title: 'From the admission month', detail: 'Months before the admission month are not charged. Once-a-session fees such as annual charges still are.' },
]

function FeeRulesSection() {
  const { hasPermission } = useAuth()
  const { scope, enabled } = useApiScope()
  const qc = useQueryClient()
  const canEdit = hasPermission('settings.manage')
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [...scope, 'school-profile'],
    queryFn: () => api.get<{ feeStartPolicy: FeeStartPolicy }>('/school/profile'),
    enabled,
  })
  const save = useMutation({
    mutationFn: (feeStartPolicy: FeeStartPolicy) => api.patch('/school/profile', { feeStartPolicy }),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
  if (isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />
  if (isError || !data) return <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />

  async function choose(value: FeeStartPolicy) {
    try {
      await save.mutateAsync(value)
      toast.success('Fee rule saved. It applies to new admissions; existing students keep their setting.')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-4">
    <GlassPanel className="flex flex-col gap-3 p-5">
      <div>
        <h2 className="font-semibold">Students who join mid-session</h2>
        <p className="text-sm text-muted-foreground">Choose which months they pay for. A student&apos;s own choice can still be changed from their profile.</p>
      </div>
      <div role="radiogroup" aria-label="Fees for mid-session admissions" className="flex flex-col gap-2">
        {FEE_START_CHOICES.map((c) => {
          const on = data.feeStartPolicy === c.value
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!canEdit || save.isPending}
              onClick={() => void choose(c.value)}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed',
                on ? 'border-primary bg-primary/5' : 'border-border/70 hover:bg-muted/40',
              )}
            >
              <span className={cn('mt-0.5 size-4 shrink-0 rounded-full border-2', on ? 'border-primary bg-primary shadow-[inset_0_0_0_2px_var(--background)]' : 'border-muted-foreground/50')} />
              <span>
                <span className="block text-sm font-medium">{c.title}</span>
                <span className="block text-xs text-muted-foreground">{c.detail}</span>
              </span>
            </button>
          )
        })}
      </div>
      {!canEdit ? <p className="text-xs text-muted-foreground">Changing this needs the Settings permission.</p> : null}
    </GlassPanel>
    <AdvanceDiscountSection canEdit={canEdit} />
    </div>
  )
}

interface AdvanceDiscountRule {
  enabled: boolean
  percent: number
  feeTypeIds: string[]
  lastDate: string | null
}

/** "Pay the rest of the session in advance and get X% off" — off unless the school switches it on. */
function AdvanceDiscountSection({ canEdit }: { canEdit: boolean }) {
  const { scope, enabled } = useApiScope()
  const qc = useQueryClient()
  const profile = useQuery({
    queryKey: [...scope, 'school-profile', 'advance'],
    queryFn: () => api.get<{ advanceDiscount: AdvanceDiscountRule }>('/school/profile'),
    enabled,
  })
  const types = useQuery({ queryKey: [...scope, 'fee-types'], queryFn: () => api.get<Page<{ id: string; name: string }>>('/fees/types'), enabled })
  const [draft, setDraft] = useState<AdvanceDiscountRule | null>(null)
  const save = useMutation({
    mutationFn: (advanceDiscount: AdvanceDiscountRule) => api.patch('/school/profile', { advanceDiscount }),
    onSuccess: () => qc.invalidateQueries({ queryKey: scope }),
  })
  if (profile.isLoading || types.isLoading) return <Skeleton className="h-40 w-full rounded-2xl" />
  if (profile.isError || !profile.data) return <ErrorState description={errorMessage(profile.error)} onRetry={() => void profile.refetch()} />
  const v = draft ?? profile.data.advanceDiscount
  const set = (patch: Partial<AdvanceDiscountRule>) => setDraft({ ...v, ...patch })

  async function submit() {
    try {
      await save.mutateAsync(v)
      setDraft(null)
      toast.success(v.enabled ? `Advance discount on: ${v.percent}% off.` : 'Advance discount switched off.')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <GlassPanel className="flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Discount for paying in advance</h2>
          <p className="text-sm text-muted-foreground">
            When a parent pays every remaining month of a fee for the whole session in one go, the months paid ahead get this discount. Collect Fee works it out by itself.
          </p>
        </div>
        <Switch checked={v.enabled} disabled={!canEdit} onCheckedChange={(on) => set({ enabled: on })} aria-label="Advance discount on or off" />
      </div>
      {v.enabled ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Discount %</span>
              <input
                type="number"
                min={0}
                max={50}
                step="0.5"
                disabled={!canEdit}
                value={v.percent || ''}
                onChange={(e) => set({ percent: Number(e.target.value) || 0 })}
                className="h-9 w-28 rounded-md border border-input bg-transparent px-3"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Pay by (optional)</span>
              <input
                type="date"
                disabled={!canEdit}
                value={v.lastDate ?? ''}
                onChange={(e) => set({ lastDate: e.target.value || null })}
                className="h-9 rounded-md border border-input bg-transparent px-3"
              />
            </label>
          </div>
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">On these fees</span>
            <div className="flex flex-wrap gap-2">
              {(types.data?.items ?? []).map((t) => {
                const on = v.feeTypeIds.includes(t.id)
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!canEdit}
                    aria-pressed={on}
                    onClick={() => set({ feeTypeIds: on ? v.feeTypeIds.filter((x) => x !== t.id) : [...v.feeTypeIds, t.id] })}
                    className={cn('rounded-full border px-3 py-1 text-xs', on ? 'border-primary bg-primary/10 text-primary' : 'border-border/70 text-muted-foreground hover:bg-muted/40')}
                  >
                    {t.name}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-muted-foreground">Fees charged once a session (such as annual charges) never get it: they are not paid &ldquo;in advance&rdquo;.</p>
          </div>
          <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs">
            Example: tuition ₹1,000 a month, {v.percent || 0}% off. On 15 May a parent pays May to March. May is this month, so it is ₹1,000; June to March (10 months) get{' '}
            {v.percent || 0}% off: ₹{(10 * 1000 * (1 - (v.percent || 0) / 100)).toLocaleString('en-IN')} instead of ₹10,000.
          </p>
        </div>
      ) : null}
      {canEdit ? (
        <div>
          <Button onClick={() => void submit()} disabled={!draft || save.isPending}>
            Save
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Changing this needs the Settings permission.</p>
      )}
    </GlassPanel>
  )
}

function SecuritySection() {
  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="max-w-lg p-5">
        <h2 className="mb-3 font-semibold">Change your password</h2>
        <ChangePasswordForm />
      </GlassPanel>
      <GlassPanel className="p-5 text-sm">
        <h2 className="mb-2 font-semibold">How sign-in is protected</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Passwords need 8+ characters with upper- and lowercase letters and a number.</li>
          <li>Repeated wrong passwords lock the account for a while, and sign-in attempts are rate limited.</li>
          <li>Sessions use a short-lived token in memory and a refresh cookie that only the API can read.</li>
        </ul>
      </GlassPanel>
    </div>
  )
}

function MobileSection() {
  return (
    <ToggleList
      title="App access"
      description="The parent and staff apps are not specified yet. These switches only decide who may use them."
      items={[
        { label: 'Parent app', hint: 'Fees, attendance, homework, notices, report card', on: true },
        { label: 'Staff app', hint: 'Attendance, homework, leave', on: true },
        { label: 'Allow online fee payment in the parent app', hint: 'Needs a Payment Gateway configured', on: false },
        { label: 'Show report card in the parent app', on: true },
      ]}
    />
  )
}

const RENDER: Record<SectionId, () => React.ReactNode> = {
  profile: () => <ProfileSection />,
  users: () => <UsersSection />,
  subscription: () => <SubscriptionSection />,
  fees: () => <FeeRulesSection />,
  numbering: () => <NumberingSection />,
  receipt: () => <ReceiptSection />,
  printer: () => <PrinterSection />,
  notifications: () => <NotificationsSection />,
  security: () => <SecuritySection />,
  mobile: () => <MobileSection />,
}

// ------------------------------------------------------------------ page

export function SettingsPage() {
  const [active, setActive] = useState<SectionId>('profile')
  const current = SECTIONS.find((s) => s.id === active)!

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Settings" description="School-wide preferences. Profile, users, subscription and password are live; receipt, printer, SMS and mobile settings are not connected yet." />
      <div className="grid gap-4 lg:grid-cols-[15rem_1fr]">
        <GlassPanel className="h-fit p-2">
          <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActive(s.id)}
                aria-current={active === s.id ? 'page' : undefined}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors',
                  active === s.id ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                )}
              >
                <s.icon className="size-4" />
                {s.title}
              </button>
            ))}
          </nav>
        </GlassPanel>
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 className="text-base font-semibold">{current.title}</h2>
            <p className="text-sm text-muted-foreground">{current.description}</p>
          </div>
          <div key={active} className="page-enter">
            {RENDER[active]()}
          </div>
        </div>
      </div>
    </div>
  )
}
