import { api, type Page } from '@/lib/api/client'
import { localToday } from '@/lib/api/dates'
import type { JoiningRow } from '@/lib/api/hr'
import type { FormValue, FormValues } from '@/components/screens/form-body'
import { classLabel, fetchClasses } from '@/lib/screens/sources'
import { SOCIAL_CATEGORIES } from '@/lib/mock/data'
import { SiblingQuickFill } from '@/components/students/sibling-quick-fill'

/**
 * Turns the spec's full-page forms into API calls. Field names stay as the reference screens
 * name them; each submitter maps them to the API body (and the API's field paths back to the
 * form's field names, so a server validation error highlights the right input).
 */
export interface FormSetup {
  /** Option lists that come from the API (classes, departments), keyed by field name. */
  options?: Record<string, string[]>
  /** Defaults that depend on the school's settings; they fill fields the user has not touched. */
  defaults?: FormValues
  /** Hints that replace the form's own, keyed by field name. */
  hints?: Record<string, string>
  /** Replaces the form's description. */
  description?: string
}

/** The page's query string, e.g. { enquiry: '<id>' }. */
export type FormContext = Record<string, string>

export interface FormSubmitter {
  /** What the form needs from the API before the user fills it. */
  setup?: (context: FormContext) => Promise<FormSetup>
  /** Default values that depend on the day (dates). */
  defaults?: () => FormValues
  submit: (values: FormValues, context: FormContext) => Promise<{ message: string; href: string }>
  /** API field path → form field name. */
  fieldOf?: Record<string, string>
  /** Custom controls for some fields; they can fill several fields at once. */
  widgets?: Record<string, (props: { setMany: (patch: FormValues) => void }) => React.ReactNode>
}

const str = (v: FormValue | undefined) => (typeof v === 'string' ? v.trim() : '')
const opt = (v: FormValue | undefined) => str(v) || undefined
const num = (v: FormValue | undefined) => (str(v) ? Number(str(v)) : undefined)
const join = (...parts: Array<string | undefined>) => parts.filter(Boolean).join(' ') || undefined

async function classIdFor(label: string) {
  const classes = await fetchClasses()
  const c = classes.find((x) => classLabel(x) === label)
  if (!c) throw new Error(`Class ${label} is not set up for this school`)
  return c.id
}

const sectionOptions = async () => {
  const classes = await fetchClasses()
  return {
    classStream: classes.map(classLabel),
    section: [...new Set(classes.flatMap((c) => c.sections))].sort(),
  }
}

type FeeStartPolicy = 'session' | 'admission' | 'ask'
const FEE_START_LABEL = { session: 'Session start', admission: 'Admission month' } as const
const FEE_START_HINT: Record<FeeStartPolicy, string> = {
  ask: 'Your school asks this for every student who joins after the session has begun',
  session: 'School default: every month of the session. Change it for this student if needed',
  admission: 'School default: from the admission month. Change it for this student if needed',
}

// ---- student ----------------------------------------------------------------------------------

/** Splits "Ramesh Kumar Gupta" into first / middle / last for the parent name fields. */
function nameParts(full: string | null | undefined): [string, string, string] {
  const p = (full ?? '').trim().split(/\s+/).filter(Boolean)
  if (p.length <= 1) return [p[0] ?? '', '', '']
  return [p[0]!, p.slice(1, -1).join(' '), p.at(-1)!]
}

interface EnquiryForForm {
  enquiryNo: string
  name: string
  status: string
  firstName: string
  middleName: string | null
  lastName: string | null
  gender: string | null
  community: string | null
  category: string | null
  mobile: string | null
  email: string | null
  fatherName: string | null
  motherName: string | null
  classLabel: string
  previousSchool: string | null
  previousClass: string | null
  details: Record<string, unknown>
}

/** Student form values taken from an enquiry being converted. */
function enquiryDefaults(e: EnquiryForForm): FormValues {
  const [ff, fm, fl] = nameParts(e.fatherName)
  const [mf, mm, ml] = nameParts(e.motherName)
  const d = e.details as Record<string, string | undefined>
  const pick = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as FormValues
  return pick({
    firstName: e.firstName, middleName: e.middleName ?? undefined, lastName: e.lastName ?? undefined, gender: e.gender ?? undefined,
    community: e.community ?? undefined,
    // The student form has no EWS; leave the category for staff to pick then.
    category: e.category && (SOCIAL_CATEGORIES as readonly string[]).includes(e.category) ? e.category : undefined, mobile: e.mobile ?? undefined, email: e.email ?? undefined,
    classStream: e.classLabel || undefined,
    fatherFirst: ff, fatherMiddle: fm, fatherLast: fl, fatherMobile: d.fatherMobile, fatherOccupation: d.fatherOccupation,
    motherFirst: mf, motherMiddle: mm, motherLast: ml, motherMobile: d.motherMobile, motherOccupation: d.motherOccupation,
    currentAddress: d.address, currentDistrict: d.district, currentState: d.state,
    prevInstitute: e.previousSchool ?? undefined, prevClass: e.previousClass ?? undefined,
    studentType: 'New Student',
  })
}

