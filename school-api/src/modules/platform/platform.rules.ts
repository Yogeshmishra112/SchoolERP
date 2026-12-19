import { addDays, todayIso } from '../../common/utils/dates.js';

export type SubscriptionState = 'active' | 'expiring' | 'expired';

/** Shown as a banner and chip only. Billing never blocks a school's work. */
export function subscriptionState(end: string, today = todayIso()): SubscriptionState {
  if (end < today) return 'expired';
  if (end <= addDays(today, 30)) return 'expiring';
  return 'active';
}

/** Pro-rata price: per student per year × limit × months / 12. */
export function quote(pricePerStudent: number, studentLimit: number, months: number): number {
  return Math.round(((pricePerStudent * studentLimit * months) / 12) * 100) / 100;
}
