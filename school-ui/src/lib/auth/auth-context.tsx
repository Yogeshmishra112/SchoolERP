'use client'

import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, errorMessage, onAuthLost, refreshSession, setSessionHeader, tokens } from '@/lib/api/client'
import { resetPlatformStore } from '@/lib/platform/store'

/**
 * Sign-in state from school-api. A user is global; picking a school (membership) issues a
 * token for that school; the academic session is sent on every request as X-Session-Id.
 * Nothing sensitive is stored in the browser: the refresh token is an httpOnly cookie and
 * the access token stays in memory. Only the chosen session id per school is remembered.
 */
export type Role = 'super_admin' | 'admin' | 'principal' | 'teacher' | 'receptionist' | 'accountant' | 'hr' | 'other_staff'

export interface SessionUser {
  id: string
  name: string
  login: string
  role: Role
  permissions: string[]
  mustChangePassword: boolean
}

export interface AcademicSessionInfo {
  id: string
  name: string
  startDate: string
  endDate: string
  active: boolean
}

/** A school as the shell shows it (switcher, banner, settings). */
export interface SchoolInfo {
  id: string
  name: string
  address: string
  role: string
  sessions: string[]
  activeSession: string
  studentLimit: number
  subscription: 'active' | 'expiring' | 'expired'
  status?: 'active' | 'suspended' | 'inactive'
  subscriptionEnd?: string
  planName?: string
  board?: string
  city?: string
}

interface MeResponse {
  user: { id: string; name: string; email: string | null; mobile: string | null; mustChangePassword: boolean }
  isSuperAdmin: boolean
  role: Role | null
  permissions: string[]
  staffId?: string | null
  school: {
    id: string
    name: string
    address: string
    city: string
    board: string
    status: 'active' | 'suspended' | 'inactive'
    studentLimit: number
    planName: string | null
    subscriptionEnd: string
    subscription: 'active' | 'expiring' | 'expired'
  } | null
  sessions: AcademicSessionInfo[]
  sessionId: string | null
}

interface SchoolRow {
  id: string
  name: string
  address: string
  role: string
  activeSession: string | null
  status: 'active' | 'suspended' | 'inactive'
  subscription: 'active' | 'expiring' | 'expired'
}

export interface LoginResult {
  ok: boolean
  error?: string
  home?: string
}

interface AuthContextValue {
  ready: boolean
  user: SessionUser | null
  schoolId: string | null
  /** The signed-in person's staff record in the open school (null: no staff record, e.g. the platform admin). */
  staffId: string | null
  school: SchoolInfo | null
  /** Session name shown in the header (e.g. 2026-2027). */
  session: string | null
  sessionId: string | null
  sessions: AcademicSessionInfo[]
  schools: SchoolInfo[]
  login: (login: string, password: string) => Promise<LoginResult>
  logout: () => Promise<void>
  selectSchool: (schoolId: string) => Promise<LoginResult>
  setSession: (sessionName: string) => void
  reload: () => Promise<void>
  hasPermission: (permission?: string) => boolean
}

const SESSION_KEY = (schoolId: string) => `schoolerp.session.${schoolId}`
const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin',
  principal: 'Principal',
  teacher: 'Teacher',
  receptionist: 'Receptionist',
  accountant: 'Accountant',
  hr: 'HR',
  other_staff: 'Staff',
}

const AuthContext = createContext<AuthContextValue | null>(null)

function toSchool(me: MeResponse): SchoolInfo | null {
  if (!me.school) return null
  const active = me.sessions.find((s) => s.active)
  return {
    id: me.school.id,
    name: me.school.name,
    address: me.school.address,
    role: ROLE_LABEL[me.role ?? ''] ?? 'Staff',
    sessions: me.sessions.map((s) => s.name),
    activeSession: active?.name ?? me.sessions[0]?.name ?? '',
    studentLimit: me.school.studentLimit,
    subscription: me.school.subscription,
    status: me.school.status,
    subscriptionEnd: me.school.subscriptionEnd,
    planName: me.school.planName ?? undefined,
    board: me.school.board,
    city: me.school.city,
  }
}

