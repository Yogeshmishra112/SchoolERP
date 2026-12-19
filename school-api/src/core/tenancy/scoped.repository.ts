import { Inject, type Provider } from '@nestjs/common';
import {
  DataSource,
  type DeepPartial,
  type EntityTarget,
  type FindManyOptions,
  type FindOptionsRelations,
  type FindOptionsWhere,
  type Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import type { SessionEntity, TenantEntity } from '../../common/database/base.entity.js';
import { NotFound } from '../../common/errors/app-error.js';
import { RequestContext } from '../context/request-context.js';

type Where<T> = FindOptionsWhere<T> | FindOptionsWhere<T>[];

/**
 * The only place school (and session) filtering lives. Every read merges the scope into
 * its where clause, every create stamps it, and another school's id is a 404.
 */
export class ScopedRepository<T extends TenantEntity> {
  constructor(
    private readonly base: Repository<T>,
    private readonly sessionScoped: boolean,
    private readonly label: string,
  ) {}

  /** Joins an open transaction when there is one. */
  get repo(): Repository<T> {
    const manager = RequestContext.get()?.manager;
    return manager ? manager.getRepository<T>(this.base.target) : this.base;
  }

  scope(): FindOptionsWhere<T> {
    const scope: Record<string, string> = { schoolId: RequestContext.schoolId() };
    if (this.sessionScoped) scope.sessionId = RequestContext.sessionId();
    return scope as FindOptionsWhere<T>;
  }

  where(where?: Where<T>): Where<T> {
    const scope = this.scope();
    if (!where) return scope;
    return Array.isArray(where) ? where.map((w) => ({ ...w, ...scope })) : { ...where, ...scope };
  }

  find(options: FindManyOptions<T> = {}): Promise<T[]> {
    return this.repo.find({ take: 1000, ...options, where: this.where(options.where as Where<T>) });
  }

  findOne(where: FindOptionsWhere<T>, relations?: FindOptionsRelations<T>): Promise<T | null> {
    return this.repo.findOne({ where: this.where(where), relations });
  }

  async get(id: string, relations?: FindOptionsRelations<T>): Promise<T> {
    const row = await this.findOne({ id } as FindOptionsWhere<T>, relations);
    if (!row) throw NotFound(this.label);
    return row;
  }

  count(where?: Where<T>): Promise<number> {
    return this.repo.count({ where: this.where(where) });
  }

  exists(where: Where<T>): Promise<boolean> {
    return this.repo.exists({ where: this.where(where) });
  }

  create(data: DeepPartial<T>): T {
    return this.repo.create({ ...data, ...this.scope() } as DeepPartial<T>);
  }

  async save(entity: T): Promise<T> {
    // A row loaded elsewhere can never be written into another school.
    Object.assign(entity, this.scope());
    return this.repo.save(entity);
  }

  async saveMany(entities: T[]): Promise<T[]> {
    const scope = this.scope();
    entities.forEach((e) => Object.assign(e, scope));
    return this.repo.save(entities, { chunk: 200 });
  }

  async softRemove(id: string): Promise<void> {
    const row = await this.get(id);
    await this.repo.softRemove(row);
  }

  /** A query builder already filtered to the scope. */
  qb(alias: string): SelectQueryBuilder<T> {
    const qb = this.repo.createQueryBuilder(alias).where(`${alias}.schoolId = :__school`, { __school: RequestContext.schoolId() });
    if (this.sessionScoped) qb.andWhere(`${alias}.sessionId = :__session`, { __session: RequestContext.sessionId() });
    return qb;
  }
}

const tokens = new Map<Function, symbol>();
const tokenFor = (entity: Function) => {
  if (!tokens.has(entity)) tokens.set(entity, Symbol(`ScopedRepository<${entity.name}>`));
  return tokens.get(entity)!;
};

/** Registers a scoped repository for an entity in a feature module. */
export function scopedRepository<T extends TenantEntity>(
  entity: EntityTarget<T> & Function,
  options: { session?: boolean; label?: string } = {},
): Provider {
  return {
    provide: tokenFor(entity),
    useFactory: (ds: DataSource) => new ScopedRepository<T>(ds.getRepository<T>(entity), options.session ?? false, options.label ?? entity.name),
    inject: [DataSource],
  };
}

export const InjectScoped = (entity: Function) => Inject(tokenFor(entity));

export type SessionScopedRepository<T extends SessionEntity> = ScopedRepository<T>;
