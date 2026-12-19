import type { DeepPartial, FindOptionsWhere } from 'typeorm';
import type { TenantEntity } from '../../common/database/base.entity.js';
import { Conflict } from '../../common/errors/app-error.js';
import { paginate, type ListQuery, type Page, type PaginateOptions } from '../../common/http/pagination.js';
import type { AuditService } from '../audit/audit.service.js';
import type { ScopedRepository } from '../tenancy/scoped.repository.js';

/**
 * The shared shape of a school master (departments, subjects, fee types, …): list with search,
 * get, create with a duplicate-name check, update, soft delete — all scoped and audited.
 * A module extends it and adds only its own rules.
 */
export abstract class MasterService<E extends TenantEntity, Out, CreateIn extends object, UpdateIn extends object = Partial<CreateIn>> {
  protected abstract readonly entityName: string;
  protected abstract readonly listOptions: PaginateOptions;
  /** Field that must be unique within the school, if any. */
  protected readonly uniqueField: (keyof E & string) | null = null;

  constructor(
    protected readonly repo: ScopedRepository<E>,
    protected readonly audit: AuditService,
  ) {}

  protected abstract toOutput(entity: E): Out;

  protected alias(): string {
    return 'e';
  }

  /** Hook for module filters on top of search and sort. */
  protected filter(_qb: ReturnType<ScopedRepository<E>['qb']>, _query: ListQuery & Record<string, unknown>): void {}

  async list(query: ListQuery & Record<string, unknown>): Promise<Page<Out>> {
    const qb = this.repo.qb(this.alias());
    this.filter(qb, query);
    return paginate(qb, query, this.listOptions, (e) => this.toOutput(e));
  }

  async all(): Promise<Out[]> {
    const rows = await this.repo.find({ order: { createdAt: 'ASC' } as never });
    return rows.map((e) => this.toOutput(e));
  }

  async get(id: string): Promise<Out> {
    return this.toOutput(await this.repo.get(id));
  }

  async create(input: CreateIn): Promise<Out> {
    await this.assertUnique(input as Record<string, unknown>);
    const entity = await this.repo.save(this.repo.create(input as unknown as DeepPartial<E>));
    await this.audit.record('create', this.entityName, entity.id, input as Record<string, unknown>);
    return this.toOutput(entity);
  }

  async update(id: string, input: UpdateIn): Promise<Out> {
    const entity = await this.repo.get(id);
    await this.assertUnique(input as Record<string, unknown>, id);
    Object.assign(entity, input);
    const saved = await this.repo.save(entity);
    await this.audit.record('update', this.entityName, id, input as Record<string, unknown>);
    return this.toOutput(saved);
  }

  async remove(id: string): Promise<void> {
    await this.repo.softRemove(id);
    await this.audit.record('delete', this.entityName, id);
  }

  private async assertUnique(input: Record<string, unknown>, exceptId?: string) {
    const field = this.uniqueField;
    if (!field || input[field] == null) return;
    const clash = await this.repo.findOne({ [field]: input[field] } as FindOptionsWhere<E>);
    if (clash && clash.id !== exceptId) throw Conflict(`${this.entityName} "${String(input[field])}" already exists`);
  }
}
