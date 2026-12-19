import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { patchOf } from './schemas.js';

describe('patchOf', () => {
  const create = z.strictObject({
    name: z.string(),
    salary: z.number().default(0),
    bank: z.record(z.string(), z.string()).default({}),
  });
  const patch = patchOf(create);

  it('fills no defaults, so a partial edit only touches what it sends', () => {
    expect(patch.parse({ name: 'A' })).toEqual({ name: 'A' });
    expect(patch.parse({})).toEqual({});
  });

  it('still validates fields that are sent', () => {
    expect(patch.parse({ salary: 5 })).toEqual({ salary: 5 });
    expect(() => patch.parse({ salary: 'x' })).toThrow();
  });

  it('stays strict', () => {
    expect(() => patch.parse({ unknown: 1 })).toThrow();
  });

  it('leaves the create schema filling its defaults', () => {
    expect(create.parse({ name: 'A' })).toEqual({ name: 'A', salary: 0, bank: {} });
  });
});
