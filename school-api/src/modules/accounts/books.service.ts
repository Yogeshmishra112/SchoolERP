import { Injectable } from '@nestjs/common';
import { Conflict, RuleViolation } from '../../common/errors/app-error.js';
import { addDays, todayIso } from '../../common/utils/dates.js';
import { newId } from '../../common/utils/id.js';
import { money } from '../../common/utils/money.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { SequenceService } from '../../core/sequences/sequence.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AttachmentsService } from '../communication/attachments.service.js';
import { AccountHead, LedgerEntry, LedgerOpening, type EntryKind } from './entities/accounts.entities.js';
import type { EntryInput, EntryListQuery, HeadInput, Range } from './accounts.schemas.js';

export const DEFAULT_HEADS: Record<EntryKind, string[]> = {
  Expense: ['Electricity', 'Water', 'Telephone & Internet', 'Stationery & Printing', 'Repairs & Maintenance', 'Diesel & Vehicle', 'Cleaning & Housekeeping', 'Events & Functions', 'Rent', 'Miscellaneous'],
  Income: ['Donation', 'Book & Uniform Sale', 'Hall / Ground Rent', 'Scrap Sale', 'Bank Interest', 'Miscellaneous'],
};

/** One movement of money, whatever produced it. Cash is mode 'Cash'; every other mode is the bank. */
export interface Flow {
  source: 'Fee' | 'Refund' | 'Salary' | 'Income' | 'Expense';
  id: string;
  date: string;
  no: string;
  head: string;
  party: string | null;
  mode: string;
  inflow: number;
  outflow: number;
}

const isCash = (mode: string | null) => (mode ?? 'Cash') === 'Cash';

/** Expenses, other income, opening balances and the books built from every money movement. */
@Injectable()
export class BooksService {
  constructor(
    @InjectScoped(AccountHead) private readonly heads: ScopedRepository<AccountHead>,
    @InjectScoped(LedgerEntry) private readonly entries: ScopedRepository<LedgerEntry>,
    @InjectScoped(LedgerOpening) private readonly openings: ScopedRepository<LedgerOpening>,
    private readonly attachments: AttachmentsService,
    private readonly sequences: SequenceService,
    private readonly audit: AuditService,
    private readonly tx: TransactionService,
  ) {}

  private q<T>(sql: string, params: unknown[]): Promise<T[]> {
    return this.entries.repo.manager.query(sql, params);
  }

  private async session() {
    const [s] = await this.q<{ start: string; end: string }>(
      `SELECT to_char(start_date, 'YYYY-MM-DD') AS start, to_char(end_date, 'YYYY-MM-DD') AS "end" FROM academic_sessions WHERE id = $1 AND school_id = $2`,
      [RequestContext.sessionId(), RequestContext.schoolId()],
    );
    return s!;
  }

  // ---- heads ----------------------------------------------------------------------------------------

  async listHeads() {
    const rows = await this.heads.find({ order: { kind: 'ASC', name: 'ASC' }, take: 500 });
    const used = await this.q<{ head_id: string; n: number }>(
      'SELECT head_id, count(*)::int AS n FROM ledger_entries WHERE school_id = $1 AND deleted_at IS NULL GROUP BY head_id',
      [RequestContext.schoolId()],
    );
    const count = new Map(used.map((u) => [u.head_id, u.n]));
    return rows.map((h) => ({ id: h.id, kind: h.kind, name: h.name, active: h.active, entries: count.get(h.id) ?? 0 }));
  }

  async addHead(input: HeadInput) {
    if (await this.heads.exists({ kind: input.kind, name: input.name })) throw Conflict(`There is already a ${input.kind.toLowerCase()} head called ${input.name}`);
    const id = newId();
    await this.heads.save(this.heads.create({ id, ...input }));
    return (await this.listHeads()).find((h) => h.id === id);
  }