const student: FormSubmitter = {
  setup: async (ctx) => {
    const [options, profile, enquiry] = await Promise.all([
      sectionOptions(),
      api.get<{ feeStartPolicy: FeeStartPolicy }>('/school/profile'),
      ctx.enquiry ? api.get<EnquiryForForm>(`/enquiries/${ctx.enquiry}`) : null,
    ])
    const policy = profile.feeStartPolicy
    return {
      options,
      defaults: {
        ...(enquiry ? enquiryDefaults(enquiry) : {}),
        ...(/^\d{12}$/.test(ctx.aadhaar ?? '') ? { aadhar: ctx.aadhaar! } : {}),
        ...(policy === 'ask' ? {} : { feeStart: FEE_START_LABEL[policy] }),
      } as FormValues,
      hints: { feeStart: FEE_START_HINT[policy] },
      ...(enquiry
        ? { description: `Converting enquiry ${enquiry.enquiryNo} (${enquiry.name}). Details from the enquiry are filled in; check them, add the rest, and save. The enquiry is marked Converted.` }
        : {}),
    }
  },
  defaults: () => ({ admissionDate: localToday() }),
  fieldOf: { aadhaar: 'aadhar', classId: 'classStream', 'address.pin': 'currentPin', 'address.line': 'currentAddress', regNo: 'registrationNo', penNo: 'pen', 'address.permanentPin': 'permanentPin', 'parents.fatherAadhaar': 'fatherAadhar', 'parents.motherAadhaar': 'motherAadhar', 'parents.guardianAadhaar': 'guardianAadhar' },
  widgets: { sibling: SiblingQuickFill },
  submit: async (v, ctx) => {
    const body = {
      studentType: opt(v.studentType),
      relaxation: opt(v.relaxation),
      firstName: str(v.firstName),
      middleName: opt(v.middleName),
      lastName: opt(v.lastName),
      aadhaar: opt(v.aadhar),
      gender: opt(v.gender),
      dob: str(v.dob),
      email: opt(v.email),
      mobile: str(v.mobile),
      community: opt(v.community),
      category: opt(v.category),
      caste: opt(v.caste),
      bloodGroup: opt(v.bloodGroup),
      fatherName: join(str(v.fatherFirst), str(v.fatherMiddle), str(v.fatherLast)),
      motherName: join(str(v.motherFirst), str(v.motherMiddle), str(v.motherLast)),
      parents: {
        ...Object.fromEntries(
          (['father', 'mother', 'guardian'] as const).flatMap((who) => [
            [`${who}Mobile`, opt(v[`${who}Mobile`])],
            [`${who}Email`, opt(v[`${who}Email`])],
            [`${who}Occupation`, opt(v[`${who}Occupation`])],
            [`${who}Aadhaar`, opt(v[`${who}Aadhar`])?.replace(/[\s-]/g, '')],
            [`${who}Dob`, opt(v[`${who}Dob`])],
            [`${who}Income`, num(v[`${who}Income`])],
          ]),
        ),
        guardianName: join(str(v.guardianFirst), str(v.guardianMiddle), str(v.guardianLast)),
        guardianRelation: opt(v.guardianRelation),
        disability: opt(v.disability),
        identificationMark: opt(v.idMark),
      },
      address: {
        line: opt(v.currentAddress),
        district: opt(v.currentDistrict),
        state: opt(v.currentState),
        pin: opt(v.currentPin),
        sameAsCurrent: v.sameAddress === true,
        ...(v.sameAddress === true
          ? {}
          : { permanentLine: opt(v.permanentAddress), permanentDistrict: opt(v.permanentDistrict), permanentState: opt(v.permanentState), permanentPin: opt(v.permanentPin) }),
      },
      transport:
        v.usingTransport === 'Yes'
          ? { vehicle: opt(v.transportVehicle), route: opt(v.transportRoute), stop: opt(v.transportStop), fee: Number(str(v.transportFee) || 0) }
          : null,
      admissionDate: str(v.admissionDate),
      admissionType: opt(v.admissionType),
      classId: await classIdFor(str(v.classStream)),
      section: str(v.section),
      admissionNo: opt(v.admissionNo),
      regNo: opt(v.registrationNo),
      srNo: opt(v.srNo),
      penNo: opt(v.pen),
      apaarId: opt(v.apaarId),
      rollNo: num(v.rollNo),
      house: { name: opt(v.houseName), color: opt(v.houseColor), role: opt(v.houseRole) },
      previousSchool: Object.fromEntries(
        (
          [
            ['Institute', v.prevInstitute],
            ['Board', v.prevBoard],
            ['Last class', v.prevClass],
            ['Passing session', v.prevSession],
            ['TC number', v.prevTc],
            ['School address', v.prevAddress],
            ['District', v.prevDistrict],
            ['State', v.prevState],
            ['PIN', v.prevPin],
          ] as Array<[string, FormValue | undefined]>
        )
          .filter(([, x]) => str(x))
          .map(([k, x]) => [k, str(x)]),
      ),
      documents: Array.isArray(v.documents) ? v.documents : [],
      feeStart: v.feeStart === FEE_START_LABEL.admission ? 'admission' : v.feeStart === FEE_START_LABEL.session ? 'session' : undefined,
    }
    const created = await api.post<{ id: string; name: string; admissionNo: string; classLabel: string }>('/students', body)
    // Photos go up after the student exists; a failed photo does not undo the admission.
    const photos = (['student', 'father', 'mother', 'guardian'] as const).map((kind) => [kind, str(v[kind === 'student' ? 'photo' : `${kind}Photo`])] as const).filter(([, url]) => url.startsWith('data:image'))
    const failed: string[] = []
    for (const [kind, dataUrl] of photos) await api.put(`/students/${created.id}/photos/${kind}`, { dataUrl }).catch(() => failed.push(kind))
    let linked = failed.length ? `. Could not save the ${failed.join(', ')} photo; add it from the profile` : ''
    if (ctx.enquiry) {
      try {
        await api.post(`/enquiries/${ctx.enquiry}/convert`, { studentId: created.id })
        linked += '. Enquiry marked Converted'
      } catch {
        linked += '. The enquiry could not be marked Converted; do it from the enquiry'
      }
    }
    return { message: `${created.name} admitted to ${created.classLabel} · ${created.admissionNo}${linked}`, href: `/student-management/students/${created.id}` }
  },
}

