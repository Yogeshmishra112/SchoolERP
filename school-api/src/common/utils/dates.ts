/** Business dates are ISO `YYYY-MM-DD` strings; these helpers never touch local time zones. */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1 + months, d)).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

/** Session months in order, e.g. Apr 2026 … Mar 2027 → ['2026-04', …]. */
export function monthsBetween(startIso: string, endIso: string): string[] {
  const out: string[] = [];
  let cur = `${startIso.slice(0, 7)}-01`;
  while (cur.slice(0, 7) <= endIso.slice(0, 7)) {
    out.push(cur.slice(0, 7));
    cur = addMonths(cur, 1);
  }
  return out;
}
