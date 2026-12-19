import type { Plan } from './entities/plan.entity.js';
import type { School } from './entities/school.entity.js';
import type { SubscriptionPayment } from './entities/subscription-payment.entity.js';
import type { Ticket } from '../support/entities/ticket.entity.js';
import { subscriptionState } from './platform.rules.js';

/** Response shapes match the UI's platform store types one to one. */
export const toPlan = (p: Plan) => ({
  id: p.id,
  code: p.code,
  name: p.name,
  pricePerStudent: p.pricePerStudent,
  defaultLimit: p.defaultLimit,
  modules: p.modules,
  description: p.description,
  active: p.active,
});

export const toPayment = (p: SubscriptionPayment) => ({
  id: p.id,
  invoiceNo: p.invoiceNo,
  date: p.paidOn,
  period: `${p.periodStart} – ${p.periodEnd}`,
  periodStart: p.periodStart,
  periodEnd: p.periodEnd,
  planId: p.planId,
  studentLimit: p.studentLimit,
  amount: p.amount,
  mode: p.mode,
  reference: p.reference,
});

export const toPlatformSchool = (s: School, studentsUsed: number, payments: SubscriptionPayment[] = []) => ({
  id: s.id,
  code: s.code,
  name: s.name,
  address: s.address,
  city: s.city,
  state: s.state,
  board: s.board,
  adminName: s.adminName,
  adminLogin: s.adminLogin,
  adminMobile: s.adminMobile,
  planId: s.planId,
  studentLimit: s.studentLimit,
  studentsUsed,
  subscriptionStart: s.subscriptionStart,
  subscriptionEnd: s.subscriptionEnd,
  subscription: subscriptionState(s.subscriptionEnd),
  status: s.status,
  statusReason: s.statusReason ?? undefined,
  createdAt: s.createdAt.toISOString(),
  payments: payments.map(toPayment),
});

export const toTicket = (t: Ticket, schoolName?: string) => ({
  id: t.id,
  number: t.number,
  schoolId: t.schoolId,
  schoolName,
  kind: t.kind,
  module: t.module,
  title: t.title,
  severity: t.severity,
  status: t.status,
  screen: t.screen,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
  messages: [...(t.messages ?? [])]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((m) => ({ id: m.id, from: m.side, author: m.authorName, text: m.text, at: m.createdAt.toISOString() })),
});