// ---- staff ------------------------------------------------------------------------------------

const staff: FormSubmitter = {
  setup: async (ctx) => {
    const [departments, request] = await Promise.all([
      api.get<Page<{ id: string; name: string }>>('/departments', { pageSize: 100 }),
      ctx.joining ? api.get<JoiningRow>(`/hr/joining/${ctx.joining}`) : null,
    ])
    const options = { department: departments.items.map((d) => d.name) }
    if (!request) return { options }
    return {
      options,
      defaults: {
        firstName: request.firstName,
        lastName: request.lastName ?? '',
        gender: request.gender ?? '',
        email: request.email ?? '',
        mobile: request.mobile,
        primaryRole: request.primaryRole,
        designation: request.designation ?? '',
        department: request.department ?? '',
        ...(request.expectedJoining ? { joiningDate: request.expectedJoining } : {}),
      } as FormValues,
      description: `Approving joining request ${request.requestNo} (${request.name}). Their details are filled in; add the rest and save. The request is marked Approved and linked to the new staff record.${request.salaryOffered !== null ? ` Salary offered: ₹${request.salaryOffered} a month (set it in Payroll).` : ''}`,
    }
  },
  defaults: () => ({ joiningDate: localToday() }),
  fieldOf: { 'address.current.pin': 'currentPin', 'address.permanent.pin': 'permanentPin', maritalStatus: 'marital', departmentId: 'department' },
  submit: async (v, ctx) => {
    const departments = await api.get<Page<{ id: string; name: string }>>('/departments', { pageSize: 100 })
    const same = v.sameAddress === true
    const current = { line: opt(v.currentAddress), city: opt(v.currentDistrict), state: opt(v.currentState), pin: opt(v.currentPin) }
    const body = {
      firstName: str(v.firstName),
      middleName: opt(v.middleName),
      lastName: opt(v.lastName),
      gender: opt(v.gender),
      maritalStatus: opt(v.marital),
      dob: opt(v.dob),
      email: str(v.email),
      mobile: str(v.mobile),
      altMobile: opt(v.altMobile),
      pan: opt(v.pan),
      address: {
        current,
        sameAddress: same,
        permanent: same ? current : { line: opt(v.permanentAddress), city: opt(v.permanentDistrict), state: opt(v.permanentState), pin: opt(v.permanentPin) },
      },
      parents: { father: join(str(v.fatherFirst), str(v.fatherMiddle), str(v.fatherLast)), mother: join(str(v.motherFirst), str(v.motherMiddle), str(v.motherLast)) },
      primaryRole: opt(v.primaryRole),
      designation: opt(v.designation),
      departmentId: departments.items.find((d) => d.name === str(v.department))?.id ?? null,
      joiningDate: str(v.joiningDate),
      employmentType: opt(v.employmentType),
      bank: { accountNo: opt(v.accountNo), bankName: opt(v.bankName), branch: opt(v.branch), ifsc: opt(v.ifsc), holder: opt(v.holder) },
      leaveBalance: { pl: num(v.pl) ?? 0, sl: num(v.sl) ?? 0, cl: num(v.cl) ?? 0 },
    }
    const created = await api.post<{ id: string; name: string; empCode: string }>('/staff', body)
    if (ctx.joining) {
      try {
        await api.post(`/hr/joining/${ctx.joining}/approve`, { staffId: created.id })
      } catch {
        return { message: `${created.name} added as ${created.empCode}, but the joining request could not be closed; reject or re-check it in Joining Approval`, href: `/hr/staff/${created.id}` }
      }
      return { message: `${created.name} joined as ${created.empCode}; request approved`, href: `/hr/staff/${created.id}` }
    }
    return { message: `${created.name} added as ${created.empCode}`, href: `/hr/staff/${created.id}` }
  },
}

