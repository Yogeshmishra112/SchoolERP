'use client'

import { Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { readPhotoFile } from '@/lib/api/student-profile'
import { errorMessage } from '@/lib/api/client'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { NativeSelect } from '@/components/shared/native-select'
import type { FieldSpec, FormSection } from '@/lib/screens/types'
import { cn } from '@/lib/utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export type FormValue = string | boolean | string[]
export type FormValues = Record<string, FormValue>

export function initialValues(sections: FormSection[]): FormValues {
  const v: FormValues = {}
  for (const s of sections)
    for (const f of s.fields) {
      if (f.type === 'checkbox' || f.type === 'switch') v[f.name] = f.defaultValue === 'true'
      else if (f.type === 'checkboxes') v[f.name] = []
      else v[f.name] = f.defaultValue ?? ''
    }
  return v
}

/** Required fields are the asterisks in feature-notes §23; we don't relax them. */
export function validate(sections: FormSection[], values: FormValues): string[] {
  const missing: string[] = []
  for (const s of sections)
    for (const f of s.fields) {
      if (!f.required) continue
      const v = values[f.name]
      if (v === undefined || v === '' || v === false || (Array.isArray(v) && v.length === 0)) missing.push(f.name)
    }
  return missing
}

const spanClass = { 1: '', 2: 'sm:col-span-2', 3: 'sm:col-span-2 lg:col-span-3' } as const

export function FormBody({
  sections,
  values,
  onChange,
  invalid,
  columns = 3,
  renderField,
}: {
  sections: FormSection[]
  values: FormValues
  onChange: (name: string, value: FormValue) => void
  invalid: string[]
  columns?: 2 | 3
  /** A custom control for a field (e.g. sibling quick-fill); undefined keeps the standard one. */
  renderField?: (field: FieldSpec) => React.ReactNode | undefined
}) {
  return (
    <div className="flex flex-col gap-6">
      {sections.map((section, i) => (
        <section key={section.title ?? i} className="flex flex-col gap-3">
          {section.title ? (
            <div>
              <h3 className="text-sm font-semibold">{section.title}</h3>
              {section.description ? <p className="text-xs text-muted-foreground">{section.description}</p> : null}
            </div>
          ) : null}
          <div className={cn('grid gap-3 sm:grid-cols-2', columns === 3 && 'lg:grid-cols-3')}>
            {section.fields.map((f) => {
              const custom = renderField?.(f)
              if (custom !== undefined) return <div key={f.name} className={spanClass[f.span ?? 1]}>{custom}</div>
              return <Field key={f.name} field={f} value={values[f.name]} onChange={onChange} invalid={invalid.includes(f.name)} />
            })}
          </div>
          {section.table ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {section.table.columns.map((c) => (
                    <TableHead key={c}>
                      {c}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {section.table.rows.map((r, ri) => (
                  <TableRow key={ri}>
                    {r.map((c, ci) => (
                      <TableCell key={ci}>
                        {c}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </section>
      ))}
    </div>
  )
}

function Field({
  field: f,
  value,
  onChange,
  invalid,
}: {
  field: FieldSpec
  value: FormValue | undefined
  onChange: (name: string, value: FormValue) => void
  invalid: boolean
}) {
  const id = `f-${f.name}`
  const label = (
    <Label htmlFor={id} className="text-xs font-medium text-foreground/80">
      {f.label}
      {f.required ? <span className="text-destructive">*</span> : null}
    </Label>
  )
  const wrap = (control: React.ReactNode) => (
    <div className={cn('flex flex-col gap-1.5', spanClass[f.span ?? 1])}>
      {label}
      {control}
      {invalid ? (
        <p className="text-xs text-destructive">Required</p>
      ) : f.hint ? (
        <p className="text-xs text-muted-foreground">{f.hint}</p>
      ) : null}
    </div>
  )

  switch (f.type) {
    case 'select':
      return wrap(
        <NativeSelect
          id={id}
          aria-invalid={invalid || undefined}
          options={f.options ?? []}
          placeholder={f.placeholder ?? 'Select'}
          value={String(value ?? '')}
          onChange={(e) => onChange(f.name, e.target.value)}
        />,
      )
    case 'textarea':
      return wrap(
        <Textarea
          id={id}
          aria-invalid={invalid || undefined}
          placeholder={f.placeholder}
          value={String(value ?? '')}
          onChange={(e) => onChange(f.name, e.target.value)}
        />,
      )
    case 'checkbox':
      return (
        <label className={cn('flex items-center gap-2 self-end py-1.5 text-sm', spanClass[f.span ?? 1])}>
          <Checkbox checked={Boolean(value)} onCheckedChange={(v) => onChange(f.name, Boolean(v))} />
          {f.label}
          {f.required ? <span className="text-destructive">*</span> : null}
        </label>
      )
    case 'switch':
      return (
        <label className={cn('flex items-center justify-between gap-2 self-end rounded-lg border px-3 py-2 text-sm', spanClass[f.span ?? 1])}>
          <span>
            {f.label}
            {f.hint ? <span className="block text-xs text-muted-foreground">{f.hint}</span> : null}
          </span>
          <Switch checked={Boolean(value)} onCheckedChange={(v) => onChange(f.name, Boolean(v))} />
        </label>
      )
    case 'checkboxes': {
      const list = Array.isArray(value) ? value : []
      return wrap(
        <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-lg border p-3">
          {(f.options ?? []).map((o) => (
            <label key={o} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={list.includes(o)}
                onCheckedChange={(v) => onChange(f.name, v ? [...list, o] : list.filter((x) => x !== o))}
              />
              {o}
            </label>
          ))}
        </div>,
      )
    }
    case 'radio':
      return wrap(
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-invalid={invalid || undefined}>
          {(f.options ?? []).map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={value === o}
              onClick={() => onChange(f.name, o)}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-sm transition-colors',
                value === o ? 'border-primary bg-primary/10 font-medium text-primary' : 'hover:bg-muted',
                invalid && value !== o && 'border-destructive/50',
              )}
            >
              {o}
            </button>
          ))}
        </div>,
      )
    case 'file':
      if (/photo$/i.test(f.name)) {
        const src = typeof value === 'string' && value.startsWith('data:image') ? value : ''
        return wrap(
          <div className="flex h-16 items-center gap-3 rounded-lg border border-dashed px-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file */}
            {src ? <img src={src} alt="" className="size-12 rounded-md object-cover" /> : <Upload className="size-4 text-muted-foreground" />}
            <label htmlFor={id} className="flex-1 cursor-pointer text-xs text-muted-foreground hover:text-foreground">
              {src ? 'Change photo' : (f.placeholder ?? 'Choose photo')}
              <input
                id={id}
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) readPhotoFile(file).then((url) => onChange(f.name, url), (err) => toast.error(errorMessage(err)))
                }}
              />
            </label>
            {src ? (
              <button type="button" aria-label={`Remove ${f.label}`} className="text-muted-foreground hover:text-foreground" onClick={() => onChange(f.name, '')}>
                <X className="size-4" />
              </button>
            ) : null}
          </div>,
        )
      }
      return wrap(
        <label
          htmlFor={id}
          className="flex h-16 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-muted/50"
        >
          <Upload className="size-4" />
          {value ? String(value) : f.placeholder ?? 'Choose file'}
          <input
            id={id}
            type="file"
            className="sr-only"
            onChange={(e) => onChange(f.name, e.target.files?.[0]?.name ?? '')}
          />
        </label>,
      )
    default:
      return wrap(
        <Input
          id={id}
          type={f.type === 'search' ? 'search' : f.type}
          aria-invalid={invalid || undefined}
          placeholder={f.placeholder}
          value={String(value ?? '')}
          onChange={(e) => onChange(f.name, e.target.value)}
        />,
      )
  }
}
