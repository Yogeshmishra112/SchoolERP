'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { Field } from '@/components/platform/subscription-fields'
import { useAuth } from '@/lib/auth/auth-context'
import { saveVendor, usePlatform, type VendorProfile } from '@/lib/platform/store'
import { errorMessage } from '@/lib/api/client'

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

export function PlatformSettings() {
  const { user } = useAuth()
  const platform = usePlatform()
  const [draft, setDraft] = useState<VendorProfile>(platform.vendor)
  const set = (k: keyof VendorProfile, v: string) => setDraft((d) => ({ ...d, [k]: v }))
  const bad = {
    legalName: !draft.legalName.trim(),
    gstin: !!draft.gstin && !GSTIN.test(draft.gstin),
    supportEmail: !/^\S+@\S+\.\S+$/.test(draft.supportEmail),
    supportPhone: !/^\d{10}$/.test(draft.supportPhone),
    invoicePrefix: !draft.invoicePrefix.trim(),
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Settings" description="Your company details print on every subscription invoice sent to schools." />

      <GlassPanel className="p-4 sm:p-5">
        <h2 className="text-sm font-semibold">Company & invoicing</h2>
        <p className="mb-3 text-xs text-muted-foreground">Seller details for subscription invoices.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Legal name" required span>
            <Input aria-invalid={bad.legalName} value={draft.legalName} onChange={(e) => set('legalName', e.target.value)} />
          </Field>
          <Field label="GSTIN" hint="15 characters. Leave blank if not registered.">
            <Input aria-invalid={bad.gstin} value={draft.gstin} onChange={(e) => set('gstin', e.target.value.toUpperCase())} maxLength={15} />
          </Field>
          <Field label="Address" required span>
            <Input value={draft.address} onChange={(e) => set('address', e.target.value)} />
          </Field>
          <Field label="Invoice prefix" required hint={`Invoices are numbered ${draft.invoicePrefix}0001, ${draft.invoicePrefix}0002, …`}>
            <Input aria-invalid={bad.invoicePrefix} value={draft.invoicePrefix} onChange={(e) => set('invoicePrefix', e.target.value)} />
          </Field>
          <Field label="Support email" required hint="Shown to schools on tickets.">
            <Input aria-invalid={bad.supportEmail} type="email" value={draft.supportEmail} onChange={(e) => set('supportEmail', e.target.value)} />
          </Field>
          <Field label="Support phone" required>
            <Input aria-invalid={bad.supportPhone} type="tel" value={draft.supportPhone} onChange={(e) => set('supportPhone', e.target.value)} />
          </Field>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            onClick={async () => {
              if (Object.values(bad).some(Boolean)) {
                toast.error('Fix the highlighted fields.')
                return
              }
              try {
                await saveVendor({ ...draft, legalName: draft.legalName.trim(), invoicePrefix: draft.invoicePrefix.trim() })
                toast.success('Settings saved.')
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            Save
          </Button>
        </div>
      </GlassPanel>

      <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="text-sm font-semibold">Your account</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name">
            <Input readOnly value={user?.name ?? ''} className="bg-muted/40" />
          </Field>
          <Field label="Login">
            <Input readOnly value={user?.login ?? ''} className="bg-muted/40" />
          </Field>
          <Field label="Role">
            <Input readOnly value="Super Admin (all schools)" className="bg-muted/40" />
          </Field>
        </div>
      </GlassPanel>

    </div>
  )
}
