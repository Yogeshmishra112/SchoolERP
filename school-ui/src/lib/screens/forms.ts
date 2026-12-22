/**
 * Full-page forms from the field catalog (feature-notes §5, §6, §15, §23).
 * Option lists and required marks come from the reference screens.
 */
import {
  BLOOD_GROUPS,
  CLASS_SECTION_OPTIONS,
  CLASS_STREAM_OPTIONS,
  COMMUNITIES,
  DEPARTMENTS,
  DESIGNATIONS,
  ENQUIRY_CATEGORIES,
  GENDERS,
  HOUSE_COLORS,
  HOUSE_ROLES,
  INDIAN_STATES,
  MARITAL_STATUSES,
  PRIMARY_ROLES,
  RELAXATION_CATEGORIES,
  SOCIAL_CATEGORIES,
  UP_DISTRICTS,
} from '@/lib/mock/data'
import type { FieldSpec, FormSpec } from './types'

const nameFields = (prefix: string, label: string, firstRequired: boolean): FieldSpec[] => [
  { name: `${prefix}First`, label: `${label} First Name`, type: 'text', required: firstRequired },
  { name: `${prefix}Middle`, label: `${label} Middle Name`, type: 'text' },
  { name: `${prefix}Last`, label: `${label} Last Name`, type: 'text' },
]

const photo = (name: string, label: string): FieldSpec => ({
  name,
  label,
  type: 'file',
  placeholder: 'PNG or JPG, up to 0.5 MB',
})

const parentBlock = (prefix: string, label: string, firstRequired: boolean, extra: FieldSpec[] = []): FieldSpec[] => [
  photo(`${prefix}Photo`, `${label} Photo`),
  ...nameFields(prefix, label, firstRequired),
  { name: `${prefix}Email`, label: `${label} Email`, type: 'email' },
  { name: `${prefix}Mobile`, label: `${label} Mobile`, type: 'tel' },
  { name: `${prefix}Occupation`, label: `${label} Occupation`, type: 'text' },
  { name: `${prefix}Aadhar`, label: `${label} Aadhar`, type: 'text' },
  { name: `${prefix}Dob`, label: `${label} Date of Birth`, type: 'date' },
  { name: `${prefix}Income`, label: `${label} Annual Income`, type: 'number' },
  ...extra,
]

const address = (prefix: string, label: string, required: boolean, withPin = true): FieldSpec[] => [
  { name: `${prefix}Address`, label: `${label} Address`, type: 'text', required, span: 2 },
  { name: `${prefix}State`, label: `${label} State`, type: 'select', options: INDIAN_STATES, required },
  { name: `${prefix}District`, label: `${label} District`, type: 'select', options: UP_DISTRICTS, required, hint: 'Pick the state first' },
  ...(withPin ? [{ name: `${prefix}Pin`, label: `${label} PIN Code`, type: 'text' } as FieldSpec] : []),
]

