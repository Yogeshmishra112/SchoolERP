import { photoVersion } from '@/lib/api/student-profile'
import type { ApiStudent } from '@/lib/api/students'

/** How much of the profile is filled in, and what is still missing. */
export function profileCompleteness(s: ApiStudent) {
  const a = s.addressDetail ?? {}
  const checks: Array<[string, unknown]> = [
    ['photo', photoVersion(s, 'student')],
    ['Aadhar', s.aadhaarMasked],
    ['gender', s.gender],
    ['category', s.category],
    ['community', s.community],
    ['blood group', s.bloodGroup],
    ["father's name", s.fatherName],
    ["mother's name", s.motherName],
    ['address', a.line ?? s.address],
    ['state', a.state],
    ['district', a.district ?? s.district],
    ['PIN', a.pin],
    ['previous school', Object.keys(s.previousSchool ?? {}).length],
    ['documents', (s.documents ?? []).length],
  ]
  const missing = checks.filter(([, v]) => !v).map(([k]) => k)
  return { percent: Math.round(((checks.length - missing.length) / checks.length) * 100), missing }
}
