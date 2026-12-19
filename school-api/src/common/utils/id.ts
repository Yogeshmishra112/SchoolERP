import { uuidv7 } from 'uuidv7';

/** Time-ordered UUIDv7: unique across nodes and friendly to b-tree indexes. */
export function newId(): string {
  return uuidv7();
}
