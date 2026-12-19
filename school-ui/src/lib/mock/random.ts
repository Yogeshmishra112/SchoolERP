/**
 * Deterministic pseudo-random helpers so demo data is identical on every load
 * and on server and client (no hydration mismatch).
 */
export function createRng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int(min: number, max: number) {
      return Math.floor(next() * (max - min + 1)) + min
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(next() * items.length)]!
    },
    chance(p: number) {
      return next() < p
    },
    /** ISO date between two ISO dates, inclusive. */
    date(fromIso: string, toIso: string) {
      const from = Date.UTC(...isoParts(fromIso))
      const to = Date.UTC(...isoParts(toIso))
      const t = from + Math.floor(next() * (to - from + 86_400_000))
      return new Date(t).toISOString().slice(0, 10)
    },
  }
}

function isoParts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number)
  return [y!, m! - 1, d!]
}

export function pad(n: number, width: number) {
  return String(n).padStart(width, '0')
}

export function addDays(iso: string, days: number) {
  const d = new Date(Date.UTC(...isoParts(iso)))
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
