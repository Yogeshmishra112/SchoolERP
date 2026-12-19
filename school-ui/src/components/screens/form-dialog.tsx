'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NotSpecified } from '@/components/shared/not-specified'
import { FormBody, initialValues, validate, type FormValue, type FormValues } from '@/components/screens/form-body'
import type { ActionSpec, ChoiceSpec, FormSection, FormSpec } from '@/lib/screens/types'
import { cn } from '@/lib/utils'

const sizeClass = { md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' } as const

function allSections(form: FormSpec): FormSection[] {
  return form.steps ? form.steps.flatMap((s) => s.sections ?? []) : (form.sections ?? [])
}

/** Renders a FormSpec in a dialog. Saves to nothing yet — the demo toasts. */
export function FormDialog({ form, open, onOpenChange }: { form: FormSpec; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [values, setValues] = useState<FormValues>(() => initialValues(allSections(form)))
  const [invalid, setInvalid] = useState<string[]>([])
  const [step, setStep] = useState(0)

  const steps = form.steps
  const current = steps ? steps[step]! : null
  const sections = current ? (current.sections ?? []) : (form.sections ?? [])
  const size = form.size ?? (sections.reduce((n, s) => n + s.fields.length, 0) > 6 ? 'lg' : 'md')
  const isLast = !steps || step === steps.length - 1

  function onChange(name: string, value: FormValue) {
    setValues((v) => ({ ...v, [name]: value }))
    setInvalid((i) => i.filter((x) => x !== name))
  }

  function reset() {
    setValues(initialValues(allSections(form)))
    setInvalid([])
    setStep(0)
  }

  function next(e?: React.FormEvent, draft = false) {
    e?.preventDefault()
    const missing = draft ? [] : validate(sections, values)
    if (missing.length) {
      setInvalid(missing)
      toast.error('Fill the required fields marked *')
      return
    }
    if (!isLast) {
      setStep((s) => s + 1)
      return
    }
    toast.success(draft ? 'Saved as draft (demo)' : (form.successMessage ?? `${form.title}: saved (demo data)`))
    onOpenChange(false)
    reset()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) reset()
      }}
    >
      <DialogContent className={cn('max-h-[90svh] gap-0 overflow-hidden p-0', sizeClass[size])}>
        <form onSubmit={(e) => next(e)} className="flex max-h-[90svh] flex-col">
          <DialogHeader className="border-b p-4">
            <DialogTitle>{form.title}</DialogTitle>
            {form.description ? <DialogDescription>{form.description}</DialogDescription> : null}
            {steps ? (
              <ol className="mt-2 flex flex-wrap items-center gap-1 text-xs">
                {steps.map((s, i) => (
                  <li key={s.title} className="flex items-center gap-1">
                    <span
                      className={cn(
                        'flex items-center gap-1.5 rounded-full px-2 py-0.5',
                        i === step ? 'bg-primary text-primary-foreground' : i < step ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {i + 1}. {s.title}
                    </span>
                    {i < steps.length - 1 ? <ChevronRight className="size-3 text-muted-foreground" /> : null}
                  </li>
                ))}
              </ol>
            ) : null}
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 scrollbar-thin">
            {current?.notSpecified ? (
              <NotSpecified>{current.notSpecified}</NotSpecified>
            ) : (
              <FormBody sections={sections} values={values} onChange={onChange} invalid={invalid} columns={size === 'md' ? 2 : 3} />
            )}
          </div>
          <DialogFooter className="m-0 border-t p-3">
            {steps && step > 0 ? (
              <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
                Previous
              </Button>
            ) : (
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
            )}
            {form.secondaryLabel && isLast ? (
              <Button type="button" variant="secondary" onClick={() => next(undefined, true)}>
                {form.secondaryLabel}
              </Button>
            ) : null}
            <Button type="submit">{isLast ? (form.submitLabel ?? 'Submit') : 'Next'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** "Pick a path" dialogs: Aadhaar check vs fresh form, link staff vs new counselor, etc. */
export function ChoiceDialog({ choice, open, onOpenChange }: { choice: ChoiceSpec; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter()
  const [form, setForm] = useState<FormSpec | null>(null)

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{choice.title}</DialogTitle>
            {choice.description ? <DialogDescription>{choice.description}</DialogDescription> : null}
          </DialogHeader>
          <div className="grid gap-2">
            {choice.options.map((o) => (
              <button
                key={o.label}
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  if (o.href) router.push(o.href)
                  else if (o.form) setForm(o.form)
                  else toast.info(o.toast ?? `${o.label}: not specified yet`)
                }}
                className="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
              >
                {o.icon ? (
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <o.icon className="size-4" />
                  </span>
                ) : null}
                <span>
                  <span className="block text-sm font-medium">{o.label}</span>
                  <span className="block text-xs text-muted-foreground">{o.description}</span>
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      {form ? <FormDialog form={form} open={!!form} onOpenChange={(o) => !o && setForm(null)} /> : null}
    </>
  )
}

export function ActionButton({ action, size = 'default' }: { action: ActionSpec; size?: 'default' | 'sm' }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const Icon = action.icon

  return (
    <>
      <Button
        variant={action.variant ?? 'default'}
        size={size}
        className="rounded-lg"
        onClick={() => {
          if (action.href) router.push(action.href)
          else if (action.form || action.choice) setOpen(true)
          else toast.info(action.toast ?? `${action.label} (demo)`)
        }}
      >
        {Icon ? <Icon /> : null}
        {action.label}
      </Button>
      {action.form ? <FormDialog form={action.form} open={open} onOpenChange={setOpen} /> : null}
      {action.choice ? <ChoiceDialog choice={action.choice} open={open} onOpenChange={setOpen} /> : null}
    </>
  )
}
