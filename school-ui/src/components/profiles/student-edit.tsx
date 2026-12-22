'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/shared/native-select'
import { ApiError, errorMessage } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import { localToday } from '@/lib/api/dates'
import { useUpdateStudent, type ApiStudent } from '@/lib/api/students'
import {
  BLOOD_GROUPS,
  COMMUNITIES,
  GENDERS,
  HOUSE_COLORS,
  HOUSE_ROLES,
  INDIAN_STATES,
  RELAXATION_CATEGORIES,
  SOCIAL_CATEGORIES,
  UP_DISTRICTS,
} from '@/lib/mock/data'
import { classLabel, fetchClasses, type ApiClass } from '@/lib/screens/sources'
import { cn } from '@/lib/utils'

type V = Record<string, string | boolean | string[]>

export interface EditField {
  key: string
  label: string
  type?: 'text' | 'date' | 'month' | 'number' | 'tel' | 'email' | 'select' | 'textarea' | 'checkbox' | 'checkboxes'
  options?: readonly string[]
  required?: boolean
  placeholder?: string
  hint?: string
  span?: 1 | 2 | 3
  /** Shown only when this returns true for the current values. */
  when?: (v: V) => boolean
}

export interface EditBlock {
  id: string
  title: string
  description?: string
  fields: EditField[] | ((classes: ApiClass[], v: V) => EditField[])
  init: (s: ApiStudent, classes: ApiClass[]) => V
  body: (v: V, classes: ApiClass[]) => Record<string, unknown>
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const opt = (v: unknown) => str(v) || null
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const numOrNull = (v: unknown) => (str(v) === '' ? null : Number(str(v)))

/** Parent details as the form sends them: "" clears, the masked Aadhaar is sent back as is (kept). */
const parentKeys = (who: 'father' | 'mother' | 'guardian') => [`${who}Mobile`, `${who}Email`, `${who}Occupation`, `${who}Aadhaar`, `${who}Dob`, `${who}Income`]

const PREVIOUS: Array<[key: string, label: string, type?: EditField['type'], options?: readonly string[]]> = [
  ['Institute', 'Institute Name'],
  ['Board', 'Board'],
  ['Last class', 'Last Cleared Class'],
  ['Passing session', 'Passing Session'],
  ['TC number', 'TC Number'],
  ['School address', 'School Address'],
  ['District', 'District'],
  ['State', 'State', 'select', INDIAN_STATES],
  ['PIN', 'PIN Code'],
]

export const DOCUMENTS = [
  'Aadhar Card',
  'Transfer Certificate',
  'Character Certificate',
  'Last Year Marksheet',
  'Income Certificate',
  'Caste Certificate',
  'Residential Certificate',
  'Birth Certificate',
] as const

export const BLOCKS: Record<string, EditBlock> = {
  admission: {
    id: 'admission',
    title: 'Admission & Academic Info',
    description: 'Changing the class or section moves the student for this session.',
    fields: (classes, v) => [
      { key: 'admissionNo', label: 'Admission Number', required: true },
      { key: 'regNo', label: 'Registration Number' },
      { key: 'srNo', label: 'SR Number' },
      { key: 'penNo', label: 'PEN Number' },
      { key: 'apaarId', label: 'APAAR ID', hint: '12 digits' },
      { key: 'classLabel', label: 'Class - Stream', type: 'select', options: classes.map(classLabel), required: true },
      { key: 'section', label: 'Section', type: 'select', options: classes.find((c) => classLabel(c) === v.classLabel)?.sections ?? [], required: true },
      { key: 'rollNo', label: 'Roll Number', type: 'number' },
      { key: 'admissionDate', label: 'Admission Date', type: 'date', required: true },
      { key: 'studentType', label: 'Student Admission Type', type: 'select', options: ['New Student', 'Old Student'], required: true },
      { key: 'admissionType', label: 'Admission Type', type: 'select', options: ['Regular', 'Private'], required: true },
      { key: 'relaxation', label: 'Fee Relaxation Category', type: 'select', options: RELAXATION_CATEGORIES, required: true },
    ],
    init: (st, classes) => ({
      admissionNo: st.admissionNo,
      regNo: s(st.regNo),
      srNo: s(st.srNo),
      penNo: s(st.penNo),
      apaarId: s(st.apaarId),
      classLabel: s(classes.find((c) => c.id === st.classId) ? classLabel(classes.find((c) => c.id === st.classId)!) : ''),
      section: s(st.section),
      rollNo: s(st.rollNo),
      admissionDate: st.admissionDate,
      studentType: st.studentType,
      admissionType: st.admissionType,
      relaxation: st.relaxation,
    }),
    body: (v, classes) => ({
      admissionNo: str(v.admissionNo),
      regNo: opt(v.regNo),
      srNo: opt(v.srNo),
      penNo: opt(v.penNo),
      apaarId: opt(v.apaarId),
      classId: classes.find((c) => classLabel(c) === v.classLabel)?.id,
      section: str(v.section),
      rollNo: numOrNull(v.rollNo),
      admissionDate: str(v.admissionDate),
      studentType: str(v.studentType),
      admissionType: str(v.admissionType),
      relaxation: str(v.relaxation),
    }),
  },
  personal: {
    id: 'personal',
    title: 'Personal Info',
    fields: [
      { key: 'firstName', label: 'First Name', required: true },
      { key: 'middleName', label: 'Middle Name' },
      { key: 'lastName', label: 'Last Name' },
      { key: 'gender', label: 'Gender', type: 'select', options: GENDERS, required: true },
      { key: 'dob', label: 'Date of Birth', type: 'date', required: true },
      { key: 'aadhaar', label: 'Aadhar Number', placeholder: 'Leave empty to keep the saved one', hint: '12 digits' },
      { key: 'mobile', label: 'Mobile Number', type: 'tel', required: true },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'community', label: 'Community', type: 'select', options: COMMUNITIES },
      { key: 'category', label: 'Category', type: 'select', options: SOCIAL_CATEGORIES },
      { key: 'caste', label: 'Caste' },
      { key: 'bloodGroup', label: 'Blood Group', type: 'select', options: BLOOD_GROUPS },
      { key: 'disability', label: 'Disability (if any)' },
      { key: 'identificationMark', label: 'Identification Mark', span: 2 },
    ],
    init: (st) => ({
      firstName: st.firstName,
      middleName: s(st.middleName),
      lastName: s(st.lastName),
      gender: s(st.gender),
      dob: st.dob,
      aadhaar: '',
      mobile: st.mobile,
      email: s(st.email),
      community: s(st.community),
      category: s(st.category),
      caste: s(st.caste),
      bloodGroup: s(st.bloodGroup),
      disability: s(st.parents?.disability),
      identificationMark: s(st.parents?.identificationMark),
    }),
    body: (v) => ({
      firstName: str(v.firstName),
      middleName: opt(v.middleName),
      lastName: opt(v.lastName),
      gender: opt(v.gender),
      dob: str(v.dob),
      ...(str(v.aadhaar) ? { aadhaar: str(v.aadhaar).replace(/\s|-/g, '') } : {}),
      mobile: str(v.mobile),
      email: opt(v.email),
      community: opt(v.community),
      category: opt(v.category),
      caste: opt(v.caste),
      bloodGroup: opt(v.bloodGroup),
      parents: { disability: str(v.disability), identificationMark: str(v.identificationMark) },
    }),
  },
  parents: {
    id: 'parents',
    title: 'Parent / Guardian Info',
    description: 'Aadhaar numbers show only the last 4 digits; leave them as they are to keep them.',
    fields: (['father', 'mother', 'guardian'] as const).flatMap((who): EditField[] => {
      const W = who[0]!.toUpperCase() + who.slice(1)
      return [
        { key: `${who}Name`, label: `${W}'s Name`, required: who === 'father' },
        ...(who === 'guardian' ? [{ key: 'guardianRelation', label: 'Guardian Relation' } as EditField] : []),
        { key: `${who}Mobile`, label: `${W} Mobile`, type: 'tel' },
        { key: `${who}Email`, label: `${W} Email`, type: 'email' },
        { key: `${who}Occupation`, label: `${W} Occupation` },
        { key: `${who}Aadhaar`, label: `${W} Aadhar` },
        { key: `${who}Dob`, label: `${W} Date of Birth`, type: 'date' },
        { key: `${who}Income`, label: `${W} Annual Income (₹)`, type: 'number' },
      ]
    }),
    init: (st) => {
      const p = st.parents ?? {}
      const v: V = { fatherName: s(st.fatherName), motherName: s(st.motherName), guardianName: s(p.guardianName), guardianRelation: s(p.guardianRelation) }
      for (const who of ['father', 'mother', 'guardian'] as const) for (const k of parentKeys(who)) v[k] = s(p[k])
      return v
    },
    body: (v) => {
      const parents: Record<string, string | number | null> = { guardianName: str(v.guardianName), guardianRelation: str(v.guardianRelation) }
      for (const who of ['father', 'mother', 'guardian'] as const)
        for (const k of parentKeys(who)) {
          const raw = str(v[k])
          // A typed Aadhaar may have spaces or dashes; the masked one (XXXX-XXXX-1234) goes back as is and is kept.
          parents[k] = k.endsWith('Income') ? numOrNull(raw) : k.endsWith('Aadhaar') && !raw.startsWith('X') ? raw.replace(/[\s-]/g, '') : raw
        }
      return { fatherName: opt(v.fatherName), motherName: opt(v.motherName), parents }
    },
  },
  address: {
    id: 'address',
    title: 'Address Info',
    fields: [
      { key: 'line', label: 'Current Address', required: true, span: 3 },
      { key: 'state', label: 'Current State', type: 'select', options: INDIAN_STATES, required: true },
      { key: 'district', label: 'Current District', required: true, hint: 'Type or pick' },
      { key: 'pin', label: 'Current PIN Code' },
      { key: 'sameAsCurrent', label: 'Permanent address is the same as current', type: 'checkbox', span: 3 },
      { key: 'permanentLine', label: 'Permanent Address', span: 3, when: (v) => !v.sameAsCurrent },
      { key: 'permanentState', label: 'Permanent State', type: 'select', options: INDIAN_STATES, when: (v) => !v.sameAsCurrent },
      { key: 'permanentDistrict', label: 'Permanent District', when: (v) => !v.sameAsCurrent },
      { key: 'permanentPin', label: 'Permanent PIN Code', when: (v) => !v.sameAsCurrent },
    ],
    init: (st) => {
      const a = st.addressDetail ?? {}
      return {
        line: s(a.line ?? st.address),
        state: s(a.state),
        district: s(a.district ?? st.district),
        pin: s(a.pin),
        sameAsCurrent: !!a.sameAsCurrent,
        permanentLine: s(a.permanentLine),
        permanentState: s(a.permanentState),
        permanentDistrict: s(a.permanentDistrict),
        permanentPin: s(a.permanentPin),
      }
    },
    body: (v) => ({
      address: {
        line: str(v.line),
        state: str(v.state),
        district: str(v.district),
        pin: str(v.pin),
        sameAsCurrent: !!v.sameAsCurrent,
        ...(v.sameAsCurrent
          ? {}
          : { permanentLine: str(v.permanentLine), permanentState: str(v.permanentState), permanentDistrict: str(v.permanentDistrict), permanentPin: str(v.permanentPin) }),
      },
    }),
  },
  transport: {
    id: 'transport',
    title: 'Transport Info',
    description: 'Transport is charged only in the months it is used. Vehicles and routes come from the Transportation module once it is connected; type them for now.',
    fields: [
      { key: 'using', label: 'Using Transport?', type: 'select', options: ['Yes', 'No'], required: true },
      { key: 'vehicle', label: 'Vehicle', when: (v) => v.using === 'Yes' },
      { key: 'route', label: 'Route', when: (v) => v.using === 'Yes' },
      { key: 'stop', label: 'Stop', when: (v) => v.using === 'Yes' },
      { key: 'fee', label: 'Monthly Fee (₹)', type: 'number', when: (v) => v.using === 'Yes' },
      {
        key: 'from',
        label: 'Charge from (month)',
        type: 'month',
        when: (v) => v.using === 'Yes' && (v.wasUsing !== 'Yes' || str(v.fee) !== str(v.oldFee)),
        hint: 'Starting transport: the first month charged. Changing the fee: the month the new fee starts; earlier months keep the old fee.',
      },
      {
        key: 'until',
        label: 'Last month charged',
        type: 'month',
        required: true,
        when: (v) => v.using === 'No' && v.hadTransport === 'Yes',
        hint: 'Transport stops after this month (pick an earlier month to correct it). Months already paid stay on record.',
      },
    ],
    init: (st) => ({
      using: st.transport ? 'Yes' : 'No',
      wasUsing: st.transport ? 'Yes' : 'No',
      hadTransport: st.transport || st.transportPeriods?.length ? 'Yes' : 'No',
      vehicle: s(st.transport?.vehicle),
      route: s(st.transport?.route),
      stop: s(st.transport?.stop),
      fee: s(st.transport?.fee),
      oldFee: s(st.transport?.fee),
      from: localToday().slice(0, 7),
      until: (!st.transport && st.transportPeriods?.at(-1)?.until) || localToday().slice(0, 7),
    }),
    body: (v) => {
      if (v.using !== 'Yes') return { transport: null, ...(v.hadTransport === 'Yes' && str(v.until) ? { transportUntil: str(v.until) } : {}) }
      // The month matters only when transport starts or its fee changes; otherwise the start month is kept.
      const changed = v.wasUsing !== 'Yes' || str(v.fee) !== str(v.oldFee)
      return {
        transport: { vehicle: str(v.vehicle), route: str(v.route), stop: str(v.stop), fee: Number(str(v.fee) || 0), ...(changed && str(v.from) ? { from: str(v.from) } : {}) },
      }
    },
  },
  house: {
    id: 'house',
    title: 'House Info',
    fields: [
      { key: 'name', label: 'House Name' },
      { key: 'color', label: 'House Color', type: 'select', options: HOUSE_COLORS },
      { key: 'role', label: 'Membership Role', type: 'select', options: HOUSE_ROLES },
    ],
    init: (st) => ({ name: s(st.house?.name), color: s(st.house?.color), role: s(st.house?.role) }),
    body: (v) => ({ house: { name: str(v.name), color: str(v.color), role: str(v.role) } }),
  },
  hostel: {
    id: 'hostel',
    title: 'Hostel Info',
    description: 'Leave everything empty for a day scholar.',
    fields: [
      { key: 'name', label: 'Hostel' },
      { key: 'room', label: 'Room' },
      { key: 'bed', label: 'Bed' },
      { key: 'warden', label: 'Warden' },
    ],
    init: (st) => ({ name: s(st.hostel?.name), room: s(st.hostel?.room), bed: s(st.hostel?.bed), warden: s(st.hostel?.warden) }),
    body: (v) => {
      const h = { name: str(v.name), room: str(v.room), bed: str(v.bed), warden: str(v.warden) }
      return { hostel: Object.values(h).some(Boolean) ? h : null }
    },
  },
  previous: {
    id: 'previous',
    title: 'Previous School Info',
    fields: PREVIOUS.map(([key, label, type, options]) => ({ key, label, type, options })),
    init: (st) => Object.fromEntries(PREVIOUS.map(([k]) => [k, s(st.previousSchool?.[k])])),
    body: (v) => ({ previousSchool: Object.fromEntries(PREVIOUS.map(([k]) => [k, str(v[k])]).filter(([, x]) => x)) }),
  },
  medical: {
    id: 'medical',
    title: 'Medical',
    fields: [
      { key: 'allergies', label: 'Allergies', span: 2 },
      { key: 'visionCheck', label: 'Vision' },
      { key: 'conditions', label: 'Medical conditions', span: 2 },
      { key: 'medication', label: 'Regular medication' },
      { key: 'heightCm', label: 'Height (cm)', type: 'number' },
      { key: 'weightKg', label: 'Weight (kg)', type: 'number' },
      { key: 'doctorName', label: 'Family doctor' },
      { key: 'doctorPhone', label: "Doctor's phone", type: 'tel' },
      { key: 'emergencyName', label: 'Emergency contact' },
      { key: 'emergencyPhone', label: 'Emergency phone', type: 'tel' },
      { key: 'notes', label: 'Notes', type: 'textarea', span: 3 },
    ],
    init: (st) => Object.fromEntries(['allergies', 'visionCheck', 'conditions', 'medication', 'heightCm', 'weightKg', 'doctorName', 'doctorPhone', 'emergencyName', 'emergencyPhone', 'notes'].map((k) => [k, s(st.medical?.[k as keyof typeof st.medical])])),
    body: (v) => ({
      medical: {
        allergies: str(v.allergies),
        visionCheck: str(v.visionCheck),
        conditions: str(v.conditions),
        medication: str(v.medication),
        heightCm: numOrNull(v.heightCm),
        weightKg: numOrNull(v.weightKg),
        doctorName: str(v.doctorName),
        doctorPhone: str(v.doctorPhone),
        emergencyName: str(v.emergencyName),
        emergencyPhone: str(v.emergencyPhone),
        notes: str(v.notes),
      },
    }),
  },
  documents: {
    id: 'documents',
    title: 'Documents Collected',
    description: 'Tick everything the school has received.',
    fields: [{ key: 'documents', label: 'Documents', type: 'checkboxes', options: DOCUMENTS, span: 3 }],
    init: (st) => ({ documents: st.documents ?? [] }),
    body: (v) => ({ documents: v.documents }),
  },
}

