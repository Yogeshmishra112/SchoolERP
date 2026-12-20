/**
 * The parent app's own connection to school-api (/p/<code>), separate from the staff client:
 * its own access token (in memory only), its own refresh cookie per school, and parent routes only.
 */
import { API_URL, ApiError, type ApiErrorBody } from './client'

export interface ParentBrand {
  code: string
  name: string
  shortName: string
  hasLogo: boolean
  city: string | null
}

export interface ParentMe {
  parent: { name: string; mobile: string; mustChangePassword: boolean }
  school: ParentBrand & { phone: string | null }
  children: Array<{ id: string; name: string; admissionNo: string; classLabel: string | null; section: string | null; rollNo: number | null }>
}

const tokens = new Map<string, string>()
const refreshing = new Map<string, Promise<boolean>>()

const base = (code: string) => `${API_URL}/parent/${encodeURIComponent(code.toLowerCase())}`
export const parentLogoUrl = (code: string) => `${base(code)}/logo`

async function send(code: string, method: string, path: string, body?: unknown) {
  const token = tokens.get(code)
  return fetch(base(code) + path, {
    method,
    credentials: 'include',
    signal: AbortSignal.timeout(30_000),
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      'X-Requested-With': 'schoolerp',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: unknown
  try {
    data = text ? JSON.parse(text) : undefined
  } catch {
    throw new ApiError(res.status, 'UNAVAILABLE', `The server is not responding properly (${res.status}). Try again in a minute.`)
  }
  if (!res.ok) {
    const e = (data ?? {}) as Partial<ApiErrorBody>
    throw new ApiError(res.status, e.code ?? 'ERROR', e.message ?? res.statusText, e.details ?? [], e.requestId)
  }
  return data as T
}

/** Uses the school's refresh cookie to get a new access token. False when signed out. */
export function parentRefresh(code: string): Promise<boolean> {
  let p = refreshing.get(code)
  if (!p) {
    p = (async () => {
      try {
        const res = await send(code, 'POST', '/auth/refresh')
        if (!res.ok) {
          tokens.delete(code)
          return false
        }
        tokens.set(code, ((await res.json()) as { accessToken: string }).accessToken)
        return true
      } finally {
        setTimeout(() => refreshing.delete(code), 0)
      }
    })()
    refreshing.set(code, p)
  }
  return p
}

async function request<T>(code: string, method: string, path: string, body?: unknown): Promise<T> {
  let res = await send(code, method, path, body)
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (await parentRefresh(code)) res = await send(code, method, path, body)
  }
  return parse<T>(res)
}

export const parentApi = {
  brand: (code: string) => request<ParentBrand>(code, 'GET', '/brand'),
  me: (code: string) => request<ParentMe>(code, 'GET', '/me'),
  async login(code: string, mobile: string, password: string) {
    const r = await request<{ accessToken: string; mustChangePassword: boolean }>(code, 'POST', '/auth/login', { mobile, password })
    tokens.set(code, r.accessToken)
    return r
  },
  async changePassword(code: string, currentPassword: string, newPassword: string) {
    const r = await request<{ accessToken: string }>(code, 'POST', '/auth/change-password', { currentPassword, newPassword })
    tokens.set(code, r.accessToken)
  },
  async logout(code: string) {
    try {
      await send(code, 'POST', '/auth/logout')
    } finally {
      tokens.delete(code)
    }
  },
}
