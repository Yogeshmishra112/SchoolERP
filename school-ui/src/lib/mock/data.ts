/**
 * Demo data for the UI. Every person here is generated from name parts and is
 * fictional — nothing is copied from the reference school (see CONTEXT.md).
 * Phone numbers use the 90000 prefix so they read as obviously fake.
 */
import { addDays, createRng, pad } from './random'

export const TODAY = '2026-12-15'

// ---------------------------------------------------------------- schools

export interface DemoSchool {
  id: string
  name: string
  address: string
  role: string
  sessions: string[]
  activeSession: string
  studentLimit: number
  subscription: 'active' | 'expired'
  /** From the super admin's platform record (lib/platform/store.ts). */
  status?: 'active' | 'suspended' | 'inactive'
  subscriptionEnd?: string
  planName?: string
}

export const SCHOOLS: DemoSchool[] = [
  {
    id: 'sch-greenfield',
    name: 'Greenfield Public School',
    address: 'Civil Lines, Lucknow, Uttar Pradesh 226001',
    role: 'Admin',
    sessions: ['2026-2027', '2025-2026', '2024-2025'],
    activeSession: '2026-2027',
    studentLimit: 600,
    subscription: 'expired',
  },
  {
    id: 'sch-sunrise',
    name: 'Sunrise Convent School',
    address: 'Station Road, Varanasi, Uttar Pradesh 221002',
    role: 'Principal',
    sessions: ['2026-2027', '2025-2026'],
    activeSession: '2026-2027',
    studentLimit: 400,
    subscription: 'active',
  },
]

export interface DemoSession {
  id: string
  name: string
  start: string
  end: string
  summerFrom: string
  summerTo: string
  winterFrom: string
  winterTo: string
  activeTiming: 'Summer' | 'Winter'
  studentLimit: number
  active: boolean
}

export const SESSIONS: DemoSession[] = [
  {
    id: 'ses-2627',
    name: '2026-2027',
    start: '2026-04-01',
    end: '2027-03-31',
    summerFrom: '07:30',
    summerTo: '13:30',
    winterFrom: '09:00',
    winterTo: '15:00',
    activeTiming: 'Winter',
    studentLimit: 600,
    active: true,
  },
  {
    id: 'ses-2526',
    name: '2025-2026',
    start: '2025-04-01',
    end: '2026-03-31',
    summerFrom: '07:30',
    summerTo: '13:30',
    winterFrom: '09:00',
    winterTo: '15:00',
    activeTiming: 'Summer',
    studentLimit: 550,
    active: false,
  },
  {
    id: 'ses-2425',
    name: '2024-2025',
    start: '2024-04-01',
    end: '2025-03-31',
    summerFrom: '07:45',
    summerTo: '13:45',
    winterFrom: '09:00',
    winterTo: '15:00',
    activeTiming: 'Summer',
    studentLimit: 500,
    active: false,
  },
]

// ---------------------------------------------------------------- option lists (from feature-notes §6/§15/§23)

export const GENDERS = ['Male', 'Female', 'Other'] as const
export const COMMUNITIES = ['Hindu', 'Islam', 'Christian', 'Sikh', 'Buddh', 'Jain', 'others'] as const
export const SOCIAL_CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'Other'] as const
export const ENQUIRY_CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS', 'Other'] as const
export const RELAXATION_CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'Staff Ward', 'EWS'] as const
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
export const HOUSE_COLORS = ['Green', 'Red', 'Blue', 'Yellow', 'Orange', 'Pink', 'Black', 'White'] as const
export const HOUSE_ROLES = ['Captain', 'Vice Captain', 'Member', 'Leader', 'Co-Leader'] as const
export const PRIMARY_ROLES = ['Principal', 'Other-Staff', 'Teacher', 'Receptionist', 'Accountant', 'HR'] as const
export const DESIGNATIONS = [
  'Other',
  'Accountant',
  'Admin',
  'Driver',
  'Junior Teacher',
  'Primary Teacher',
  'Principal',
  'Secondary Teacher',
] as const
export const DEPARTMENTS = ['Academic', 'Accounts', 'Administration', 'Service'] as const
export const MARITAL_STATUSES = ['Married', 'Unmarried', 'Single', 'Divorced', 'Widowed'] as const
export const PAYMENT_MODES = ['Cash', 'UPI', 'NEFT', 'Cheque', 'Card'] as const
export const VEHICLE_TYPES = ['Bus', 'Magic', 'Jeep', 'E-Rickshaw', 'Van', 'Tampo', 'Other'] as const
export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const
export const UP_DISTRICTS = ['Lucknow', 'Varanasi', 'Prayagraj', 'Kanpur Nagar', 'Sultanpur', 'Ayodhya', 'Barabanki', 'Raebareli']