export const ENQUIRY_FORM: FormSpec = {
  title: 'Admission Enquiry',
  description: 'Last enquiry serial: ENQ-0047 · Last form serial: F-0031 · Form serial prefix: F-',
  submitLabel: 'Save & Add',
  sections: [
    {
      title: 'Enquiry Form Information',
      fields: [
        { name: 'enquiryDate', label: 'Enquiry Date', type: 'date', required: true, defaultValue: '2026-12-15' },
        { name: 'classStream', label: 'Class Stream', type: 'select', options: CLASS_STREAM_OPTIONS, required: true },
        { name: 'formNumber', label: 'Form Number', type: 'text' },
        { name: 'enquirySerial', label: 'Enquiry Serial Number', type: 'text', defaultValue: 'ENQ-0048' },
        { name: 'source', label: 'Source', type: 'select', options: ['Walk-in', 'Newspaper', 'Hoarding', 'Reference', 'Social media', 'Website'], hint: 'Pick, or add a new source' },
        { name: 'nextFollowUp', label: 'Next Follow Up Date', type: 'date' },
      ],
    },
    {
      title: 'Student Information',
      fields: [
        photo('photo', 'Student Photo'),
        { name: 'firstName', label: 'First Name', type: 'text', required: true },
        { name: 'middleName', label: 'Middle Name', type: 'text' },
        { name: 'lastName', label: 'Last Name', type: 'text' },
        { name: 'gender', label: 'Gender', type: 'radio', options: GENDERS },
        { name: 'community', label: 'Community', type: 'select', options: COMMUNITIES },
        { name: 'category', label: 'Category', type: 'select', options: ENQUIRY_CATEGORIES },
        { name: 'mobile', label: 'Primary Mobile', type: 'tel' },
        { name: 'whatsapp', label: 'WhatsApp', type: 'tel' },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'livingType', label: 'Living Type', type: 'radio', options: ['Hosteler', 'Day Scholar'] },
        { name: 'aadhar', label: 'Aadhar Number', type: 'text' },
      ],
    },
    {
      title: 'Siblings',
      fields: [{ name: 'hasSibling', label: 'Has sibling(s) in this school?', type: 'switch' }],
    },
    {
      title: 'Parents',
      fields: [
        ...nameFields('mother', 'Mother', false),
        { name: 'motherMobile', label: 'Mother Mobile', type: 'tel' },
        { name: 'motherOccupation', label: 'Mother Occupation', type: 'text' },
        { name: 'motherIncome', label: 'Mother Annual Income', type: 'number' },
        ...nameFields('father', 'Father', false),
        { name: 'fatherMobile', label: 'Father Mobile', type: 'tel' },
        { name: 'fatherOccupation', label: 'Father Occupation', type: 'text' },
        { name: 'fatherIncome', label: 'Father Annual Income', type: 'number' },
        ...nameFields('guardian', 'Guardian', false),
        { name: 'guardianRelation', label: 'Guardian Relation', type: 'text' },
        { name: 'guardianMobile', label: 'Guardian Mobile', type: 'tel' },
        { name: 'guardianOccupation', label: 'Guardian Occupation', type: 'text' },
        { name: 'guardianIncome', label: 'Guardian Annual Income', type: 'number' },
      ],
    },
    {
      title: 'Address',
      fields: [
        { name: 'address', label: 'Current Address', type: 'text', span: 2 },
        { name: 'state', label: 'State', type: 'select', options: INDIAN_STATES },
        { name: 'district', label: 'District', type: 'select', options: UP_DISTRICTS, hint: 'Pick the state first' },
        { name: 'pin', label: 'PIN', type: 'text' },
        { name: 'tehsil', label: 'Tehsil', type: 'text' },
        { name: 'block', label: 'Block', type: 'text' },
      ],
    },
    {
      title: 'Previous school',
      fields: [
        { name: 'prevSchool', label: 'Previous School', type: 'select', options: ['Little Flowers Academy', 'Bal Vidya Mandir', 'Govt. Primary School, Rampur'], hint: 'Pick, or add new' },
        { name: 'prevClass', label: 'Class Stream', type: 'select', options: CLASS_STREAM_OPTIONS },
        { name: 'probability', label: 'Probability (%)', type: 'number' },
      ],
    },
  ],
}

