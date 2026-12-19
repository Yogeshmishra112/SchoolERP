/**
 * Platform data (schools as tenants, plans, subscription payments, support tickets) from
 * school-api. One module-level store shared by the super admin area and the school side:
 * - the super admin loads `/platform/state` and `/platform/tickets`;
 * - a school user loads only its own `/school/billing` and `/support/tickets`.
 * Actions call the API and then refresh the store, so every screen sees the server's state.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { api } from '@/lib/api/client'
import { TODAY } from '@/lib/mock/data'
import { addDays } from '@/lib/mock/random'

// ------------------------------------------------------------------ types

export type SchoolStatus = 'active' | 'suspended' | 'inactive'
export type SubscriptionState = 'active' | 'expiring' | 'expired'

export interface Plan {
  id: string
  code: string
  name: string
  pricePerStudent: number
  defaultLimit: number
  modules: string[]
  description: string
  active: boolean
}

export interface Payment {
  id: string
  invoiceNo: string
  date: string
  period: string
  planId: string
  studentLimit: number
  amount: number
  mode: string
  reference: string
}

export interface PlatformSchool {
  id: string
  code: string
  name: string
  address: string
  city: string
  state: string
  board: string
  adminName: string
  adminLogin: string
  adminMobile: string
  planId: string
  studentLimit: number
  studentsUsed: number
  subscriptionStart: string
  subscriptionEnd: string
  subscription?: SubscriptionState
  status: SchoolStatus
  statusReason?: string
  createdAt: string
  payments: Payment[]
}

export interface TicketMessage {
  from: 'school' | 'vendor'
  author: string
  text: string
  at: string
}

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved'

export interface Ticket {
  id: string
  number: string
  schoolId: string
  schoolName?: string
  kind: string
  module: string
  title: string
  severity: string
  status: TicketStatus
  createdAt: string
  messages: TicketMessage[]
}

export interface VendorProfile {
  legalName: string
  gstin: string
  address: string
  supportEmail: string
  supportPhone: string
  invoicePrefix: string
}

export interface PlatformState {
  loaded: boolean
  error: string | null
  schools: PlatformSchool[]
  plans: Plan[]
  tickets: Ticket[]
  vendor: VendorProfile
}

export const ALL_MODULES = [
  'Admission Process',
  'Student Management',
  'Transportation',
  'Fee Management',
  'Ledger / Accounts',
  'Academics',
  'Examinations',
  'Design Studio',
  'Reception',
  'Human Resources',
  'Communication',
  'School Management',
  'Access Control',
  'Bio-Metric',
  'Website Builder',
  'Payment Gateway',
]

// ------------------------------------------------------------------ store

type Scope = 'platform' | 'school'

const EMPTY: PlatformState = {
  loaded: false,
  error: null,
  schools: [],
  plans: [],
  tickets: [],
  vendor: { legalName: '', gstin: '', address: '', supportEmail: '', supportPhone: '', invoicePrefix: '' },
}

let state: PlatformState = EMPTY
let scope: Scope | null = null
let inflight: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(next: Partial<PlatformState>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

interface ApiTicket extends Omit<Ticket, 'messages'> {
  messages: Array<TicketMessage & { id: string }>
}

const toTicket = (t: ApiTicket): Ticket => ({ ...t, messages: t.messages.map(({ from, author, text, at }) => ({ from, author, text, at })) })

interface Billing {
  plan: Plan
  plans: Plan[]
  studentLimit: number
  studentsUsed: number
  subscriptionStart: string
  subscriptionEnd: string
  subscription: SubscriptionState
  payments: Payment[]
  vendor: Pick<VendorProfile, 'legalName' | 'supportEmail' | 'supportPhone' | 'gstin'>
}

async function fetchPlatform() {
  const [platform, tickets] = await Promise.all([
    api.get<{ schools: PlatformSchool[]; plans: Plan[]; vendor: VendorProfile }>('/platform/state'),
    api.get<ApiTicket[]>('/platform/tickets'),
  ])
  set({ loaded: true, error: null, ...platform, tickets: tickets.map(toTicket) })
}

async function fetchSchool(schoolId: string) {
  const [billing, tickets] = await Promise.all([api.get<Billing>('/school/billing'), api.get<ApiTicket[]>('/support/tickets')])
  const own: PlatformSchool = {
    id: schoolId,
    code: '',
    name: '',
    address: '',
    city: '',
    state: '',
    board: '',
    adminName: '',
    adminLogin: '',
    adminMobile: '',
    planId: billing.plan.id,
    studentLimit: billing.studentLimit,
    studentsUsed: billing.studentsUsed,
    subscriptionStart: billing.subscriptionStart,
    subscriptionEnd: billing.subscriptionEnd,
    subscription: billing.subscription,
    status: 'active',
    createdAt: '',
    payments: billing.payments,
  }
  const plans = billing.plans.some((p) => p.id === billing.plan.id) ? billing.plans : [billing.plan, ...billing.plans]
  set({ loaded: true, error: null, schools: [own], plans, tickets: tickets.map(toTicket), vendor: { ...EMPTY.vendor, ...billing.vendor } })
}

let schoolKey: string | null = null

/** Loads (or reloads) the store for the given audience. Concurrent calls share one request. */
export function refreshPlatform(nextScope: Scope = scope ?? 'platform', schoolId?: string): Promise<void> {
  if (scope !== nextScope || (schoolId && schoolId !== schoolKey)) {
    state = EMPTY
    inflight = null
  }
  scope = nextScope
  if (schoolId) schoolKey = schoolId
  inflight ??= (nextScope === 'platform' ? fetchPlatform() : fetchSchool(schoolKey ?? ''))
    .catch((err: unknown) => set({ loaded: true, error: err instanceof Error ? err.message : 'Could not load' }))
    .finally(() => (inflight = null))
  return inflight
}

