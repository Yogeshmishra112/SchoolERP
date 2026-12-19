'use client'

import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, Circle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { FormBody, initialValues, validate, type FormValue, type FormValues } from './form-body'
import type { FormSection, FormSpec } from '@/lib/screens/types'
import { cn } from '@/lib/utils'
import { ApiError, errorMessage } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import { SUBMITTERS, type SubmitterKey } from '@/lib/forms/submitters'

/** A FormSpec rendered as a full page: one glass panel per section, sticky action bar. */
export function FormPage({ form, backHref, backLabel, action }: { form: FormSpec; backHref: string; backLabel: string; action?: SubmitterKey }) {
  const router = useRouter()
  const qc = useQueryClient()
  const { scope, enabled } = useApiScope()
  const submitter = action ? SUBMITTERS[action] : undefined
  // Query-string context for the submitter, e.g. ?enquiry=<id> when converting an enquiry.
  const search = useSearchParams()
  const context = useMemo(() => Object.fromEntries(search.entries()), [search])
  const setup = useQuery({
    queryKey: [...scope, 'form-setup', action, search.toString()],
    queryFn: () => submitter!.setup!(context),
    enabled: enabled && !!submitter?.setup,
    staleTime: 5 * 60_000,
  })
  // Option lists from the API (this school's classes, departments) replace the reference lists.
  const sections = useMemo(
    () =>
      (form.sections ?? []).map((sec) => ({
        ...sec,
        fields: sec.fields.map((f) => ({
          ...f,
          ...(setup.data?.options?.[f.name] ? { options: setup.data.options[f.name] } : {}),
          ...(setup.data?.hints?.[f.name] ? { hint: setup.data.hints[f.name] } : {}),
        })),
      })),
    [form.sections, setup.data],
  )
  const fresh = () => ({ ...initialValues(form.sections ?? []), ...(submitter?.defaults?.() ?? {}), ...(setup.data?.defaults ?? {}) })
  const [values, setValues] = useState<FormValues>(fresh)
  // School-dependent defaults arrive after the first render: fill only fields still empty.
  const [appliedSetup, setAppliedSetup] = useState<unknown>(null)
  if (setup.data && appliedSetup !== setup.data) {
    setAppliedSetup(setup.data)
    const extra = setup.data.defaults ?? {}
    setValues((v) => ({ ...v, ...Object.fromEntries(Object.entries(extra).filter(([k]) => v[k] === '' || v[k] === undefined)) }))
  }
  const [invalid, setInvalid] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  function onChange(name: string, value: FormValue) {
    setValues((v) => ({ ...v, [name]: value }))
    setInvalid((i) => i.filter((x) => x !== name))
  }

  async function submit(e: React.FormEvent, secondary = false) {
    e.preventDefault()
    const missing = validate(sections, values)
    if (missing.length) {
      setInvalid(missing)
      toast.error(`Fill the ${missing.length} required field${missing.length > 1 ? 's' : ''} marked *`)
      document.getElementById(`f-${missing[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    if (!submitter) {
      toast.success(form.successMessage ?? `${form.title}: saved (demo data)`)
      if (secondary) setValues(fresh())
      else router.push(backHref)
      return
    }
    setSaving(true)
    try {
      const done = await submitter.submit(values, context)
      await qc.invalidateQueries({ queryKey: scope })
      toast.success(done.message)
      if (secondary) setValues(fresh())
      else router.push(done.href)
    } catch (err) {
      if (err instanceof ApiError && err.details.length) {
        const fields = err.details.map((d) => (d.path ? (submitter.fieldOf?.[d.path] ?? d.path.split('.').at(-1)!) : '')).filter(Boolean)
        setInvalid(fields)
        document.getElementById(`f-${fields[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={cn('mx-auto w-full', sections.length > 1 && '3xl:grid 3xl:max-w-[95rem] 3xl:grid-cols-[minmax(0,1fr)_18rem] 3xl:items-start 3xl:gap-4')}>
      <form onSubmit={(e) => submit(e)} className="mx-auto flex w-full max-w-[75rem] flex-col gap-4 pb-20">
        <div>
          <Button variant="ghost" size="sm" render={<Link href={backHref} />} nativeButton={false} className="-ml-2 mb-1">
            <ArrowLeft data-icon="inline-start" />
            {backLabel}
          </Button>
          <PageHeader title={form.title} description={setup.data?.description ?? form.description} />
        </div>

        {sections.map((section, i) => (
          <div key={section.title ?? i} id={`form-section-${i}`} className="scroll-mt-4">
            <GlassPanel className="p-4 sm:p-5">
              <FormBody
                sections={[section]}
                values={values}
                onChange={onChange}
                invalid={invalid}
                renderField={(f) => {
                  const Widget = submitter?.widgets?.[f.name]
                  return Widget ? <Widget setMany={(patch) => setValues((v) => ({ ...v, ...patch }))} /> : undefined
                }}
              />
            </GlassPanel>
          </div>
        ))}

        <div className="glass-strong sticky bottom-3 z-10 flex items-center justify-between gap-2 rounded-2xl px-4 py-3">
          <p className="hidden text-xs text-muted-foreground sm:block">
            Fields marked <span className="text-destructive">*</span> are required.{submitter ? '' : ' Demo only — nothing is saved.'}
          </p>
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="ghost" render={<Link href={backHref} />} nativeButton={false}>
              Cancel
            </Button>
            {form.secondaryLabel ? (
              <Button type="button" variant="outline" onClick={(e) => submit(e as unknown as React.FormEvent, true)}>
                {form.secondaryLabel}
              </Button>
            ) : null}
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : (form.submitLabel ?? 'Save')}
            </Button>
          </div>
        </div>
      </form>
      {sections.length > 1 ? <SectionGuide sections={sections} values={values} /> : null}
    </div>
  )
}

/** Wide screens: the form's sections with how many required fields are filled; a click jumps there. */
function SectionGuide({ sections, values }: { sections: FormSection[]; values: FormValues }) {
  const rows = sections.map((sec, i) => {
    const required = sec.fields.filter((f) => f.required).length
    const missing = validate([sec], values).length
    return { i, title: sec.title ?? `Section ${i + 1}`, required, done: required - missing }
  })
  const total = rows.reduce((a, r) => a + r.required, 0)
  const done = rows.reduce((a, r) => a + r.done, 0)
  return (
    <GlassPanel className="sticky top-4 hidden flex-col gap-3 p-4 3xl:flex">
      <div>
        <p className="text-sm font-semibold">Sections</p>
        <p className="text-xs text-muted-foreground">
          {done} of {total} required fields filled
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${total ? (done / total) * 100 : 100}%` }} />
        </div>
      </div>
      <ol className="flex flex-col">
        {rows.map((r) => {
          const complete = r.done === r.required
          const Icon = complete ? CheckCircle2 : Circle
          return (
            <li key={r.i}>
              <button
                type="button"
                onClick={() => document.getElementById(`form-section-${r.i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted/60"
              >
                <Icon className={cn('size-4 shrink-0', complete ? 'text-success' : 'text-muted-foreground')} />
                <span className="min-w-0 flex-1 truncate">{r.title}</span>
                {r.required ? (
                  <span className={cn('text-xs tabular-nums', complete ? 'text-muted-foreground' : 'text-warning')}>
                    {r.done}/{r.required}
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ol>
    </GlassPanel>
  )
}