export const STUDENT_FORM: FormSpec = {
  title: 'Create Student',
  description: 'Fresh admission · session 2026-2027 · Last admission count: 128',
  submitLabel: 'Preview & Register',
  secondaryLabel: 'Add',
  sections: [
    {
      title: 'Sibling Search — Quick Fill',
      description:
        'Quick fill copies parent, guardian, address, community, category, caste, and transport fields. Student-specific fields like name, DOB, Aadhar, class, and admission info remain unchanged.',
      fields: [{ name: 'sibling', label: 'Search sibling by name, SR no or mobile', type: 'search', span: 2 }],
    },
    {
      title: 'Personal Info',
      fields: [
        photo('photo', 'Student Photo'),
        { name: 'studentType', label: 'Student Admission Type', type: 'radio', options: ['New Student', 'Old Student'], required: true },
        { name: 'relaxation', label: 'Fee Relaxation Category', type: 'select', options: RELAXATION_CATEGORIES, required: true },
        { name: 'firstName', label: 'First Name', type: 'text', required: true },
        { name: 'middleName', label: 'Middle Name', type: 'text' },
        { name: 'lastName', label: 'Last Name', type: 'text' },
        { name: 'aadhar', label: 'Aadhar Number', type: 'text' },
        { name: 'gender', label: 'Gender', type: 'radio', options: GENDERS, required: true },
        { name: 'dob', label: 'Date of Birth', type: 'date', required: true },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'mobile', label: 'Mobile Number', type: 'tel', required: true },
        { name: 'community', label: 'Community', type: 'select', options: COMMUNITIES, required: true },
        { name: 'category', label: 'Category', type: 'select', options: SOCIAL_CATEGORIES },
        { name: 'caste', label: 'Caste', type: 'text' },
        { name: 'bloodGroup', label: 'Blood Group', type: 'select', options: BLOOD_GROUPS },
        { name: 'disability', label: 'Disability (if any)', type: 'text' },
        { name: 'idMark', label: 'Identification Mark', type: 'text' },
      ],
    },
    { title: 'Father', fields: parentBlock('father', 'Father', true) },
    { title: 'Mother', fields: parentBlock('mother', 'Mother', true) },
    {
      title: 'Guardian',
      fields: parentBlock('guardian', 'Guardian', false, [{ name: 'guardianRelation', label: 'Guardian Relation', type: 'text' }]),
    },
    {
      title: 'Address Info',
      fields: [
        ...address('current', 'Current', true),
        { name: 'sameAddress', label: 'Permanent address is the same as current', type: 'checkbox', span: 3 },
        ...address('permanent', 'Permanent', true),
      ],
    },
    {
      title: 'Admission Info',
      fields: [
        { name: 'admissionDate', label: 'Admission Date', type: 'date', required: true, defaultValue: '2026-12-15' },
        { name: 'admissionType', label: 'Admission Type', type: 'radio', options: ['Regular', 'Private'], required: true },
        {
          name: 'feeStart',
          label: 'Charge fees from',
          type: 'radio',
          options: ['Session start', 'Admission month'],
          hint: 'Only matters when the student joins after the session has begun',
        },
        { name: 'classStream', label: 'Class - Stream', type: 'select', options: CLASS_STREAM_OPTIONS, required: true },
        { name: 'section', label: 'Section', type: 'select', options: ['A', 'B'], required: true },
        { name: 'admissionNo', label: 'Admission Number', type: 'text', hint: 'Type the existing number, or leave empty for the next one in your format (Settings › Numbering)' },
        { name: 'registrationNo', label: 'Registration Number', type: 'text', hint: 'Kept as typed; empty is filled automatically only if Settings › Numbering says so' },
        { name: 'srNo', label: 'SR Number', type: 'text' },
        { name: 'pen', label: 'PEN Number (Center)', type: 'text' },
        { name: 'apaarId', label: 'APAAR ID', type: 'text', hint: '12 digits' },
        { name: 'rollNo', label: 'Roll Number', type: 'text', hint: 'Existing roll number, or leave empty for the next free one in the section' },
        {
          name: 'feeStructure',
          label: 'Fee Structure',
          type: 'select',
          options: ['Tuition Fee — General', 'Tuition Fee — Staff Ward', 'Computer Fee'],
          span: 3,
          hint: 'Approved structures for the chosen class & section — applied automatically on registration.',
        },
      ],
    },
    {
      title: 'House Info',
      fields: [
        { name: 'houseName', label: 'House Name', type: 'text' },
        { name: 'houseColor', label: 'House Color', type: 'select', options: HOUSE_COLORS },
        { name: 'houseRole', label: 'Membership Role', type: 'select', options: HOUSE_ROLES },
      ],
    },
    {
      title: 'Transport Info',
      description: 'Charged every month from the admission month. To start later, change it on the profile.',
      fields: [
        { name: 'usingTransport', label: 'Using Transport?', type: 'radio', options: ['Yes', 'No'], defaultValue: 'No' },
        { name: 'transportFee', label: 'Monthly Transport Fee (₹)', type: 'number', hint: 'Only if using transport' },
        { name: 'transportVehicle', label: 'Vehicle', type: 'text' },
        { name: 'transportRoute', label: 'Route', type: 'text' },
        { name: 'transportStop', label: 'Stop', type: 'text' },
      ],
    },
    {
      title: 'Previous School Info',
      fields: [
        { name: 'prevInstitute', label: 'Institute Name', type: 'text' },
        { name: 'prevBoard', label: 'Board', type: 'text' },
        { name: 'prevClass', label: 'Last Cleared Class', type: 'text' },
        { name: 'prevSession', label: 'Passing Session', type: 'text' },
        { name: 'prevTc', label: 'TC Number', type: 'text' },
        { name: 'prevAddress', label: 'School Address', type: 'text' },
        { name: 'prevDistrict', label: 'District', type: 'text' },
        { name: 'prevState', label: 'State', type: 'select', options: INDIAN_STATES },
        { name: 'prevPin', label: 'PIN Code', type: 'text' },
      ],
    },
    {
      title: 'Documents Collected',
      description: 'Tick everything received at admission time.',
      fields: [
        {
          name: 'documents',
          label: 'Documents',
          type: 'checkboxes',
          span: 3,
          options: [
            'Aadhar Card',
            'Transfer Certificate',
            'Character Certificate',
            'Last Year Marksheet',
            'Income Certificate',
            'Caste Certificate',
            'Residential Certificate',
            'Birth Certificate',
          ],
        },
      ],
    },
  ],
}