export function getPlatform(): PlatformState {
  return state
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * The platform store for a screen. Pass `school` (with the school id) on school-side screens;
 * the super admin area uses the default.
 */
export function usePlatform(audience: Scope = 'platform', schoolId?: string): PlatformState {
  const snapshot = useSyncExternalStore(subscribe, getPlatform, () => EMPTY)
  useEffect(() => {
    if (audience === 'school' && !schoolId) return
    if (!snapshot.loaded || scope !== audience || (schoolId && schoolId !== schoolKey)) void refreshPlatform(audience, schoolId)
  }, [audience, schoolId, snapshot.loaded])
  return snapshot
}

/** Signing out or switching school: forget everything. */
export function resetPlatformStore() {
  state = EMPTY
  scope = null
  schoolKey = null
  listeners.forEach((l) => l())
}

// ------------------------------------------------------------------ derived

export function subscriptionState(s: Pick<PlatformSchool, 'subscriptionEnd'> & { subscription?: SubscriptionState }, today = TODAY): SubscriptionState {
  if (s.subscription) return s.subscription
  if (s.subscriptionEnd < today) return 'expired'
  if (s.subscriptionEnd <= addDays(today, 30)) return 'expiring'
  return 'active'
}

export const SUBSCRIPTION_LABEL: Record<SubscriptionState, string> = { active: 'Active', expiring: 'Expiring soon', expired: 'Expired' }

export function planOf(s: Pick<PlatformState, 'plans'>, planId: string) {
  return s.plans.find((p) => p.id === planId)
}

/** Pro-rata price shown before saving; the server stores the amount entered. */
export function quote(plan: Plan | undefined, studentLimit: number, months: number) {
  if (!plan) return 0
  return Math.round((plan.pricePerStudent * studentLimit * months) / 12)
}

export function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(y, m - 1 + months, d))
  return date.toISOString().slice(0, 10)
}

// ------------------------------------------------------------------ actions (all call the API)

export interface RegisterSchoolInput {
  name: string
  board: string
  address: string
  city: string
  state: string
  adminName: string
  adminLogin: string
  adminMobile: string
  planId: string
  studentLimit: number
  start: string
  months: number
  amount: number
  mode: string
  reference: string
}

/** Returns the new school's id and, when a new admin login was created, its one-time password. */
export async function registerSchool(input: RegisterSchoolInput) {
  const res = await api.post<{ school: PlatformSchool; temporaryPassword: string | null }>('/platform/schools', input)
  await refreshPlatform('platform')
  return { id: res.school.id, temporaryPassword: res.temporaryPassword }
}

export async function renewSubscription(
  id: string,
  input: { planId: string; studentLimit: number; start: string; months: number; amount: number; mode: string; reference: string },
) {
  const res = await api.post<{ invoice: Payment }>(`/platform/schools/${id}/renew`, input)
  await refreshPlatform('platform')
  return res.invoice
}

export async function changePlan(id: string, planId: string, studentLimit: number) {
  await api.patch(`/platform/schools/${id}/plan`, { planId, studentLimit })
  await refreshPlatform('platform')
}

export async function setSchoolStatus(id: string, status: SchoolStatus, reason?: string) {
  await api.patch(`/platform/schools/${id}/status`, status === 'active' ? { status } : { status, reason })
  await refreshPlatform('platform')
}

/** Creates the plan when its id is not known yet, else updates it. */
export async function savePlan(plan: Plan) {
  const { id, ...body } = plan
  if (state.plans.some((p) => p.id === id)) await api.put(`/platform/plans/${id}`, body)
  else await api.post('/platform/plans', body)
  await refreshPlatform('platform')
}

export async function createTicket(input: { kind: string; module: string; title: string; severity: string; text: string; screen?: string }) {
  const t = await api.post<ApiTicket>('/support/tickets', input)
  await refreshPlatform()
  return toTicket(t)
}

/** A reply from the school side or the vendor side, depending on who is signed in. */
export async function replyTicket(id: string, side: 'school' | 'vendor', text: string, status?: TicketStatus) {
  await api.post(side === 'vendor' ? `/platform/tickets/${id}/replies` : `/support/tickets/${id}/replies`, { text })
  if (side === 'vendor' && status) {
    const current = state.tickets.find((t) => t.id === id)
    // The server already moves Open → In Progress on a vendor reply.
    if (current && status !== current.status && !(current.status === 'Open' && status === 'In Progress')) {
      await api.patch(`/platform/tickets/${id}/status`, { status }).catch(() => undefined)
    }
  }
  await refreshPlatform()
}

export async function setTicketStatus(id: string, status: TicketStatus) {
  await api.patch(`/platform/tickets/${id}/status`, { status })
  await refreshPlatform('platform')
}

export async function saveVendor(vendor: VendorProfile) {
  await api.put('/platform/settings/vendor', vendor)
  await refreshPlatform('platform')
}