/** Classes with sections, for the class and section pickers. */
export function useClassesWithSections() {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'classes-full'], queryFn: fetchClasses, enabled, staleTime: 60_000 })
}

/** Dialog that edits one profile block and saves it with PATCH /students/:id. */
export function EditBlockDialog({ block, student, onClose }: { block: EditBlock; student: ApiStudent; onClose: () => void }) {
  const classes = useClassesWithSections()
  if (!classes.data) return null
  return <EditForm key={block.id} block={block} student={student} classes={classes.data} onClose={onClose} />
}

function EditForm({ block, student, classes, onClose }: { block: EditBlock; student: ApiStudent; classes: ApiClass[]; onClose: () => void }) {
  const update = useUpdateStudent(student.id)
  const [v, setV] = useState<V>(() => block.init(student, classes))
  const [invalid, setInvalid] = useState<string[]>([])
  const fields = (typeof block.fields === 'function' ? block.fields(classes, v) : block.fields).filter((f) => !f.when || f.when(v))
  const set = (k: string, value: V[string]) => {
    setV((old) => ({ ...old, [k]: value, ...(k === 'classLabel' ? { section: '' } : {}) }))
    setInvalid((i) => i.filter((x) => x !== k))
  }

  async function save() {
    const missing = fields.filter((f) => f.required && (v[f.key] === '' || v[f.key] === undefined)).map((f) => f.key)
    if (missing.length) {
      setInvalid(missing)
      toast.error(`Fill the ${missing.length} required field${missing.length > 1 ? 's' : ''} marked *`)
      return
    }
    try {
      await update.mutateAsync(block.body(v, classes))
      toast.success(`${block.title} saved.${student.verified ? ' The profile needs verifying again.' : ''}`)
      onClose()
    } catch (err) {
      if (err instanceof ApiError) {
        const keys = err.details.map((d) => (d.path ?? '').split('.').at(-1) ?? '').map((k) => (k === 'classId' ? 'classLabel' : k === 'line' && block.id === 'address' ? 'line' : k))
        setInvalid(keys.filter(Boolean))
      }
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit {block.title}</DialogTitle>
          <DialogDescription>
            {student.name} · {student.admissionNo}
            {block.description ? ` · ${block.description}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((f) => (
            <FieldInput key={f.key} field={f} value={v[f.key]} onChange={(x) => set(f.key, x)} invalid={invalid.includes(f.key)} />
          ))}
        </div>
        {block.id === 'address' ? (
          <datalist id="edit-districts">
            {UP_DISTRICTS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={update.isPending}>
            {update.isPending ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const SPAN = { 1: '', 2: 'sm:col-span-2', 3: 'sm:col-span-2 lg:col-span-3' } as const

function FieldInput({ field: f, value, onChange, invalid }: { field: EditField; value: V[string] | undefined; onChange: (v: V[string]) => void; invalid: boolean }) {
  const id = `edit-${f.key.replace(/\s/g, '-')}`
  const label = (
    <Label htmlFor={id} className={cn(invalid && 'text-destructive')}>
      {f.label} {f.required ? <span className="text-destructive">*</span> : null}
    </Label>
  )
  const wrap = (input: React.ReactNode) => (
    <div className={cn('flex flex-col gap-1.5', SPAN[f.span ?? 1])}>
      {label}
      {input}
      {f.hint ? <p className="text-xs text-muted-foreground">{f.hint}</p> : null}
    </div>
  )
  switch (f.type) {
    case 'select':
      return wrap(<NativeSelect id={id} aria-invalid={invalid || undefined} options={f.options ?? []} placeholder="—" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />)
    case 'textarea':
      return wrap(<Textarea id={id} rows={3} maxLength={1000} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />)
    case 'checkbox':
      return (
        <label className={cn('flex items-center gap-2 text-sm', SPAN[f.span ?? 1])}>
          <Checkbox checked={!!value} onCheckedChange={(c) => onChange(!!c)} /> {f.label}
        </label>
      )
    case 'checkboxes': {
      const list = Array.isArray(value) ? value : []
      const extra = list.filter((x) => !(f.options ?? []).includes(x))
      return (
        <div className={cn('grid gap-2 sm:grid-cols-2', SPAN[f.span ?? 1])}>
          {[...(f.options ?? []), ...extra].map((o) => (
            <label key={o} className="flex items-center gap-2 text-sm">
              <Checkbox checked={list.includes(o)} onCheckedChange={(c) => onChange(c ? [...list, o] : list.filter((x) => x !== o))} /> {o}
            </label>
          ))}
        </div>
      )
    }
    default:
      return wrap(
        <Input
          id={id}
          type={f.type ?? 'text'}
          list={f.key.toLowerCase().includes('district') ? 'edit-districts' : undefined}
          aria-invalid={invalid || undefined}
          placeholder={f.placeholder}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
        />,
      )
  }
}
