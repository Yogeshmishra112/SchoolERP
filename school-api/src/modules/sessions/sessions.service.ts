import { Injectable } from '@nestjs/common';
import { AuditService } from '../../core/audit/audit.service.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { Conflict } from '../../common/errors/app-error.js';
import { AcademicSession } from './entities/academic-session.entity.js';
import type { SessionInput, SessionUpdate } from './sessions.schemas.js';

export const toSession = (s: AcademicSession) => ({
  id: s.id,
  name: s.name,
  startDate: s.startDate,
  endDate: s.endDate,
  summerFrom: s.summerFrom,
  summerTo: s.summerTo,
  winterFrom: s.winterFrom,
  winterTo: s.winterTo,
  activeTiming: s.activeTiming,
  studentLimit: s.studentLimit,
  active: s.active,
});

@Injectable()
export class SessionsService {
  constructor(
    @InjectScoped(AcademicSession) private readonly repo: ScopedRepository<AcademicSession>,
    private readonly tx: TransactionService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const rows = await this.repo.find({ order: { startDate: 'DESC' } });
    return rows.map(toSession);
  }

  async create(input: SessionInput) {
    if (await this.repo.exists({ name: input.name })) throw Conflict(`Session ${input.name} already exists`);
    const first = (await this.repo.count()) === 0;
    const saved = await this.repo.save(this.repo.create({ ...input, active: first }));
    await this.audit.record('create', 'AcademicSession', saved.id, { name: input.name });
    return toSession(saved);
  }

  async update(id: string, input: SessionUpdate) {
    const row = await this.repo.get(id);
    Object.assign(row, input);
    await this.audit.record('update', 'AcademicSession', id, input);
    return toSession(await this.repo.save(row));
  }

  /** Exactly one active session: switch in one transaction (a partial unique index backs it). */
  async activate(id: string) {
    return this.tx.run(async () => {
      const target = await this.repo.get(id);
      const current = await this.repo.findOne({ active: true });
      if (current && current.id !== id) {
        current.active = false;
        await this.repo.save(current);
      }
      target.active = true;
      await this.audit.record('activate', 'AcademicSession', id);
      return toSession(await this.repo.save(target));
    });
  }
}
