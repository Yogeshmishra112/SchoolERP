const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True for a real record id. Sample rows use ids like "stu-0003", which the API rejects. */
export function isRecordId(id: unknown): id is string {
  return typeof id === 'string' && UUID.test(id)
}

export const NO_SUCH_RECORD = 'This link does not point to a saved record. Sample rows on screens that are not connected yet cannot be opened.'
