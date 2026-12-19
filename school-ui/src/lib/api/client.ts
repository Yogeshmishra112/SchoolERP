/**
 * The only way the UI talks to school-api.
 *
 * - The access token lives in memory only (never localStorage), so a script injected into the
 *   page cannot read a long-lived credential from storage.
 * - The refresh token is an httpOnly cookie the browser sends to /auth/* by itself.
 * - A 401 triggers one refresh (shared by every request waiting on it) and one retry.
 * - Every request carries `X-Requested-With` (CSRF guard for cookie routes) and the chosen
 *   academic session as `X-Session-Id`.
 */

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1'

export interface ApiErrorBody {
  statusCode: number
  code: string
  message: string
  details: Array<{ path?: string; message?: string }>
  requestId?: string
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ApiErrorBody['details'] = [],
    /** Matches the API's log line for this request: shown on unexpected errors so support can find it. */
    readonly requestId?: string,
  ) {
    super(message)
  }

  /** First validation message for a field, for form errors. */
  field(name: string) {
    return this.details.find((d) => d.path === name || d.path?.endsWith(`.${name}`))?.message
  }
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

let accessToken: string | null = null
let sessionId: string | null = null
let refreshing: Promise<boolean> | null = null
let onSignedOut: (() => void) | null = null

export const tokens = {
  set(token: string | null) {
    accessToken = token
  },
  get has() {
    return accessToken !== null
  },
}

export function setSessionHeader(id: string | null) {
  sessionId = id
}

/** Called when the refresh token is gone or revoked: the auth context signs the user out. */
export function onAuthLost(handler: () => void) {
  onSignedOut = handler
}

type Query = Record<string, string | number | boolean | null | undefined>

function url(path: string, query?: Query) {
  const u = new URL(API_URL + path)
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v))
  return u.toString()
}

/** A request that hangs (server stuck, network gone mid-call) is given up after this long. Uploads get longer. */
const READ_TIMEOUT_MS = 30_000
const WRITE_TIMEOUT_MS = 90_000

async function send(method: string, path: string, body?: unknown, query?: Query): Promise<Response> {
  return fetch(url(path, query), {
    method,
    signal: AbortSignal.timeout(method === 'GET' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS),
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      'X-Requested-With': 'schoolerp',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(sessionId ? { 'X-Session-Id': sessionId } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: unknown
  try {
    data = text ? (JSON.parse(text) as unknown) : undefined
  } catch {
    // Not JSON: usually a proxy or server error page (502, 504) in front of the API.
    throw new ApiError(res.status, res.ok ? 'BAD_RESPONSE' : 'UNAVAILABLE', res.ok ? 'The server sent a reply the app cannot read. Try again.' : `The server is not responding properly (${res.status}). Try again in a minute.`, [], res.headers.get('x-request-id') ?? undefined)
  }
  if (!res.ok) {
    const e = (data ?? {}) as Partial<ApiErrorBody>
    throw new ApiError(res.status, e.code ?? 'ERROR', e.message ?? res.statusText, e.details ?? [], e.requestId ?? res.headers.get('x-request-id') ?? undefined)
  }
  return data as T
}

/**
 * Exchanges the refresh cookie for a new access token. Concurrent callers share one call.
 * False only when the server refuses (signed out); a network failure throws instead, so a
 * dropped connection shows "cannot reach the server" rather than signing the user out.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await send('POST', '/auth/refresh')
      if (!res.ok) {
        accessToken = null
        return false
      }
      const data = (await res.json()) as { accessToken: string }
      accessToken = data.accessToken
      return true
    } finally {
      setTimeout(() => (refreshing = null), 0)
    }
  })()
  return refreshing
}

export async function request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  let res = await send(method, path, body, query)
  if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    if (await refreshSession()) res = await send(method, path, body, query)
    else onSignedOut?.()
  }
  return parse<T>(res)
}

/** A binary response (photos), signed in like every other call. Null when the API answers 404. */
export async function requestBlob(path: string): Promise<Blob | null> {
  let res = await send('GET', path)
  if (res.status === 401) {
    if (await refreshSession()) res = await send('GET', path)
    else onSignedOut?.()
  }
  if (res.status === 404) return null
  if (!res.ok) return parse<never>(res)
  return res.blob()
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, undefined, query),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
}

/** A readable message for toasts. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'VALIDATION_FAILED' && err.details.length) {
      const d = err.details[0]!
      return d.path ? `${d.path}: ${d.message}` : (d.message ?? err.message)
    }
    return err.status >= 500 && err.requestId ? `${err.message} (ref ${err.requestId.slice(0, 8)})` : err.message
  }
  if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) return 'The server took too long to answer. Check your connection and try again.'
  if (err instanceof TypeError) return 'Cannot reach the server. Check your internet connection and try again.'
  return err instanceof Error ? err.message : 'Something went wrong'
}
