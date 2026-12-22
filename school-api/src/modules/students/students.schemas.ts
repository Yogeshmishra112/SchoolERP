import { z } from 'zod';
import { listQueryWith } from '../../common/http/pagination.js';
import { isoDate, mobile, name, optionalAadhaar, optionalApaar, optionalEmail, optionalMobile, optionalText, uuid, patchOf } from '../../common/http/schemas.js';

const text = (max = 120) => optionalText(max);
const monthOf = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
const pin = z.union([z.string().trim().regex(/^\d{6}$/, 'PIN is 6 digits'), z.literal('')]).optional().transform((v) => v || null);

export const STUDENT_STATUSES = ['Active', 'Suspended', 'InActive', 'Left'] as const;

/** Free-form detail maps (parents, previous school): short keys, short text or numbers. */
const detailMap = z
  .record(z.string().trim().min(1).max(40), z.union([z.string().trim().max(300), z.number().min(0).max(1e10), z.null()]))
  .refine((m) => Object.keys(m).length <= 40, 'Too many entries');

/** Medical details (profile › Medical). Kept on the student's extra data. */
export const medicalSchema = z.strictObject({
  allergies: text(300),
  conditions: text(300),
  medication: text(300),
  doctorName: text(120),
  doctorPhone: optionalMobile,
  emergencyName: text(120),
  emergencyPhone: optionalMobile,
  heightCm: z.coerce.number().min(30).max(250).optional().nullable(),
  weightKg: z.coerce.number().min(2).max(250).optional().nullable(),
  visionCheck: text(60),
  notes: text(1000),
});

/** Hostel details (profile › Hostel Info). */
export const hostelSchema = z.strictObject({ name: text(80), room: text(20), bed: text(20), warden: text(120) });

/** Required fields follow the spec's asterisks: first name, DOB, mobile, admission date (+ class to enrol). */
export const studentSchema = z.strictObject({
  studentType: z.enum(['New Student', 'Old Student']).default('New Student'),
  relaxation: z.string().trim().max(20).default('General'),
  firstName: name.max(60),
  middleName: text(60),
  lastName: text(60),
  aadhaar: optionalAadhaar,
  gender: z.enum(['Male', 'Female', 'Other']).optional().nullable(),
  dob: isoDate,
  email: optionalEmail,
  mobile,
  community: text(20),
  category: text(20),
  caste: text(60),
  bloodGroup: text(5),
  fatherName: text(120),
  motherName: text(120),
  parents: detailMap.default({}),
  address: z
    .strictObject({
      line: text(300),
      district: text(60),
      state: text(60),
      pin,
      tehsil: text(60),
      block: text(60),
      sameAsCurrent: z.boolean(),
      permanentLine: text(300),
      permanentDistrict: text(60),
      permanentState: text(60),
      permanentPin: pin,
    })
    .partial()
    .default({}),
  admissionDate: isoDate,
  admissionType: z.enum(['Regular', 'Private']).default('Regular'),
  classId: uuid,
  section: z.string().trim().toUpperCase().min(1).max(5),
  admissionNo: text(30),
  regNo: text(30),
  srNo: text(30),
  penNo: text(30),
  apaarId: optionalApaar,
  rollNo: z.coerce.number().int().min(1).max(9999).optional().nullable(),
  house: z.strictObject({ name: text(40), color: text(20), role: text(20) }).partial().default({}),
  transport: z
    .strictObject({
      vehicle: text(40),
      route: text(80),
      stop: text(80),
      fee: z.coerce.number().min(0).max(100_000),
      /** Set when the stop was picked from Transport › Routes; the text fields keep the names. */
      routeId: z.uuid().nullish(),
      stopId: z.string().max(40).nullish(),
      /** First month charged (YYYY-MM): when transport starts, or when a new fee applies from. */
      from: monthOf.optional(),
    })
    .nullable()
    .default(null),
  previousSchool: detailMap.default({}),
  medical: medicalSchema.partial().optional(),
  hostel: hostelSchema.partial().nullable().optional(),
  documents: z.array(z.string().max(80)).max(30).default([]),
  /** For an admission after the session began: bill every month ('session') or from the admission month. */
  feeStart: z.enum(['session', 'admission']).optional(),
  /** With transport: null, the last month transport is charged (default: this month). */
  transportUntil: monthOf.optional(),
});
export type StudentInput = z.infer<typeof studentSchema>;

export const studentUpdateSchema = patchOf(studentSchema).extend({ status: z.enum(STUDENT_STATUSES).optional(), verified: z.boolean().optional() });
export type StudentUpdate = z.infer<typeof studentUpdateSchema>;

/** Bulk Admission: rows are checked one by one against studentSchema, so errors carry their row number. */
export const bulkCreateSchema = z.strictObject({
  rows: z.array(z.record(z.string(), z.unknown())).min(1, 'The file has no students').max(300, 'At most 300 students per file'),
  dryRun: z.boolean().default(false),
});
export type BulkCreateInput = z.infer<typeof bulkCreateSchema>;

/** Bulk Edit (houses, roll numbers, spreadsheet): each item is { id, ...the fields to change }. */
export const bulkUpdateSchema = z.strictObject({
  items: z.array(z.looseObject({ id: uuid })).min(1).max(500),
});
export type BulkUpdateInput = z.infer<typeof bulkUpdateSchema>;

export const aadhaarCheckSchema = z.strictObject({ aadhaar: z.string().trim().regex(/^\d{12}$/, 'Aadhaar is 12 digits') });
export type AadhaarCheck = z.infer<typeof aadhaarCheckSchema>;

/** Puts an existing student (left, or from an earlier session) into this session's class. */
export const enrolSchema = z.strictObject({
  classId: uuid,
  section: z.string().trim().toUpperCase().min(1).max(5),
  rollNo: z.coerce.number().int().min(1).max(9999).optional().nullable(),
  admissionDate: isoDate.optional(),
  feeStart: z.enum(['session', 'admission']).optional(),
});
export type EnrolInput = z.infer<typeof enrolSchema>;

export const photoSchema = z.strictObject({
  /** data:image/png;base64,… or data:image/jpeg;base64,… */
  dataUrl: z.string().max(760_000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/, 'Send a PNG or JPG image'),
});
export type PhotoInput = z.infer<typeof photoSchema>;

export const studentListSchema = listQueryWith({
  classId: uuid.optional(),
  section: z.string().trim().max(5).optional(),
  status: z.enum(STUDENT_STATUSES).optional(),
  gender: z.enum(['Male', 'Female', 'Other']).optional(),
  verified: z.stringbool().optional(),
  studentType: z.enum(['New Student', 'Old Student']).optional(),
  withFees: z.stringbool().optional(),
  /** Adds the names of every session the student was enrolled in. */
  withSessions: z.stringbool().optional(),
});
export type StudentListQuery = z.infer<typeof studentListSchema>;

export const promoteSchema = z.strictObject({
  toSessionId: uuid,
  moves: z
    .array(z.strictObject({ studentId: uuid, classId: uuid, section: z.string().trim().toUpperCase().min(1).max(5) }))
    .min(1)
    .max(500),
});
export type PromoteInput = z.infer<typeof promoteSchema>;

export { optionalMobile };
