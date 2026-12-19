/** Escapes `%`, `_` and `\` for a parameterised ILIKE pattern. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function normalizeLogin(value: string): { email?: string; mobile?: string } {
  const v = value.trim();
  const digits = v.replace(/[\s-]/g, '');
  if (/^\+?\d{10,13}$/.test(digits)) return { mobile: digits.slice(-10) };
  return { email: v.toLowerCase() };
}

export function fullName(...parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}
