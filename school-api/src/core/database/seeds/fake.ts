/**
 * Deterministic fake data. Every person is generated from name parts and is fictional; phone
 * numbers use the 90000 prefix and emails the reserved `.test` domain so they read as fake.
 * Same generator as the UI's demo data, so the numbers look the same before and after the API.
 */
export function createRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!,
    chance: (p: number) => next() < p,
    date(fromIso: string, toIso: string) {
      const from = Date.parse(`${fromIso}T00:00:00Z`);
      const to = Date.parse(`${toIso}T00:00:00Z`);
      return new Date(from + Math.floor(next() * (to - from + 86_400_000))).toISOString().slice(0, 10);
    },
  };
}
export type Rng = ReturnType<typeof createRng>;

export const pad = (n: number, width: number) => String(n).padStart(width, '0');

export const MALE = ['Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Reyansh', 'Kabir', 'Ishaan', 'Ayaan', 'Dhruv', 'Krish', 'Rudra', 'Yash', 'Atharv', 'Shaurya', 'Om', 'Harsh', 'Rohan', 'Kunal', 'Pranav', 'Dev'];
export const FEMALE = ['Aanya', 'Diya', 'Ira', 'Myra', 'Saanvi', 'Anika', 'Kavya', 'Riya', 'Navya', 'Pari', 'Siya', 'Tara', 'Avni', 'Isha', 'Meera', 'Nisha', 'Pooja', 'Sneha', 'Tanvi', 'Zoya'];
export const SURNAMES = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Yadav', 'Mishra', 'Tiwari', 'Pandey', 'Srivastava', 'Chauhan', 'Maurya', 'Khan', 'Saxena', 'Dubey', 'Patel', 'Rawat', 'Joshi', 'Kumar', 'Shukla', 'Tripathi'];
export const ADULT_MALE = ['Rakesh', 'Sanjay', 'Manoj', 'Ajay', 'Vinod', 'Ashok', 'Rajesh', 'Sunil', 'Deepak', 'Anil', 'Pankaj', 'Naveen'];
export const ADULT_FEMALE = ['Sunita', 'Kiran', 'Rekha', 'Anita', 'Seema', 'Pushpa', 'Neelam', 'Rashmi', 'Geeta', 'Kavita', 'Mamta', 'Shalini'];
export const OCCUPATIONS = ['Farmer', 'Business', 'Teacher', 'Service', 'Shopkeeper', 'Driver', 'Homemaker', 'Engineer', 'Doctor', 'Labour'];
export const VILLAGES = ['Rampur', 'Shivpuri', 'Kamalpur', 'Nayagaon', 'Chandpur', 'Madhopur', 'Sitapur Road', 'Gandhi Nagar', 'Indira Colony', 'Ashok Vihar'];
export const DISTRICTS = ['Lucknow', 'Varanasi', 'Prayagraj', 'Kanpur Nagar', 'Sultanpur', 'Ayodhya', 'Barabanki', 'Raebareli'];
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const ROUTES = [
  { name: 'North Loop', stops: ['Rampur Chauraha', 'Shivpuri', 'Kamalpur'] },
  { name: 'South Loop', stops: ['Nayagaon', 'Chandpur', 'Madhopur'] },
  { name: 'City Line', stops: ['Gandhi Nagar', 'Indira Colony'] },
  { name: 'East Villages', stops: ['Ashok Vihar', 'Sitapur Road'] },
];
export const VEHICLES = [
  { number: 'UP32 AB 1101', fee: 1200 },
  { number: 'UP32 AB 1102', fee: 1200 },
  { number: 'UP32 CD 2201', fee: 900 },
  { number: 'UP32 EF 3301', fee: 800 },
];

export const fakeMobile = (r: Rng) => `90000${pad(r.int(0, 99999), 5)}`;

export const SUBJECTS_BY_LEVEL = {
  pre: ['English', 'Hindi', 'Mathematics', 'Drawing', 'Rhymes'],
  primary: ['English', 'Hindi', 'Mathematics', 'EVS', 'Computer', 'Drawing'],
  middle: ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science', 'Sanskrit', 'Computer'],
  senior: ['English', 'Hindi', 'Physics', 'Chemistry', 'Mathematics', 'Biology', 'Physical Education'],
};
export const levelOf = (classIndex: number): keyof typeof SUBJECTS_BY_LEVEL =>
  classIndex <= 2 ? 'pre' : classIndex <= 7 ? 'primary' : classIndex <= 12 ? 'middle' : 'senior';

/** Staff plan of a typical school: [primary role, designation, department]. */
export const STAFF_PLAN: Array<[string, string, string]> = [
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
  ['Other-Staff', 'Other', 'Service'],
];
