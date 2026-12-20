/**
 * The permission catalogue. Mirrors `school-ui/src/lib/navigation.ts`; a typo fails to compile.
 * Grouped by sidebar module so Access Control can render it as-is.
 */
export const PERMISSION_GROUPS = {
  'Admission Process': ['admission.view', 'admission.manage'],
  'Student Management': ['students.view', 'students.edit', 'students.promote', 'students.certificate', 'students.tc', 'students.parents'],
  Attendance: ['attendance.view', 'attendance.mark', 'attendance.manage'],
  Transportation: ['transport.view', 'transport.fee'],
  'Fee Management': ['fees.view', 'fees.collect', 'fees.discount', 'fees.structure', 'fees.report'],
  'Ledger / Accounts': ['ledger.view', 'ledger.report'],
  Academics: ['academics.view', 'academics.manage'],
  Examinations: ['exams.view', 'exams.manage'],
  'Design Studio': ['design.view'],
  Reception: ['reception.view'],
  'Human Resources': ['hr.view', 'hr.payroll'],
  Communication: ['communication.notice', 'communication.sms', 'communication.whatsapp'],
  'School Management': ['school.manage'],
  'Access Control': ['access.manage'],
  'Bio-Metric': ['biometric.view'],
  'Website Builder': ['website.manage'],
  'Payment Gateway': ['gateway.view', 'gateway.manage'],
  Settings: ['settings.manage'],
} as const;

export type Permission = (typeof PERMISSION_GROUPS)[keyof typeof PERMISSION_GROUPS][number];
export const ALL_PERMISSIONS = Object.values(PERMISSION_GROUPS).flat() as Permission[];

export const ROLES = ['admin', 'principal', 'teacher', 'receptionist', 'accountant', 'hr', 'other_staff'] as const;
export type Role = (typeof ROLES)[number];

/** Defaults when a membership is created; Access Control can then grant or revoke one by one. */
export const ROLE_DEFAULTS: Record<Role, Permission[]> = {
  admin: ALL_PERMISSIONS,
  principal: ALL_PERMISSIONS.filter((p) => !['access.manage', 'gateway.manage', 'settings.manage'].includes(p)),
  teacher: ['students.view', 'attendance.view', 'attendance.mark', 'academics.view', 'exams.view', 'communication.notice'],
  receptionist: ['admission.view', 'admission.manage', 'students.view', 'reception.view', 'communication.notice'],
  accountant: ['students.view', 'fees.view', 'fees.collect', 'fees.discount', 'fees.report', 'ledger.view', 'ledger.report', 'transport.fee'],
  hr: ['hr.view', 'hr.payroll', 'biometric.view'],
  other_staff: [],
};

/** Staff "primary role" labels from the spec → role keys. */
export const PRIMARY_ROLE_TO_ROLE: Record<string, Role> = {
  Principal: 'principal',
  Teacher: 'teacher',
  Receptionist: 'receptionist',
  Accountant: 'accountant',
  HR: 'hr',
  'Other-Staff': 'other_staff',
};

export function isPermission(value: string): value is Permission {
  return (ALL_PERMISSIONS as string[]).includes(value);
}