const rowToSchool = (s: SchoolRow): SchoolInfo => ({
  id: s.id,
  name: s.name,
  address: s.address,
  role: ROLE_LABEL[s.role] ?? s.role,
  sessions: s.activeSession ? [s.activeSession] : [],
  activeSession: s.activeSession ?? '',
  studentLimit: 0,
  subscription: s.subscription,
  status: s.status,
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [ready, setReady] = useState(false)
  const [me, setMe] = useState<MeResponse | null>(null)
  const [schools, setSchools] = useState<SchoolInfo[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const booted = useRef(false)

  const clear = useCallback(() => {
    tokens.set(null)
    setSessionHeader(null)
    setMe(null)
    setSchools([])
    setSessionId(null)
    queryClient.clear()
    resetPlatformStore()
  }, [queryClient])

  /** Loads /auth/me (and the school list), applying the remembered session for the school. */
  const load = useCallback(async () => {
    const data = await api.get<MeResponse>('/auth/me')
    if (data.school) {
      const remembered = localStorage.getItem(SESSION_KEY(data.school.id))
      const chosen = data.sessions.find((s) => s.id === remembered)?.id ?? data.sessionId
      setSessionHeader(chosen)
      setSessionId(chosen)
    } else {
      setSessionHeader(null)
      setSessionId(null)
    }
    setMe(data)
    if (!data.isSuperAdmin) {
      const rows = await api.get<SchoolRow[]>('/auth/schools').catch(() => [] as SchoolRow[])
      setSchools(rows.map(rowToSchool))
    }
    return data
  }, [])

  // On first load, a valid refresh cookie restores the sign-in without asking again.
  useEffect(() => {
    if (booted.current) return
    booted.current = true
    onAuthLost(clear)
    void (async () => {
      try {
        if (await refreshSession()) await load()
      } catch {
        clear()
      } finally {
        setReady(true)
      }
    })()
  }, [clear, load])

  const login = useCallback(
    async (loginValue: string, password: string): Promise<LoginResult> => {
      if (!loginValue.trim() || !password) return { ok: false, error: 'Enter your email or mobile and password.' }
      try {
        const res = await api.post<{ accessToken: string }>('/auth/login', { login: loginValue.trim(), password })
        tokens.set(res.accessToken)
        queryClient.clear()
        const data = await load()
        const home = data.user.mustChangePassword ? '/change-password' : data.isSuperAdmin ? '/super-admin' : data.school ? '/dashboard' : '/schools'
        return { ok: true, home }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'INVALID_CREDENTIALS') return { ok: false, error: 'Email/mobile or password is incorrect.' }
        return { ok: false, error: errorMessage(err) }
      }
    },
    [load, queryClient],
  )

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined)
    clear()
  }, [clear])

  const selectSchool = useCallback(
    async (schoolId: string): Promise<LoginResult> => {
      try {
        const res = await api.post<{ accessToken: string }>('/auth/select-school', { schoolId })
        tokens.set(res.accessToken)
        queryClient.clear()
        resetPlatformStore()
        await load()
        return { ok: true, home: '/dashboard' }
      } catch (err) {
        return { ok: false, error: errorMessage(err) }
      }
    },
    [load, queryClient],
  )

  const setSession = useCallback(
    (name: string) => {
      const found = me?.sessions.find((s) => s.name === name)
      if (!found || !me?.school) return
      localStorage.setItem(SESSION_KEY(me.school.id), found.id)
      setSessionHeader(found.id)
      setSessionId(found.id)
      // Everything on screen belongs to the old session: refetch it.
      void queryClient.invalidateQueries()
    },
    [me, queryClient],
  )

  const reload = useCallback(async () => {
    await load()
  }, [load])

  const user = useMemo<SessionUser | null>(
    () =>
      me
        ? {
            id: me.user.id,
            name: me.user.name,
            login: me.user.email ?? me.user.mobile ?? '',
            role: me.isSuperAdmin ? 'super_admin' : (me.role ?? 'other_staff'),
            permissions: me.permissions,
            mustChangePassword: me.user.mustChangePassword,
          }
        : null,
    [me],
  )

  const hasPermission = useCallback(
    (permission?: string) => {
      if (!permission) return true
      if (!user) return false
      if (user.role === 'admin' || user.role === 'super_admin') return true
      // "a|b" means either permission (an accountant handles transport fees without transport.view).
      return permission.split('|').some((p) => user.permissions.includes(p))
    },
    [user],
  )

  const value = useMemo<AuthContextValue>(() => {
    const school = me ? toSchool(me) : null
    return {
      ready,
      user,
      schoolId: school?.id ?? null,
      staffId: me?.staffId ?? null,
      school,
      session: me?.sessions.find((s) => s.id === sessionId)?.name ?? null,
      sessionId,
      sessions: me?.sessions ?? [],
      schools: school ? schools.map((s) => (s.id === school.id ? { ...s, ...school } : s)) : schools,
      login,
      logout,
      selectSchool,
      setSession,
      reload,
      hasPermission,
    }
  }, [ready, user, me, sessionId, schools, login, logout, selectSchool, setSession, reload, hasPermission])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