export const STAFF_FORM: FormSpec = {
  title: 'Add New Staff',
  description: 'New joining · session 2026-2027',
  submitLabel: 'Add Staff',
  sections: [
    {
      title: 'Personal Info',
      fields: [
        photo('photo', 'Profile Photo'),
        { name: 'firstName', label: 'First Name', type: 'text', required: true },
        { name: 'middleName', label: 'Middle Name', type: 'text' },
        { name: 'lastName', label: 'Last Name', type: 'text' },
        { name: 'gender', label: 'Gender', type: 'radio', options: GENDERS, required: true },
        { name: 'marital', label: 'Marital Status', type: 'select', options: MARITAL_STATUSES },
        { name: 'dob', label: 'Date of Birth', type: 'date' },
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'mobile', label: 'Mobile Number', type: 'tel', required: true },
        { name: 'altMobile', label: 'Alternate Number', type: 'tel' },
        { name: 'pan', label: 'PAN Number', type: 'text' },
      ],
    },
    {
      title: 'Parent Info',
      fields: [...nameFields('father', 'Father', true), ...nameFields('mother', 'Mother', true)],
    },
    {
      title: 'Current Address',
      fields: [
        ...address('current', '', true, false).map((f) => ({ ...f, label: f.label.trim() })),
        { name: 'currentPin', label: 'Pin Code', type: 'text', required: true },
        { name: 'sameAddress', label: 'Permanent address is the same as the current address', type: 'checkbox', span: 3 },
        ...address('permanent', 'Permanent', true, false),
        { name: 'permanentPin', label: 'Permanent Pin Code', type: 'text', required: true },
      ],
    },
    {
      title: 'Employment Info',
      fields: [
        { name: 'primaryRole', label: 'Primary Role', type: 'select', options: PRIMARY_ROLES, required: true },
        { name: 'designation', label: 'Designation', type: 'select', options: DESIGNATIONS, required: true },
        { name: 'joiningDate', label: 'Joining Date', type: 'date', required: true },
        { name: 'employmentType', label: 'Employment Type', type: 'radio', options: ['Full Time', 'Part Time'], required: true },
        { name: 'department', label: 'Department', type: 'select', options: DEPARTMENTS, required: true },
      ],
    },
    {
      title: 'Bank Info',
      description: 'Optional — needed only for payroll.',
      fields: [
        { name: 'accountNo', label: 'Account Number', type: 'text' },
        { name: 'bankName', label: 'Bank Name', type: 'text' },
        { name: 'branch', label: 'Branch Name', type: 'text' },
        { name: 'ifsc', label: 'IFSC Code', type: 'text' },
        { name: 'holder', label: 'Account Holder Name', type: 'text' },
      ],
    },
    {
      title: 'Leave Info',
      description: 'Opening leave balance for this session.',
      fields: [
        { name: 'pl', label: 'Privilege Leave', type: 'number' },
        { name: 'sl', label: 'Sick Leave', type: 'number' },
        { name: 'cl', label: 'Casual Leave', type: 'number' },
      ],
    },
  ],
}

export const CLASS_SECTION = CLASS_SECTION_OPTIONS
