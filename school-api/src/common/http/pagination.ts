import { z } from 'zod';
import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { likePattern } from '../utils/strings.js';

/** Every list endpoint accepts these. `pageSize` is capped so no query is unbounded. */
export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().regex(/^[a-zA-Z]+$/).max(40).optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

/** Extends the base list query with module filters, keeping unknown keys out. */
export const listQueryWith = <T extends z.ZodRawShape>(shape: T) => listQuerySchema.extend(shape);

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PaginateOptions {
  /** `alias.column` expressions matched with ILIKE against `q`. */
  search?: string[];
  /** Allowed `sort` keys → `alias.column`. Anything else falls back to `defaultSort`. */
  sortable?: Record<string, string>;
  defaultSort?: string;
}

/** Applies search, a whitelisted sort and paging to a query builder, then counts and fetches. */
export async function paginate<E extends ObjectLiteral, R>(
  qb: SelectQueryBuilder<E>,
  query: ListQuery,
  options: PaginateOptions,
  map: (entity: E) => R,
): Promise<Page<R>> {
  if (query.q && options.search?.length) {
    qb.andWhere(`(${options.search.map((c) => `${c}::text ILIKE :__q`).join(' OR ')})`, { __q: likePattern(query.q) });
  }
  const sortColumn = (query.sort && options.sortable?.[query.sort]) || options.defaultSort;
  if (sortColumn) qb.orderBy(sortColumn, query.order === 'asc' ? 'ASC' : 'DESC');
  const [rows, total] = await qb
    .skip((query.page - 1) * query.pageSize)
    .take(query.pageSize)
    .getManyAndCount();
  return { items: rows.map(map), total, page: query.page, pageSize: query.pageSize };
}
