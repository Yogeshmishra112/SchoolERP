import { Injectable } from '@nestjs/common';
import { RequestContext } from '../context/request-context.js';
import { TransactionService } from '../database/transaction.service.js';
import { SequenceService } from './sequence.service.js';

/**
 * School-chosen number formats (Settings › Numbering): admission, registration and receipt numbers.
 * Existing numbers are never touched; a school types its old numbers in and the app continues
 * from the "next number" it sets. A generated number that is already used is skipped.
 */
export const NUMBER_KINDS = ['admission', 'registration', 'receipt'] as const;
export type NumberKind = (typeof NUMBER_KINDS)[number];

export interface NumberFormat {
  /** auto: the app gives the next number when the box is left empty. manual: always typed. */
  mode: 'auto' | 'manual';
  /** Text before the number. {YYYY}, {YY} and {SS} become the session's start year, its last two digits, and e.g. 2627. */
  prefix: string;
  /** Pad the number with zeros to this many digits (0 = no padding). */
  digits: number;
  /** Count again from 1 in every session. */
  perSession: boolean;
}
export type NumberingSettings = Record<NumberKind, NumberFormat>;

/** Today's behaviour, so schools that never open the screen see no change (same sequence keys). */
export const NUMBERING_DEFAULTS: NumberingSettings = {
  admission: { mode: 'auto', prefix: 'ADM/{YYYY}/', digits: 4, perSession: false },
  registration: { mode: 'manual', prefix: 'REG/', digits: 4, perSession: false },
  receipt: { mode: 'auto', prefix: 'R/{SS}/', digits: 5, perSession: true },
};

const COLUMN: Record<NumberKind, { table: string; column: string }> = {
  admission: { table: 'students', column: 'admission_no' },
  registration: { table: 'students', column: 'reg_no' },
  receipt: { table: 'fee_receipts', column: 'receipt_no' },
};

/** "2026-2027" → {YYYY}=2026, {YY}=26, {SS}=2627. */
export function expandPrefix(prefix: string, sessionName: string): string {
  const start = sessionName.slice(0, 4);
  const end = sessionName.replace(/^\d{4}\D*/, '').slice(-2) || String(Number(start) + 1).slice(-2);
  return prefix.replaceAll('{YYYY}', start).replaceAll('{YY}', start.slice(-2)).replaceAll('{SS}', `${start.slice(-2)}${end}`);
}

export function renderNumber(fmt: NumberFormat, n: number, sessionName: string): string {
  return `${expandPrefix(fmt.prefix, sessionName)}${fmt.digits ? String(n).padStart(fmt.digits, '0') : String(n)}`;
}

export function sequenceKey(kind: NumberKind, fmt: NumberFormat, sessionName: string): string {
  return fmt.perSession ? `${kind}:${sessionName}` : kind;
}

export interface DetectedPattern {
  prefix: string;
  next: number;
  digits: number;
  count: number;
  example: string;
}

/**
 * The school's own pattern from numbers already saved: the commonest text-before-the-number, the
 * highest number after it (+1), and zero padding if the numbers use it.
 */
export function detectPattern(values: string[]): DetectedPattern | null {
  const groups = new Map<string, { max: number; maxText: string; padded: number; count: number; example: string }>();
  for (const v of values) {
    const m = /^(.*?)(\d+)$/.exec(v.trim());
    if (!m) continue;
    const [, prefix = '', digits = ''] = m;
    const n = Number(digits);
    if (!Number.isSafeInteger(n)) continue;
    const g = groups.get(prefix) ?? { max: -1, maxText: '', padded: 0, count: 0, example: v.trim() };
    g.count++;
    if (digits.length > 1 && digits.startsWith('0')) g.padded = Math.max(g.padded, digits.length);
    if (n > g.max) {
      g.max = n;
      g.maxText = v.trim();
    }
    groups.set(prefix, g);
  }
  let best: [string, { max: number; maxText: string; padded: number; count: number }] | null = null;
  for (const e of groups) if (!best || e[1].count > best[1].count) best = e;
  if (!best) return null;
  const [prefix, g] = best;
  return { prefix, next: g.max + 1, digits: g.padded, count: g.count, example: g.maxText };
}