  /** Adds the common heads a school starts with; ones it already has are left alone. */
  async addDefaultHeads() {
    const have = new Set((await this.heads.find({ take: 500 })).map((h) => `${h.kind}|${h.name.toLowerCase()}`));
    const add = (Object.entries(DEFAULT_HEADS) as Array<[EntryKind, string[]]>).flatMap(([kind, names]) =>
      names.filter((n) => !have.has(`${kind}|${n.toLowerCase()}`)).map((name) => this.heads.create({ id: newId(), kind, name, active: true })),
    );
    if (add.length) await this.heads.saveMany(add);
    return this.listHeads();
  }

  async updateHead(id: string, input: { name?: string; active?: boolean }) {
    const h = await this.heads.get(id);
    if (input.name && input.name !== h.name && (await this.heads.exists({ kind: h.kind, name: input.name }))) throw Conflict(`There is already a head called ${input.name}`);
    Object.assign(h, input);
    await this.heads.save(h);
    return (await this.listHeads()).find((x) => x.id === id);
  }

  // ---- entries --------------------------------------------------------------------------------------

  private async view(rows: LedgerEntry[]) {
    const heads = new Map((await this.heads.find({ take: 500 })).map((h) => [h.id, h.name]));
    const fileMap = await this.attachments.meta(rows.flatMap((r) => r.attachmentIds));
    return rows.map((r) => ({
      id: r.id,
      entryNo: r.entryNo,
      kind: r.kind,
      date: r.date,
      headId: r.headId,
      head: heads.get(r.headId) ?? 'Head',
      amount: r.amount,
      mode: r.mode,
      party: r.party,
      reference: r.reference,
      note: r.note,
      attachments: r.attachmentIds.map((id) => fileMap.get(id)).filter(Boolean),
      status: r.status,
      cancelReason: r.cancelReason,
      createdByName: r.createdByName,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async listEntries(query: EntryListQuery) {
    const qb = this.entries.qb('e');
    if (query.kind) qb.andWhere('e.kind = :kind', { kind: query.kind });
    if (query.from) qb.andWhere('e.date >= :from', { from: query.from });
    if (query.to) qb.andWhere('e.date <= :to', { to: query.to });
    if (query.headId) qb.andWhere('e.headId = :head', { head: query.headId });
    if (!query.cancelled) qb.andWhere("e.status = 'Active'");
    const rows = await qb.orderBy('e.date', 'DESC').addOrderBy('e.entryNo', 'DESC').take(2000).getMany();
    const items = await this.view(rows);
    const active = items.filter((i) => i.status === 'Active');
    return { items, total: money(active.reduce((a, i) => a + i.amount, 0)) };
  }

  async addEntry(input: EntryInput) {
    const [head, s] = await Promise.all([this.heads.get(input.headId), this.session()]);
    if (head.kind !== input.kind) throw RuleViolation(`${head.name} is an ${head.kind.toLowerCase()} head`, [{ path: 'headId', message: 'Wrong kind of head' }]);
    if (!head.active) throw RuleViolation(`${head.name} is switched off`, [{ path: 'headId', message: 'Head is off' }]);
    if (input.date < s.start || input.date > s.end) throw RuleViolation('The date must fall in this session', [{ path: 'date', message: 'Outside the session' }]);
    if (input.date > addDays(todayIso(), 0)) throw RuleViolation('The date cannot be in the future', [{ path: 'date', message: 'In the future' }]);
    const id = newId();
    await this.tx.run(async () => {
      const entryNo = await this.sequences.format(RequestContext.schoolId(), input.kind === 'Expense' ? 'voucher' : 'income', input.kind === 'Expense' ? 'EXP-' : 'INC-', 4);
      await this.entries.save(this.entries.create({ id, ...input, entryNo, status: 'Active', cancelReason: null, createdByName: RequestContext.actor().name }));
      await this.attachments.claim(input.attachmentIds, 'ledger', id);
      await this.audit.record('create', 'LedgerEntry', id, { kind: input.kind, amount: input.amount, headId: input.headId, date: input.date });
    });
    return (await this.view([await this.entries.get(id)]))[0];
  }

  /** Entries are never edited or deleted: a wrong one is cancelled with a reason and entered again. */
  async cancelEntry(id: string, reason: string) {
    const e = await this.entries.get(id);
    if (e.status === 'Cancelled') throw RuleViolation('This entry is already cancelled');
    e.status = 'Cancelled';
    e.cancelReason = reason;
    await this.tx.run(async () => {
      await this.entries.save(e);
      await this.audit.record('cancel', 'LedgerEntry', id, { reason });
    });
    return (await this.view([e]))[0];
  }

  // ---- opening balance ------------------------------------------------------------------------------

  async opening() {
    const row = await this.openings.findOne({});
    return { cash: row?.cash ?? 0, bank: row?.bank ?? 0, set: !!row };
  }

  async setOpening(input: { cash: number; bank: number }) {
    const row = (await this.openings.findOne({})) ?? this.openings.create({ id: newId() });
    row.cash = input.cash;
    row.bank = input.bank;
    await this.tx.run(async () => {
      await this.openings.save(row);
      await this.audit.record('update', 'LedgerOpening', row.id, input);
    });
    return this.opening();
  }

  // ---- books ----------------------------------------------------------------------------------------

  /** Every money movement of the session between two dates, oldest first. */
  async flows(from: string, to: string): Promise<Flow[]> {
    const p = [RequestContext.schoolId(), RequestContext.sessionId(), from, to];
    const [fees, refunds, salary, entries] = await Promise.all([
      this.q<{ id: string; date: string; no: string; party: string; mode: string; amount: string }>(
        `SELECT r.id, to_char(r.paid_on, 'YYYY-MM-DD') AS date, r.receipt_no AS no, concat_ws(' ', s.first_name, s.middle_name, s.last_name) AS party, r.mode, r.total AS amount
           FROM fee_receipts r JOIN students s ON s.id = r.student_id
          WHERE r.school_id = $1 AND r.session_id = $2 AND r.deleted_at IS NULL AND r.status = 'Paid' AND r.paid_on BETWEEN $3 AND $4 AND r.total > 0`,
        p,
      ),
      this.q<{ id: string; date: string; party: string; mode: string | null; amount: string }>(
        `SELECT c.id, to_char(c.on_date, 'YYYY-MM-DD') AS date, concat_ws(' ', s.first_name, s.middle_name, s.last_name) AS party, c.mode, -c.amount AS amount
           FROM student_credits c JOIN students s ON s.id = c.student_id
          WHERE c.school_id = $1 AND c.session_id = $2 AND c.deleted_at IS NULL AND c.kind = 'refund' AND c.on_date BETWEEN $3 AND $4`,
        p,
      ),
      this.q<{ id: string; date: string; no: string; kind: string; party: string; mode: string; amount: string }>(
        `SELECT t.id, to_char(t.paid_on, 'YYYY-MM-DD') AS date, t.txn_no AS no, t.kind, concat_ws(' ', st.first_name, st.middle_name, st.last_name) AS party, t.mode, t.amount
           FROM salary_transactions t JOIN staff st ON st.id = t.staff_id
          WHERE t.school_id = $1 AND t.session_id = $2 AND t.deleted_at IS NULL AND t.paid_on BETWEEN $3 AND $4`,
        p,
      ),
      this.q<{ id: string; date: string; no: string; kind: EntryKind; head: string; party: string | null; mode: string; amount: string }>(
        `SELECT e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.entry_no AS no, e.kind, h.name AS head, e.party, e.mode, e.amount
           FROM ledger_entries e JOIN account_heads h ON h.id = e.head_id
          WHERE e.school_id = $1 AND e.session_id = $2 AND e.deleted_at IS NULL AND e.status = 'Active' AND e.date BETWEEN $3 AND $4`,
        p,
      ),
    ]);
    const out: Flow[] = [
      ...fees.map((r) => ({ source: 'Fee' as const, id: r.id, date: r.date, no: r.no, head: 'Fee collection', party: r.party, mode: r.mode, inflow: money(Number(r.amount)), outflow: 0 })),
      ...refunds.map((r) => ({ source: 'Refund' as const, id: r.id, date: r.date, no: 'Refund', head: 'Fee refund', party: r.party, mode: r.mode ?? 'Cash', inflow: 0, outflow: money(Number(r.amount)) })),
      ...salary.map((r) => ({ source: 'Salary' as const, id: r.id, date: r.date, no: r.no, head: r.kind === 'Salary' ? 'Salary' : r.kind === 'Advance' ? 'Salary advance' : 'Security refund', party: r.party, mode: r.mode, inflow: 0, outflow: money(Number(r.amount)) })),
      ...entries.map((r) => ({ source: r.kind, id: r.id, date: r.date, no: r.no, head: r.head, party: r.party, mode: r.mode, inflow: r.kind === 'Income' ? money(Number(r.amount)) : 0, outflow: r.kind === 'Expense' ? money(Number(r.amount)) : 0 })),
    ];
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no));
  }

  /** Cash and bank balances at the start of a day: the session opening plus everything before it. */
  private async balanceBefore(date: string) {
    const [open, s] = await Promise.all([this.opening(), this.session()]);
    let cash = open.cash;
    let bank = open.bank;
    if (date > s.start) {
      for (const f of await this.flows(s.start, addDays(date, -1))) {
        const net = money(f.inflow - f.outflow);
        if (isCash(f.mode)) cash = money(cash + net);
        else bank = money(bank + net);
      }
    }
    return { cash, bank };
  }

  /** One day's money: what came in, what went out, and cash and bank before and after. */
  async dayBook(date: string) {
    const [opening, rows] = await Promise.all([this.balanceBefore(date), this.flows(date, date)]);
    const sumOf = (pick: (f: Flow) => number, cash: boolean) => money(rows.filter((f) => isCash(f.mode) === cash).reduce((a, f) => a + pick(f), 0));
    const inCash = sumOf((f) => f.inflow, true);
    const outCash = sumOf((f) => f.outflow, true);
    const inBank = sumOf((f) => f.inflow, false);
    const outBank = sumOf((f) => f.outflow, false);
    return {
      date,
      opening,
      received: { cash: inCash, bank: inBank, total: money(inCash + inBank) },
      paid: { cash: outCash, bank: outBank, total: money(outCash + outBank) },
      closing: { cash: money(opening.cash + inCash - outCash), bank: money(opening.bank + inBank - outBank) },
      rows,
    };
  }

  /** Income and spending by head for a period, month by month, with the net. */
  async ledger(range: Range) {
    const rows = await this.flows(range.from, range.to);
    const group = (pick: (f: Flow) => number) => {
      const m = new Map<string, number>();
      for (const f of rows) if (pick(f) > 0) m.set(f.head, money((m.get(f.head) ?? 0) + pick(f)));
      return [...m.entries()].map(([head, amount]) => ({ head, amount })).sort((a, b) => b.amount - a.amount);
    };
    const months = new Map<string, { month: string; inflow: number; outflow: number }>();
    for (const f of rows) {
      const key = f.date.slice(0, 7);
      const m = months.get(key) ?? { month: key, inflow: 0, outflow: 0 };
      m.inflow = money(m.inflow + f.inflow);
      m.outflow = money(m.outflow + f.outflow);
      months.set(key, m);
    }
    const inflow = money(rows.reduce((a, f) => a + f.inflow, 0));
    const outflow = money(rows.reduce((a, f) => a + f.outflow, 0));
    const [opening, closing] = await Promise.all([this.balanceBefore(range.from), this.balanceBefore(addDays(range.to, 1))]);
    return {
      from: range.from,
      to: range.to,
      income: group((f) => f.inflow),
      expense: group((f) => f.outflow),
      inflow,
      outflow,
      net: money(inflow - outflow),
      opening,
      closing,
      byMonth: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)).map((m) => ({ ...m, net: money(m.inflow - m.outflow) })),
    };
  }
}