// ---- enquiry ----------------------------------------------------------------------------------

const enquiry: FormSubmitter = {
  setup: async () => {
    const [classes, schools] = await Promise.all([fetchClasses(), api.get<{ items: Array<{ name: string }> }>('/previous-schools')])
    const labels = classes.map(classLabel)
    return {
      options: { classStream: labels, prevClass: labels, prevSchool: schools.items.map((s) => s.name) },
      hints: { prevSchool: 'Schools from Admission Process › Previous School', enquirySerial: 'Given automatically when you save' },
      description: 'Enquiry numbers (ENQ-0001…) are given automatically. A counselor who handles the class is assigned on save.',
    }
  },
  defaults: () => ({ enquiryDate: localToday(), enquirySerial: '' }),
  fieldOf: { classId: 'classStream', previousSchoolId: 'prevSchool', previousClassId: 'prevClass' },
  submit: async (v) => {
    const schoolName = str(v.prevSchool)
    const previousSchoolId = schoolName
      ? (await api.get<{ items: Array<{ id: string; name: string }> }>('/previous-schools')).items.find((s) => s.name === schoolName)?.id ?? null
      : null
    const body = {
      previousSchoolId,
      previousClassId: str(v.prevClass) ? await classIdFor(str(v.prevClass)) : null,
      enquiryDate: str(v.enquiryDate),
      classId: str(v.classStream) ? await classIdFor(str(v.classStream)) : null,
      formNumber: opt(v.formNumber),
      source: opt(v.source),
      nextFollowUp: opt(v.nextFollowUp) ?? null,
      firstName: str(v.firstName),
      middleName: opt(v.middleName),
      lastName: opt(v.lastName),
      gender: opt(v.gender) ?? null,
      community: opt(v.community),
      category: opt(v.category),
      mobile: opt(v.mobile),
      email: opt(v.email),
      details: {
        whatsapp: opt(v.whatsapp),
        livingType: opt(v.livingType),
        fatherMobile: opt(v.fatherMobile),
        fatherOccupation: opt(v.fatherOccupation),
        motherMobile: opt(v.motherMobile),
        motherOccupation: opt(v.motherOccupation),
        address: opt(v.address),
        district: opt(v.district),
        state: opt(v.state),
      },
      probability: num(v.probability) ?? null,
    }
    const created = await api.post<{ id: string; enquiryNo: string; name: string }>('/enquiries', body)
    return { message: `Enquiry ${created.enquiryNo} saved for ${created.name}`, href: '/admission-enquiry/enquiry' }
  },
}

export const SUBMITTERS = { student, staff, enquiry } as const
export type SubmitterKey = keyof typeof SUBMITTERS