@Injectable()
export class NumberingService {
  constructor(
    private readonly tx: TransactionService,
    private readonly sequences: SequenceService,
  ) {}

  private q<T>(sql: string, params: unknown[]): Promise<T[]> {
    return this.tx.manager().query(sql, params);
  }

  async settings(schoolId = RequestContext.schoolId()): Promise<NumberingSettings> {
    const rows = await this.q<{ numbering: Partial<NumberingSettings> | null }>('SELECT numbering FROM schools WHERE id = $1', [schoolId]);
    const saved = rows[0]?.numbering ?? {};
    const out = {} as NumberingSettings;
    for (const k of NUMBER_KINDS) out[k] = { ...NUMBERING_DEFAULTS[k], ...(saved[k] ?? {}) };
    out.receipt.mode = 'auto'; // receipts are always numbered by the app
    return out;
  }

  async isUsed(kind: NumberKind, value: string, schoolId = RequestContext.schoolId()): Promise<boolean> {
    const { table, column } = COLUMN[kind];
    const rows = await this.q<{ n: number }>(`SELECT 1 AS n FROM ${table} WHERE school_id = $1 AND ${column} = $2 LIMIT 1`, [schoolId, value]);
    return rows.length > 0;
  }

  /** The next free number in the school's format, or null when the school types this number by hand. */
  async issue(kind: NumberKind, sessionName: string): Promise<string | null> {
    const schoolId = RequestContext.schoolId();
    const fmt = (await this.settings(schoolId))[kind];
    if (fmt.mode === 'manual') return null;
    const key = sequenceKey(kind, fmt, sessionName);
    for (let i = 0; i < 1000; i++) {
      const value = renderNumber(fmt, await this.sequences.next(schoolId, key), sessionName);
      if (!(await this.isUsed(kind, value, schoolId))) return value;
    }
    throw new Error(`No free ${kind} number after 1000 tries; check Settings › Numbering`);
  }

  /** What Settings › Numbering shows for one kind: the next number, its preview, and the pattern found in saved numbers. */
  async state(kind: NumberKind, fmt: NumberFormat, sessionName: string, sessionId: string) {
    const schoolId = RequestContext.schoolId();
    const rows = await this.q<{ value: number }>('SELECT value FROM document_sequences WHERE scope = $1 AND key = $2', [schoolId, sequenceKey(kind, fmt, sessionName)]);
    const next = (rows[0]?.value ?? 0) + 1;
    const preview = renderNumber(fmt, next, sessionName);
    const { table, column } = COLUMN[kind];
    const values = await this.q<{ v: string }>(
      `SELECT ${column} AS v FROM ${table} WHERE school_id = $1 AND ${column} IS NOT NULL AND ${column} <> ''${kind === 'receipt' ? ' AND session_id = $2' : ''} ORDER BY created_at DESC LIMIT 20000`,
      kind === 'receipt' ? [schoolId, sessionId] : [schoolId],
    );
    return { next, preview, previewTaken: await this.isUsed(kind, preview, schoolId), saved: values.length, detected: detectPattern(values.map((r) => r.v)) };
  }

  /** Sets where the count goes on: the next number issued will be `next`. */
  async setNext(kind: NumberKind, fmt: NumberFormat, sessionName: string, next: number) {
    await this.q(
      `INSERT INTO document_sequences (scope, key, value) VALUES ($1, $2, $3)
       ON CONFLICT (scope, key) DO UPDATE SET value = EXCLUDED.value`,
      [RequestContext.schoolId(), sequenceKey(kind, fmt, sessionName), next - 1],
    );
  }
}
