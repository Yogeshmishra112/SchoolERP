'use client'

import { useState } from 'react'
import { Check, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { Field } from '@/components/platform/subscription-fields'
import { formatINR } from '@/lib/format'
import { ALL_MODULES, savePlan, usePlatform, type Plan } from '@/lib/platform/store'
import { errorMessage } from '@/lib/api/client'

const BLANK: Plan = { id: '', code: '', name: '', pricePerStudent: 0, defaultLimit: 300, modules: [], description: '', active: true }

export function Plans() {
  const platform = usePlatform()
  const [editing, setEditing] = useState<Plan | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Plans" description="What schools can buy. Price is per student for a full year; shorter periods are charged pro rata.">
        <Button onClick={() => setEditing({ ...BLANK, id: `plan-${Date.now().toString(36)}` })}>
          <Plus />
          New plan
        </Button>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {platform.plans.map((p) => {
          const count = platform.schools.filter((s) => s.planId === p.id && s.status === 'active').length
          return (
            <GlassPanel key={p.id} className="flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] text-muted-foreground">{p.code}</p>
                  <h2 className="text-lg font-semibold">{p.name}</h2>
                </div>
                <StatusBadge tone={p.active ? 'success' : 'neutral'}>{p.active ? 'Offered' : 'Hidden'}</StatusBadge>
              </div>
              <p>
                <span className="text-2xl font-semibold tabular-nums">{formatINR(p.pricePerStudent)}</span>
                <span className="text-sm text-muted-foreground"> / student / year</span>
              </p>
              <p className="text-sm text-muted-foreground">{p.description}</p>
              <p className="text-xs text-muted-foreground">
                Default limit {p.defaultLimit} students · {count} active school{count === 1 ? '' : 's'}
              </p>
              <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                {p.modules.map((m) => (
                  <li key={m} className="flex items-center gap-1.5">
                    <Check className="size-3 text-success" />
                    {m}
                  </li>
                ))}
              </ul>
              <Button variant="outline" size="sm" className="mt-auto w-fit" onClick={() => setEditing(p)}>
                <Pencil />
                Edit
              </Button>
            </GlassPanel>
          )
        })}
      </div>

      {editing ? <PlanDialog key={editing.id} plan={editing} isNew={!platform.plans.some((p) => p.id === editing.id)} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}

function PlanDialog({ plan, isNew, onClose }: { plan: Plan; isNew: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(plan)
  const [tried, setTried] = useState(false)
  const set = (patch: Partial<Plan>) => setDraft((d) => ({ ...d, ...patch }))
  const bad = { code: !draft.code.trim(), name: !draft.name.trim(), price: !(draft.pricePerStudent > 0), limit: !(draft.defaultLimit > 0), modules: !draft.modules.length }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? 'New plan' : `Edit ${plan.name}`}</DialogTitle>
          <DialogDescription>Changes apply to new subscriptions and renewals. Existing invoices keep their amounts.</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          <Field label="Code" required>
            <Input aria-invalid={tried && bad.code} value={draft.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} placeholder="e.g. STANDARD" />
          </Field>
          <Field label="Name" required>
            <Input aria-invalid={tried && bad.name} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Price per student per year (₹)" required>
            <Input aria-invalid={tried && bad.price} type="number" min={0} step="0.01" value={draft.pricePerStudent || ''} onChange={(e) => set({ pricePerStudent: Number(e.target.value) })} />
          </Field>
          <Field label="Default student limit" required>
            <Input aria-invalid={tried && bad.limit} type="number" min={1} value={draft.defaultLimit || ''} onChange={(e) => set({ defaultLimit: Number(e.target.value) })} />
          </Field>
          <Field label="Description" span>
            <Textarea value={draft.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <p className="text-xs font-medium">
              Modules included<span className="text-destructive"> *</span>
            </p>
            <div className={`grid grid-cols-1 gap-1.5 rounded-lg p-2 sm:grid-cols-2 ${tried && bad.modules ? 'ring-1 ring-destructive' : 'bg-muted/40'}`}>
              {ALL_MODULES.map((m) => (
                <label key={m} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={draft.modules.includes(m)} onCheckedChange={(c) => set({ modules: c ? [...draft.modules, m] : draft.modules.filter((x) => x !== m) })} />
                  {m}
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Switch checked={draft.active} onCheckedChange={(c) => set({ active: c })} />
            Offer this plan to schools
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              setTried(true)
              if (Object.values(bad).some(Boolean)) return
              try {
                await savePlan({ ...draft, code: draft.code.trim(), name: draft.name.trim(), modules: ALL_MODULES.filter((m) => draft.modules.includes(m)) })
                toast.success(`${draft.name} saved.`)
                onClose()
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            Save plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