// ---------------------------------------------------------------- classes

export interface DemoClass {
  id: string
  name: string
  stream: string
  sections: string[]
}

const STANDARD_CLASSES = ['Nursery', 'LKG', 'UKG', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']
export const STANDARD_CLASS_OPTIONS = [...STANDARD_CLASSES, 'Other']

export const CLASSES: DemoClass[] = STANDARD_CLASSES.map((name, i) => ({
  id: `cls-${i}`,
  name,
  stream: i >= 13 ? 'Science' : 'ALL',
  sections: i < 6 ? ['A', 'B'] : ['A'],
}))

export const CLASS_STREAM_OPTIONS = CLASSES.map((c) => `${c.name}-${c.stream}`)
export const CLASS_SECTION_OPTIONS = CLASSES.flatMap((c) => c.sections.map((s) => `${c.name}-${c.stream} ${s}`))

export const SUBJECTS_BY_LEVEL: Record<'pre' | 'primary' | 'middle' | 'senior', string[]> = {
  pre: ['English', 'Hindi', 'Mathematics', 'Drawing', 'Rhymes'],
  primary: ['English', 'Hindi', 'Mathematics', 'EVS', 'Computer', 'Drawing'],
  middle: ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Sanskrit', 'Computer'],
  senior: ['English', 'Hindi', 'Physics', 'Chemistry', 'Mathematics', 'Biology', 'Physical Education'],
}

export function subjectsFor(className: string): string[] {
  const i = STANDARD_CLASSES.indexOf(className)
  if (i <= 2) return SUBJECTS_BY_LEVEL.pre
  if (i <= 7) return SUBJECTS_BY_LEVEL.primary
  if (i <= 12) return SUBJECTS_BY_LEVEL.middle
  return SUBJECTS_BY_LEVEL.senior
}

// ---------------------------------------------------------------- names

const MALE = ['Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Reyansh', 'Kabir', 'Ishaan', 'Ayaan', 'Dhruv', 'Krish', 'Rudra', 'Yash', 'Atharv', 'Shaurya', 'Om', 'Harsh', 'Rohan', 'Kunal', 'Pranav', 'Dev']
const FEMALE = ['Aanya', 'Diya', 'Ira', 'Myra', 'Saanvi', 'Anika', 'Kavya', 'Riya', 'Navya', 'Pari', 'Siya', 'Tara', 'Avni', 'Isha', 'Meera', 'Nisha', 'Pooja', 'Sneha', 'Tanvi', 'Zoya']
const SURNAMES = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Yadav', 'Mishra', 'Tiwari', 'Pandey', 'Srivastava', 'Chauhan', 'Maurya', 'Khan', 'Saxena', 'Dubey', 'Patel', 'Rawat', 'Joshi', 'Kumar', 'Shukla', 'Tripathi']
const ADULT_MALE = ['Rakesh', 'Sanjay', 'Manoj', 'Ajay', 'Vinod', 'Ashok', 'Rajesh', 'Sunil', 'Deepak', 'Anil', 'Pankaj', 'Naveen']
const ADULT_FEMALE = ['Sunita', 'Kiran', 'Rekha', 'Anita', 'Seema', 'Pushpa', 'Neelam', 'Rashmi', 'Geeta', 'Kavita', 'Mamta', 'Shalini']
const OCCUPATIONS = ['Farmer', 'Business', 'Teacher', 'Service', 'Shopkeeper', 'Driver', 'Homemaker', 'Engineer', 'Doctor', 'Labour']
const VILLAGES = ['Rampur', 'Shivpuri', 'Kamalpur', 'Nayagaon', 'Chandpur', 'Madhopur', 'Sitapur Road', 'Gandhi Nagar', 'Indira Colony', 'Ashok Vihar']

export function fakeMobile(rng: ReturnType<typeof createRng>) {
  return `90000${pad(rng.int(0, 99999), 5)}`
}

// ---------------------------------------------------------------- students

export interface DemoStudent {
  id: string
  admissionNo: string
  regNo: string
  srNo: string
  penNo: string
  apaarId: string
  rollNo: number
  firstName: string
  lastName: string
  name: string
  gender: 'Male' | 'Female'
  dob: string
  category: string
  relaxation: string
  community: string
  bloodGroup: string
  fatherName: string
  motherName: string
  fatherOccupation: string
  mobile: string
  address: string
  district: string
  className: string
  stream: string
  section: string
  classLabel: string
  admissionDate: string
  firstAdmissionDate: string
  studentType: 'New Student' | 'Old Student'
  admissionType: 'Regular' | 'Private'
  transport: { vehicle: string; route: string; stop: string; fee: number } | null
  house: { name: string; color: string; role: string }
  verified: boolean
  status: 'Active' | 'Suspended' | 'InActive'
  annualFee: number
  paid: number
  dues: number
  attendance: number
  aadhaarMasked: string
}

const rngStudents = createRng(2627)

export const VEHICLES = [
  { id: 'veh-1', number: 'UP32 AB 1101', type: 'Bus', nick: 'Blue Bus', seats: 42, driver: 'Ramesh Yadav', conductor: 'Suresh Pal', monthlyFee: 1200 },
  { id: 'veh-2', number: 'UP32 AB 1102', type: 'Bus', nick: 'Yellow Bus', seats: 42, driver: 'Mohan Lal', conductor: 'Dinesh Kumar', monthlyFee: 1200 },
  { id: 'veh-3', number: 'UP32 CD 2201', type: 'Van', nick: 'City Van', seats: 14, driver: 'Prakash Singh', conductor: '—', monthlyFee: 900 },
  { id: 'veh-4', number: 'UP32 EF 3301', type: 'Magic', nick: 'Magic 1', seats: 10, driver: 'Kallu Ram', conductor: '—', monthlyFee: 800 },
  { id: 'veh-5', number: 'UP32 GH 4401', type: 'E-Rickshaw', nick: 'E-Rick North', seats: 6, driver: 'Raju Verma', conductor: '—', monthlyFee: 600 },
]

export const ROUTES = [
  { id: 'rt-1', number: 'R-01', code: 'NORTH', name: 'North Loop', range: '0–5 km', stops: ['Rampur Chauraha', 'Shivpuri', 'Kamalpur', 'Main Gate'], vehicle: 'UP32 AB 1101' },
  { id: 'rt-2', number: 'R-02', code: 'SOUTH', name: 'South Loop', range: '0–8 km', stops: ['Nayagaon', 'Chandpur', 'Madhopur', 'Main Gate'], vehicle: 'UP32 AB 1102' },
  { id: 'rt-3', number: 'R-03', code: 'CITY', name: 'City Line', range: '0–3 km', stops: ['Gandhi Nagar', 'Indira Colony', 'Main Gate'], vehicle: 'UP32 CD 2201' },
  { id: 'rt-4', number: 'R-04', code: 'EAST', name: 'East Villages', range: '5–12 km', stops: ['Ashok Vihar', 'Sitapur Road', 'Main Gate'], vehicle: 'UP32 EF 3301' },
]

function annualFeeFor(classIndex: number) {
  return 9000 + classIndex * 1500
}

export const STUDENTS: DemoStudent[] = (() => {
  const list: DemoStudent[] = []
  let seq = 1
  CLASSES.forEach((cls, classIndex) => {
    cls.sections.forEach((section) => {
      const count = rngStudents.int(9, 14)
      for (let roll = 1; roll <= count; roll++) {
        const r = rngStudents
        const gender = r.chance(0.5) ? 'Male' : 'Female'
        const firstName = gender === 'Male' ? r.pick(MALE) : r.pick(FEMALE)
        const lastName = r.pick(SURNAMES)
        const isNew = r.chance(0.2)
        const admissionDate = isNew ? r.date('2026-03-20', '2026-08-30') : r.date('2019-04-01', '2025-07-31')
        const onTransport = r.chance(0.35)
        const vehicle = r.pick(VEHICLES)
        const route = r.pick(ROUTES)
        const annual = annualFeeFor(classIndex)
        const paidShare = r.pick([0, 0.25, 0.5, 0.5, 0.75, 0.75, 1, 1, 1])
        const paid = Math.round((annual * paidShare) / 100) * 100
        const baseYear = 2026 - (classIndex + 3)
        const id = `stu-${pad(seq, 4)}`
        list.push({
          id,
          admissionNo: `ADM-${pad(seq, 4)}`,
          regNo: `REG/${admissionDate.slice(0, 4)}/${pad(seq, 4)}`,
          srNo: String(1000 + seq),
          penNo: `PEN${pad(r.int(10000000, 99999999), 8)}`,
          apaarId: '',
          rollNo: roll,
          firstName,
          lastName,
          name: `${firstName} ${lastName}`,
          gender,
          dob: r.date(`${baseYear}-04-01`, `${baseYear + 1}-03-31`),
          category: r.pick(['General', 'General', 'OBC', 'OBC', 'SC', 'ST', 'Other']),
          relaxation: r.pick(['General', 'General', 'General', 'OBC', 'SC', 'Staff Ward', 'EWS']),
          community: r.pick(['Hindu', 'Hindu', 'Hindu', 'Islam', 'Sikh', 'Christian', 'Jain']),
          bloodGroup: r.pick(BLOOD_GROUPS),
          fatherName: `${r.pick(ADULT_MALE)} ${lastName}`,
          motherName: `${r.pick(ADULT_FEMALE)} ${lastName}`,
          fatherOccupation: r.pick(OCCUPATIONS),
          mobile: fakeMobile(r),
          address: `${r.int(1, 220)}, ${r.pick(VILLAGES)}`,
          district: r.pick(UP_DISTRICTS),
          className: cls.name,
          stream: cls.stream,
          section,
          classLabel: `${cls.name}-${cls.stream} ${section}`,
          admissionDate,
          firstAdmissionDate: admissionDate,
          studentType: isNew ? 'New Student' : 'Old Student',
          admissionType: r.chance(0.95) ? 'Regular' : 'Private',
          transport: onTransport
            ? { vehicle: vehicle.number, route: route.name, stop: r.pick(route.stops.slice(0, -1)), fee: vehicle.monthlyFee }
            : null,
          house: { name: r.pick(['Tagore', 'Raman', 'Kalam', 'Bose']), color: r.pick(['Green', 'Red', 'Blue', 'Yellow']), role: r.chance(0.05) ? 'Captain' : 'Member' },
          verified: r.chance(0.7),
          status: r.chance(0.96) ? 'Active' : r.pick(['Suspended', 'InActive'] as const),
          annualFee: annual,
          paid,
          dues: annual - paid,
          attendance: r.int(72, 99),
          aadhaarMasked: `XXXX XXXX ${pad(r.int(0, 9999), 4)}`,
        })
        seq++
      }
    })
  })
  return list
})()

export function getStudent(id: string) {
  return STUDENTS.find((s) => s.id === id)
}

// ---------------------------------------------------------------- staff

export interface DemoStaff {
  id: string
  empCode: string
  name: string
  gender: 'Male' | 'Female'
  primaryRole: string
  designation: string
  department: string
  mobile: string
  email: string
  joiningDate: string
  employmentType: 'Full Time' | 'Part Time'
  paymentMode: string
  biometricId: string
  salary: number
  active: boolean
}

const rngStaff = createRng(4401)

export const STAFF: DemoStaff[] = (() => {
  const plan: Array<[string, string, string]> = [
    ['Principal', 'Principal', 'Administration'],
    ['HR', 'Admin', 'Administration'],
    ['Accountant', 'Accountant', 'Accounts'],
    ['Accountant', 'Accountant', 'Accounts'],
    ['Receptionist', 'Other', 'Administration'],
    ...Array.from({ length: 8 }, () => ['Teacher', 'Primary Teacher', 'Academic'] as [string, string, string]),
    ...Array.from({ length: 8 }, () => ['Teacher', 'Secondary Teacher', 'Academic'] as [string, string, string]),
    ...Array.from({ length: 4 }, () => ['Teacher', 'Junior Teacher', 'Academic'] as [string, string, string]),
    ['Other-Staff', 'Driver', 'Service'],
    ['Other-Staff', 'Driver', 'Service'],
    ['Other-Staff', 'Driver', 'Service'],
    ['Other-Staff', 'Other', 'Service'],
    ['Other-Staff', 'Other', 'Service'],
  ]
  return plan.map(([primaryRole, designation, department], i) => {
    const r = rngStaff
    const gender = primaryRole === 'Other-Staff' ? 'Male' : r.chance(0.55) ? 'Female' : 'Male'
    const first = gender === 'Male' ? r.pick(ADULT_MALE) : r.pick(ADULT_FEMALE)
    const last = r.pick(SURNAMES)
    return {
      id: `stf-${pad(i + 1, 3)}`,
      empCode: `EMP${pad(i + 1, 3)}`,
      name: `${first} ${last}`,
      gender,
      primaryRole,
      designation,
      department,
      mobile: fakeMobile(r),
      email: `${first.toLowerCase()}.${last.toLowerCase()}${i + 1}@demo.schoolerp.test`,
      joiningDate: r.date('2012-04-01', '2026-07-01'),
      employmentType: r.chance(0.85) ? 'Full Time' : 'Part Time',
      paymentMode: r.pick(['Bank Transfer', 'Bank Transfer', 'Cash', 'Cheque']),
      biometricId: String(100 + i),
      salary: primaryRole === 'Principal' ? 55000 : primaryRole === 'Teacher' ? r.pick([18000, 22000, 26000, 30000]) : r.pick([9000, 12000, 15000, 20000]),
      active: i !== 27,
    }
  })
})()

export const TEACHERS = STAFF.filter((s) => s.primaryRole === 'Teacher')

export function getStaff(id: string) {
  return STAFF.find((s) => s.id === id)
}

// ---------------------------------------------------------------- fee masters

export const FEE_TYPES = ['Tuition Fee', 'Admission Fee', 'Exam Fee', 'Computer Fee', 'Sports Fee', 'Development Fee', 'Annual Charges']

export const COLLECTION_HEADS = ['Uniform', 'Books & Stationery', 'Tie / Belt', 'ID Card Reprint', 'Event Contribution']
export const EXPENSE_HEADS = ['Electricity', 'Diesel', 'Vehicle Maintenance', 'Stationery', 'Salary Advance', 'Repairs', 'Events']

// ---------------------------------------------------------------- helpers used by several screens

export function monthsOfSession(): string[] {
  return ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar']
}

export function daysAgo(n: number) {
  return addDays(TODAY, -n)
}

export function fullName(first: string, last: string) {
  return `${first} ${last}`
}

export const studentRng = rngStudents
