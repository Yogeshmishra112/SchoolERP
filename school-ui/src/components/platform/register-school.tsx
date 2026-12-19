'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { FormBody, initialValues, validate, type FormValue, type FormValues } from '@/components/screens/form-body'
import { SubscriptionFields, draftFor, validateDraft, type SubscriptionDraft } from '@/components/platform/subscription-fields'
import { TODAY } from '@/lib/mock/data'
import { registerSchool, usePlatform } from '@/lib/platform/store'
import type { FormSection } from '@/lib/screens/types'
import { errorMessage } from '@/lib/api/client'

const SECTIONS: FormSection[] = [
  {
    title: 'School',
    fields: [
      { name: 'name', label: 'School name', type: 'text', required: true, span: 2 },
      { name: 'board', label: 'Board', type: 'select', options: ['CBSE', 'ICSE', 'UP Board', 'State Board', 'IB', 'Other'], required: true },
      { name: 'address', label: 'Address', type: 'text', required: true, span: 2 },
      { name: 'city', label: 'City', type: 'text', required: true },
      { name: 'state', label: 'State', type: 'text', required: true, defaultValue: 'Uttar Pradesh' },
    ],
  },
  {
    title: 'First admin login',
    description: 'This person signs in first and adds the rest of the staff. They get the Admin role.',
    fields: [
      { name: 'adminName', label: 'Admin name', type: 'text', required: true },
      { name: 'adminLogin', label: 'Login email', type: 'email', required: true },
      { name: 'adminMobile', label: 'Mobile', type: 'tel', required: true, placeholder: '10 digits' },
    ],
  },
]

export function RegisterSchool() {
  const router = useRouter()
  const platform = usePlatform()
  const [values, setValues] = useState<FormValues>(() => initialValues(SECTIONS))
  const [invalid, setInvalid] = useState<string[]>([])
  const [sub, setSub] = useState<SubscriptionDraft>(() => draftFor(platform.plans.find((p) => p.code === 'STANDARD'), TODAY))
  const [subInvalid, setSubInvalid] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  function onChange(name: string, value: FormValue) {
    setValues((v) => ({ ...v, [name]: value }))
    setInvalid((i) => i.filter((x) => x !== name))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const missing = validate(SECTIONS, values)
    const mobile = String(values.adminMobile ?? '')
    if (mobile && !/^\d{10}$/.test(mobile)) missing.push('adminMobile')
    const subMissing = validateDraft(sub)
    setInvalid(missing)
    setSubInvalid(subMissing)
    if (missing.length || subMissing.length) {
      toast.error('Fill the highlighted fields.')
      return
    }
    const v = (k: string) => String(values[k] ?? '').trim()
    let created: Awaited<ReturnType<typeof registerSchool>>
    try {
      setSaving(true)
      created = await registerSchool({
      name: v('name'),
      board: v('board'),
      address: `${v('address')}, ${v('city')}, ${v('state')}`,
      city: v('city'),
      state: v('state'),
      adminName: v('adminName'),
      adminLogin: v('adminLogin'),
      adminMobile: v('adminMobile'),
      planId: sub.planId,
      studentLimit: Number(sub.studentLimit),
      start: sub.start,
      months: Number(sub.months),
      amount: Number(sub.amount),
      mode: sub.mode,
      reference: sub.reference,
      })
    } catch (err) {
      toast.error(errorMessage(err))
      return
    } finally {
      setSaving(false)
    }
    if (created.temporaryPassword) {
      toast.success(`${v('name')} registered. Admin login ${v('adminLogin')} · temporary password ${created.temporaryPassword} (shown once; they must change it).`, { duration: 20000 })
    } else {
      toast.success(`${v('name')} registered. ${v('adminLogin')} already had a login and can open it now.`)
    }
    router.push(`/super-admin/schools/${created.id}`)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 pb-20">
      <Button variant="ghost" size="sm" className="w-fit" render={<Link href="/super-admin/schools" />} nativeButton={false}>
        <ArrowLeft />
        All Schools
      </Button>
      <PageHeader title="Register School" description="Creates the school (tenant), its first admin login and its first subscription." />
      <GlassPanel className="p-4 sm:p-5">
        <FormBody sections={SECTIONS} values={values} onChange={onChange} invalid={invalid} />
      </GlassPanel>
      <GlassPanel className="p-4 sm:p-5">
        <h3 className="text-sm font-semibold">Subscription</h3>
        <p className="mb-3 text-xs text-muted-foreground">The first period and its payment. Use “Complimentary” for a free trial.</p>
        <SubscriptionFields plans={platform.plans} value={sub} onChange={(d) => { setSub(d); setSubInvalid([]) }} invalid={subInvalid} />
      </GlassPanel>
      <div className="glass-strong sticky bottom-3 z-10 flex items-center justify-end gap-2 rounded-2xl p-3">
        <Button type="button" variant="outline" onClick={() => router.push('/super-admin/schools')}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>{saving ? 'Registering…' : 'Register school'}</Button>
      </div>
    </form>
  )
}
