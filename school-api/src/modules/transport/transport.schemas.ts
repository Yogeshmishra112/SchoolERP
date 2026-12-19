import { z } from 'zod';
import { isoDate, optionalMobile, optionalText, uuid } from '../../common/http/schemas.js';
import { month } from '../fees/fees.schemas.js';
import { VEHICLE_TYPES } from './entities/transport.entities.js';

const optionalDate = z.union([isoDate, z.literal('')]).nullish().transform((v) => v || null);
const time = z.union([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'), z.literal('')]).nullish().transform((v) => v || null);

export const vehicleSchema = z.strictObject({
  regNo: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/\s+/g, ' '))
    .pipe(z.string().min(4, 'Enter the registration number').max(20)),
  type: z.enum(VEHICLE_TYPES),
  capacity: z.coerce.number().int().min(1).max(200),
  driverName: optionalText(120),
  driverMobile: optionalMobile,
  driverLicence: optionalText(40),
  attendantName: optionalText(120),
  attendantMobile: optionalMobile,
  insuranceUntil: optionalDate,
  fitnessUntil: optionalDate,
  permitUntil: optionalDate,
  pollutionUntil: optionalDate,
  note: optionalText(500),
  active: z.boolean().default(true),
});
export type VehicleInput = z.infer<typeof vehicleSchema>;

export const stopSchema = z.strictObject({
  /** Keep the id of an existing stop so its students stay on it; new stops have none. */
  id: z.string().max(40).optional(),
  name: z.string().trim().min(2).max(80),
  pickup: time,
  drop: time,
  fee: z.coerce.number().min(0).max(100_000).multipleOf(0.01),
});

export const routeSchema = z
  .strictObject({
    name: z.string().trim().min(2).max(80),
    vehicleId: uuid.nullish().transform((v) => v ?? null),
    stops: z.array(stopSchema).max(60).default([]),
    active: z.boolean().default(true),
  })
  .refine((r) => new Set(r.stops.map((s) => s.name.toLowerCase())).size === r.stops.length, { path: ['stops'], message: 'Two stops have the same name' });
export type RouteInput = z.infer<typeof routeSchema>;

export const assignSchema = z.strictObject({
  studentIds: z.array(uuid).min(1).max(200),
  routeId: uuid,
  stopId: z.string().min(1).max(40),
  /** First month charged at the stop's fee (default: this month). */
  from: month.optional(),
});
export type AssignInput = z.infer<typeof assignSchema>;

export const unassignSchema = z.strictObject({
  studentIds: z.array(uuid).min(1).max(200),
  /** Last month charged (default: this month). */
  until: month.optional(),
});
export type UnassignInput = z.infer<typeof unassignSchema>;

export const applyFeesSchema = z.strictObject({ from: month });
export const ridersSchema = z.strictObject({ routeId: uuid.optional() });
